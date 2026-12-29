// The Mac app displays the bundled workspace in one native window.
import AppKit
import WebKit

private let defaultPort: UInt16 = 47183
private let readyPrefix = "OpenMindestro is ready at http://127.0.0.1:"
private func address(_ port: UInt16) -> String { "http://127.0.0.1:\(port)" }

private enum StartIssue: Error { case failed }

private func portNumber(_ value: Substring) -> UInt16? {
    guard let port = UInt16(value), port >= 1024, String(port) == value else { return nil }
    return port
}

// WebKit keeps data per origin. Remember recent ports and offer the default.
private struct WorkspacePorts {
    let defaults: UserDefaults
    private let key = "WorkspacePorts"

    var choices: [UInt16] {
        let saved = defaults.array(forKey: key) as? [Int] ?? []
        var ports = saved.compactMap { UInt16(exactly: $0) }.filter { $0 >= 1024 }
        if !ports.contains(defaultPort) { ports.append(defaultPort) }
        return ports
    }

    func prefer(_ port: UInt16) {
        let ordered = [port] + choices.filter { $0 != port }
        defaults.set(ordered.prefix(5).map { Int($0) }, forKey: key)
    }
}

// Start once before dispatch. The reader and lifetime writer use separate pipes.
private final class Server: Sendable {
    private let process = Process()
    private let output = Pipe()
    private let lifetime = Pipe()
    var isRunning: Bool { process.isRunning }

    func start(preferredPort: UInt16) throws {
        guard let resources = Bundle.main.resourceURL else { throw StartIssue.failed }
        let runtime = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/server")
        process.executableURL = runtime
        process.currentDirectoryURL = resources.appendingPathComponent("web")
        // Do not inherit NODE_OPTIONS, proxy settings, secrets or the caller's module path.
        process.environment = ["PATH": "/usr/bin:/bin"]
        process.arguments = [
            "--permission", "--allow-fs-read=.", "--no-addons", "--no-global-search-paths",
            "--disallow-code-generation-from-strings", "launcher.cjs", String(preferredPort)
        ]
        process.standardInput = lifetime
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        try process.run()
    }

    func waitForStart() throws -> UInt16 {
        // Trust only the pipe from this child after listen(). A process already on the port
        // must never be able to get its own page opened by the launcher.
        let pipe = output.fileHandleForReading
        var data = Data()
        while data.count < 2048 {
            // A running server keeps stdout open after its first short line.
            // Read the available bytes instead of waiting for a full buffer or EOF.
            let bytes = pipe.availableData
            guard !bytes.isEmpty else { break }
            data.append(bytes)
            if let end = data.firstIndex(of: 10) {
                let line = String(decoding: data[..<end], as: UTF8.self)
                if line.hasPrefix(readyPrefix), process.isRunning,
                   let port = portNumber(line.dropFirst(readyPrefix.count)) { return port }
                break
            }
        }
        throw StartIssue.failed
    }

    func waitForExit() {
        // Drain the private output pipe without writing logs to the user's computer.
        while !output.fileHandleForReading.availableData.isEmpty {}
        process.waitUntilExit()
    }

    func endLifetime() {
        try? lifetime.fileHandleForWriting.close()
    }

}

private func text(_ en: String, _ ja: String, _ th: String, _ zh: String, _ zht: String) -> String {
    switch Bundle.preferredLocalizations(from: ["en", "ja", "th", "zh-Hans", "zh-Hant"]).first {
    case "ja": return ja
    case "th": return th
    case "zh-Hans": return zh
    case "zh-Hant": return zht
    default: return en
    }
}

// The Mac application and the web app share one set of profile links.
private struct Creator: Decodable {
    struct Byline: Decodable {
        let en, ja, th, zh, zht: String
        var title: String { text(en, ja, th, zh, zht) }
    }
    struct Profile: Decodable {
        let name: String
        let href: URL
    }
    let byline: Byline
    let profiles: [Profile]
}

@MainActor
private final class Launcher: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let server = Server()
    private let ports = WorkspacePorts(defaults: .standard)
    private var workspace: Workspace?
    private var window: NSWindow?
    private var stopping = false
    private var checkingQuit = false
    private var showingFailure = false
    private let quitTitle = text("Quit OpenMindestro", "OpenMindestroを終了", "ออกจาก OpenMindestro",
                                 "退出 OpenMindestro", "結束 OpenMindestro")

    func applicationDidFinishLaunching(_ notification: Notification) {
        let window = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 1240, height: 800),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        window.title = "OpenMindestro"
        window.minSize = NSSize(width: 740, height: 520)
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        if let screen = window.screen {
            let visible = screen.visibleFrame
            window.setContentSize(NSSize(width: min(1240, visible.width - 48),
                                         height: min(800, visible.height - 80)))
        }
        window.center()
        window.setFrameAutosaveName("Workspace")
        window.delegate = self
        self.window = window
        installMenus()
        let progress = NSProgressIndicator()
        progress.style = .spinning
        progress.controlSize = .regular
        progress.translatesAutoresizingMaskIntoConstraints = false
        if let content = window.contentView {
            content.addSubview(progress)
            NSLayoutConstraint.activate([progress.centerXAnchor.constraint(equalTo: content.centerXAnchor),
                                         progress.centerYAnchor.constraint(equalTo: content.centerYAnchor)])
        }
        progress.startAnimation(nil)
        window.makeKeyAndOrderFront(nil)

        do { try server.start(preferredPort: ports.choices.first ?? defaultPort) }
        catch { return serverFailed() }
        DispatchQueue.global(qos: .userInitiated).async { [self, server] in
            guard let port = try? server.waitForStart() else {
                DispatchQueue.main.async { self.serverFailed() }
                return
            }
            DispatchQueue.main.async { self.showWorkspace(port: port) }
            server.waitForExit()
            DispatchQueue.main.async { self.serverFailed() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in
            if let self, self.workspace == nil { self.serverFailed() }
        }
    }

    private func showWorkspace(port: UInt16) {
        guard !stopping, server.isRunning, let window else { return }
        let workspace = Workspace(port: port, storage: .default())
        self.workspace = workspace
        workspace.onFailure = { [weak self] in self?.loadFailed() }
        ports.prefer(port)
        installMenus()
        window.contentView = workspace.view
        window.makeFirstResponder(workspace.view)
        workspace.load()
    }

    private func installMenus() {
        let main = NSMenu()
        func section(_ title: String) -> NSMenu {
            let child = NSMenu(title: title)
            let root = main.addItem(withTitle: title, action: nil, keyEquivalent: "")
            root.submenu = child
            return child
        }
        @discardableResult
        func command(_ menu: NSMenu, _ title: String, _ action: Selector, _ key: String = "",
                     _ target: AnyObject? = nil) -> NSMenuItem {
            let item = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
            item.target = target
            return item
        }
        let app = section("OpenMindestro")
        command(app, text("About OpenMindestro", "OpenMindestroについて", "เกี่ยวกับ OpenMindestro",
                          "关于 OpenMindestro", "關於 OpenMindestro"),
                #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "", NSApp)
        addCredit(to: app)
        app.addItem(.separator())
        command(app, text("Settings…", "設定…", "การตั้งค่า…", "设置…", "設定…"),
                #selector(settings), ",", self)
        if ports.choices.count > 1 { addPortChoices(to: app) }
        app.addItem(.separator())
        command(app, text("Hide OpenMindestro", "OpenMindestroを隠す", "ซ่อน OpenMindestro",
                          "隐藏 OpenMindestro", "隱藏 OpenMindestro"),
                #selector(NSApplication.hide(_:)), "h", NSApp)
        command(app, text("Hide Others", "ほかを隠す", "ซ่อนรายการอื่น", "隐藏其他", "隱藏其他"),
                #selector(NSApplication.hideOtherApplications(_:)), "h", NSApp)
            .keyEquivalentModifierMask = [.command, .option]
        command(app, text("Show All", "すべてを表示", "แสดงทั้งหมด", "显示全部", "顯示全部"),
                #selector(NSApplication.unhideAllApplications(_:)), "", NSApp)
        app.addItem(.separator())
        command(app, quitTitle, #selector(NSApplication.terminate(_:)), "q", NSApp)

        let file = section(text("File", "ファイル", "ไฟล์", "文件", "檔案"))
        command(file, text("New Note", "新規ノート", "โน้ตใหม่", "新建笔记", "新增筆記"),
                #selector(newNote), "n", self)
        command(file, text("Save", "保存", "บันทึก", "保存", "儲存"), #selector(save), "s", self)
        file.addItem(.separator())
        command(file, text("Print…", "プリント…", "พิมพ์…", "打印…", "列印…"), #selector(printNote), "p", self)
        command(file, text("Close Window", "ウインドウを閉じる", "ปิดหน้าต่าง", "关闭窗口", "關閉視窗"),
                #selector(NSWindow.performClose(_:)), "w")

        let edit = section(text("Edit", "編集", "แก้ไข", "编辑", "編輯"))
        command(edit, text("Undo", "取り消す", "เลิกทำ", "撤销", "還原"), Selector(("undo:")), "z")
        command(edit, text("Redo", "やり直す", "ทำซ้ำ", "重做", "重做"), Selector(("redo:")), "Z")
        edit.addItem(.separator())
        command(edit, text("Cut", "カット", "ตัด", "剪切", "剪下"), #selector(NSText.cut(_:)), "x")
        command(edit, text("Copy", "コピー", "คัดลอก", "复制", "拷貝"), #selector(NSText.copy(_:)), "c")
        command(edit, text("Paste", "ペースト", "วาง", "粘贴", "貼上"), #selector(NSText.paste(_:)), "v")
        command(edit, text("Select All", "すべてを選択", "เลือกทั้งหมด", "全选", "全選"),
                #selector(NSText.selectAll(_:)), "a")
        edit.addItem(.separator())
        command(edit, text("Search Notes", "ノートを検索", "ค้นหาโน้ต", "搜索笔记", "搜尋筆記"),
                #selector(search), "k", self)

        let view = section(text("View", "表示", "มุมมอง", "显示", "顯示方式"))
        command(view, text("Actual Size", "実際のサイズ", "ขนาดจริง", "实际大小", "實際大小"),
                #selector(zoom), "0", self)
        command(view, text("Zoom In", "拡大", "ขยาย", "放大", "放大"), #selector(zoom), "+", self).tag = 1
        command(view, text("Zoom Out", "縮小", "ย่อ", "缩小", "縮小"), #selector(zoom), "-", self).tag = -1
        view.addItem(.separator())
        command(view, text("Toggle Full Screen", "フルスクリーンを切り替える", "สลับโหมดเต็มหน้าจอ",
                           "切换全屏", "切換全螢幕"), #selector(NSWindow.toggleFullScreen(_:)), "f")
            .keyEquivalentModifierMask = [.control, .command]

        let windows = section(text("Window", "ウインドウ", "หน้าต่าง", "窗口", "視窗"))
        command(windows, text("Minimize", "しまう", "ย่อหน้าต่าง", "最小化", "縮到最小"),
                #selector(NSWindow.performMiniaturize(_:)), "m")
        command(windows, text("Zoom", "拡大／縮小", "ซูม", "缩放", "縮放"),
                #selector(NSWindow.performZoom(_:)))
        command(windows, "OpenMindestro", #selector(reopen), "", self)
        NSApp.windowsMenu = windows
        NSApp.mainMenu = main
    }

    @objc private func settings() { reopen(); workspace?.perform(.settings) }
    @objc private func newNote() { reopen(); workspace?.perform(.note) }
    @objc private func save() { workspace?.perform(.save) }
    @objc private func search() { reopen(); workspace?.perform(.search) }
    @objc private func printNote() { workspace?.printNote() }

    @objc private func zoom(_ sender: NSMenuItem) {
        guard let view = workspace?.view else { return }
        view.pageZoom = sender.tag == 0 ? 1 : max(0.6, min(2, view.pageZoom + CGFloat(sender.tag) / 10))
    }

    // Never navigate to an old port. The next launch must bind it first.
    private func addPortChoices(to menu: NSMenu) {
        let choices = NSMenu()
        for port in ports.choices {
            let item = choices.addItem(withTitle: address(port), action: #selector(preferPort(_:)),
                                       keyEquivalent: "")
            item.target = self
            item.tag = Int(port)
            item.state = port == ports.choices.first ? .on : .off
        }
        let title = text("Address on Next Launch", "次回起動時のアドレス", "ที่อยู่ในการเปิดครั้งถัดไป",
                         "下次启动时的地址", "下次啟動時的位址")
        menu.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = choices
    }

    @objc private func preferPort(_ sender: NSMenuItem) {
        guard let port = UInt16(exactly: sender.tag), ports.choices.contains(port) else { return }
        ports.prefer(port)
        for item in sender.menu?.items ?? [] { item.state = item == sender ? .on : .off }
    }

    private func addCredit(to menu: NSMenu) {
        guard let file = Bundle.main.url(forResource: "creator", withExtension: "json"),
              let data = try? Data(contentsOf: file),
              let creator = try? JSONDecoder().decode(Creator.self, from: data) else { return }
        let links = NSMenu()
        for profile in creator.profiles where profile.href.scheme == "https" {
            let item = links.addItem(withTitle: profile.name, action: #selector(openProfile(_:)),
                                     keyEquivalent: "")
            item.target = self
            item.representedObject = profile.href
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: creator.byline.title, action: nil, keyEquivalent: "").submenu = links
    }

    @objc private func openProfile(_ sender: NSMenuItem) {
        guard let url = sender.representedObject as? URL else { return }
        NSWorkspace.shared.open(url)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        reopen()
        return true
    }

    @objc private func reopen() {
        if window?.isMiniaturized == true { window?.deminiaturize(nil) }
        window?.makeKeyAndOrderFront(nil)
        if let view = workspace?.view { window?.makeFirstResponder(view) }
    }

    private func loadFailed() {
        guard !stopping, !showingFailure else { return }
        showingFailure = true
        let alert = NSAlert()
        alert.messageText = "OpenMindestro"
        alert.informativeText = text("The workspace could not load. Try opening it again.",
            "ワークスペースを読み込めませんでした。もう一度開いてください。",
            "โหลดพื้นที่ทำงานไม่ได้ โปรดลองเปิดอีกครั้ง", "无法加载工作区，请重试。", "無法載入工作區，請再試一次。")
        alert.addButton(withTitle: text("Try Again", "再試行", "ลองอีกครั้ง", "重试", "再試一次"))
        alert.addButton(withTitle: quitTitle)
        let retry = alert.runModal() == .alertFirstButtonReturn
        showingFailure = false
        if retry && server.isRunning { workspace?.load() }
        else { NSApp.terminate(nil) }
    }

    private func serverFailed() {
        guard !stopping else { return }
        stopping = true
        server.endLifetime()
        let alert = NSAlert()
        alert.messageText = "OpenMindestro"
        alert.informativeText = text("The local server stopped. Reopen OpenMindestro from Applications.",
            "ローカルサーバーが停止しました。アプリケーションからOpenMindestroを開き直してください。",
            "เซิร์ฟเวอร์ในเครื่องหยุดทำงาน โปรดเปิด OpenMindestro อีกครั้งจากแอปพลิเคชัน",
            "本地服务器已停止。请从“应用程序”重新打开 OpenMindestro。",
            "本機伺服器已停止。請從「應用程式」重新開啟 OpenMindestro。")
        alert.addButton(withTitle: quitTitle)
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let workspace, !stopping, workspace.owns(workspace.view.url) else {
            return .terminateNow
        }
        if checkingQuit { return .terminateLater }
        checkingQuit = true
        workspace.prepareToQuit { [weak self] ready in
            guard let self else { return sender.reply(toApplicationShouldTerminate: true) }
            var quit = ready
            if !ready {
                self.reopen()
                let alert = NSAlert()
                alert.messageText = text("Work is still being saved", "保存中の作業があります",
                                         "กำลังบันทึกงาน", "仍在保存", "仍在儲存")
                alert.informativeText = text("Quitting now could lose changes or interrupt an export.",
                    "今終了すると、変更が失われたり書き出しが中断されたりすることがあります。",
                    "หากออกตอนนี้ การเปลี่ยนแปลงอาจสูญหายหรือการส่งออกอาจหยุดลง",
                    "现在退出可能会丢失更改或中断导出。", "現在結束可能會遺失更改或中斷匯出。")
                alert.addButton(withTitle: text("Keep Open", "開いたままにする", "เปิดไว้", "保持打开", "保持開啟"))
                alert.addButton(withTitle: quitTitle)
                quit = alert.runModal() == .alertSecondButtonReturn
            }
            self.checkingQuit = false
            sender.reply(toApplicationShouldTerminate: quit)
        }
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        server.endLifetime()
    }
}

@main
private enum MacApp {
    @MainActor static func main() {
        if CommandLine.arguments.dropFirst().first == "--serve" { serve() }
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let delegate = Launcher()
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    // Package checks can exercise the exact bundled runtime without a GUI.
    private static func serve() -> Never {
        let server = Server()
        do {
            var args = CommandLine.arguments.dropFirst(2)
            let managed = args.first == "--pipe"
            if managed { args = args.dropFirst() }
            guard args.count <= 1, let preferred = portNumber((args.first ?? String(defaultPort))[...])
            else { throw StartIssue.failed }
            try server.start(preferredPort: preferred)
            let port = try server.waitForStart()
            FileHandle.standardOutput.write(Data((readyPrefix + String(port) + "\n").utf8))
            // The test harness owns this private input pipe. It never signals a PID.
            if managed {
                while !FileHandle.standardInput.availableData.isEmpty {}
                server.endLifetime()
            }
            server.waitForExit()
            if managed { exit(0) }
        } catch {
            server.endLifetime()
            FileHandle.standardError.write(Data("Server startup failed.\n".utf8))
            exit(1)
        }
        exit(1)
    }
}
