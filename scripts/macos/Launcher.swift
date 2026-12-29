// The Mac launcher owns one loopback server. The whole workspace runs in the user's browser.
import AppKit

private let defaultPort: UInt16 = 47183
private let readyPrefix = "OpenMindestro is ready at http://127.0.0.1:"
private func address(_ port: UInt16) -> String { "http://127.0.0.1:\(port)" }

private enum StartIssue: Error { case failed }

private func portNumber(_ value: Substring) -> UInt16? {
    guard let port = UInt16(value), port >= 1024, String(port) == value else { return nil }
    return port
}

// Storage belongs to a browser origin. Remember successful ports only, and keep
// the original address available for people who already used the first release.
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

private final class Server {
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

    func stop() {
        endLifetime()
        if process.isRunning { process.terminate() }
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

// The signed launcher and the web app share one set of profile links.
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

private final class Launcher: NSObject, NSApplicationDelegate {
    private let server = Server()
    private let ports = WorkspacePorts(defaults: .standard)
    private var activePort: UInt16?
    private var status: NSStatusItem?
    private var stopping = false
    private let quitTitle = text("Quit OpenMindestro", "OpenMindestroを終了", "ออกจาก OpenMindestro",
                                 "退出 OpenMindestro", "結束 OpenMindestro")

    func applicationDidFinishLaunching(_ notification: Notification) {
        do { try server.start(preferredPort: ports.choices.first ?? defaultPort) }
        catch { return failed() }
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            guard let port = try? server.waitForStart() else {
                DispatchQueue.main.async { self.failed() }
                return
            }
            DispatchQueue.main.async { self.showMenu(port: port) }
            server.waitForExit()
            DispatchQueue.main.async { self.failed() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in
            if let self, self.status == nil { self.failed() }
        }
    }

    private func showMenu(port: UInt16) {
        guard !stopping && server.isRunning else { return }
        activePort = port
        ports.prefer(port)
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status = item
        let icon = NSImage(named: "StatusTemplate")
        icon?.size = NSSize(width: 18, height: 18)
        icon?.isTemplate = true
        item.button?.image = icon
        item.button?.toolTip = "OpenMindestro"
        item.button?.setAccessibilityLabel("OpenMindestro")
        let menu = NSMenu()
        menu.addItem(withTitle: "OpenMindestro", action: nil, keyEquivalent: "")
        menu.addItem(withTitle: address(port), action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: text("Open in Browser", "ブラウザで開く", "เปิดในเบราว์เซอร์",
                                     "在浏览器中打开", "在瀏覽器中打開"),
                     action: #selector(openWorkspace), keyEquivalent: "o").target = self
        menu.addItem(withTitle: text("Copy Address", "アドレスをコピー", "คัดลอกที่อยู่",
                                     "复制地址", "複製網址"),
                     action: #selector(copyAddress), keyEquivalent: "c").target = self
        if ports.choices.count > 1 { addPortChoices(to: menu) }
        addCredit(to: menu)
        menu.addItem(.separator())
        menu.addItem(withTitle: quitTitle, action: #selector(quit), keyEquivalent: "q").target = self
        item.menu = menu
        openWorkspace()
    }

    // Never navigate to an old port. The next launch must bind it first.
    private func addPortChoices(to menu: NSMenu) {
        let choices = NSMenu()
        for port in ports.choices {
            let item = choices.addItem(withTitle: address(port), action: #selector(preferPort(_:)),
                                       keyEquivalent: "")
            item.target = self
            item.tag = Int(port)
            item.state = port == activePort ? .on : .off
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
        if status != nil { openWorkspace() }
        return true
    }

    @objc private func openWorkspace() {
        guard !stopping && server.isRunning, let port = activePort else { return }
        if !NSWorkspace.shared.open(URL(string: address(port))!) {
            let alert = NSAlert()
            alert.messageText = text("Open this address in your browser", "ブラウザでこのアドレスを開いてください",
                                     "เปิดที่อยู่นี้ในเบราว์เซอร์", "请在浏览器中打开此地址", "請在瀏覽器中打開此網址")
            alert.informativeText = address(port)
            alert.runModal()
        }
    }

    @objc private func copyAddress() {
        guard let port = activePort else { return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(address(port), forType: .string)
    }

    private func failed() {
        guard !stopping else { return }
        stopping = true
        server.stop()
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

    @objc private func quit() { NSApp.terminate(nil) }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        server.stop()
    }
}

// A non-graphical command for maintainers testing the packaged server and its exit behavior.
if CommandLine.arguments.dropFirst().first == "--serve" {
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
        server.stop()
        FileHandle.standardError.write(Data("Server startup failed.\n".utf8))
        exit(1)
    }
    exit(1)
} else {
    let app = NSApplication.shared
    let delegate = Launcher()
    app.delegate = delegate
    withExtendedLifetime(delegate) { app.run() }
}
