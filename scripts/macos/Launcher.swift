// The Mac launcher owns one loopback server. The whole workspace runs in the user's browser.
import AppKit

private let address = "http://127.0.0.1:47183"
private let ready = "OpenMindestro is ready at " + address

private enum StartIssue: Error { case busy, failed }

private final class Server {
    private let process = Process()
    private let output = Pipe()
    private let lifetime = Pipe()
    var isRunning: Bool { process.isRunning }

    func start() throws {
        guard let resources = Bundle.main.resourceURL else { throw StartIssue.failed }
        let runtime = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/server")
        process.executableURL = runtime
        process.currentDirectoryURL = resources.appendingPathComponent("web")
        // Do not inherit NODE_OPTIONS, proxy settings, secrets or the caller's module path.
        process.environment = ["PATH": "/usr/bin:/bin"]
        process.arguments = [
            "--permission", "--allow-fs-read=.", "--no-addons", "--no-global-search-paths",
            "--disallow-code-generation-from-strings", "launcher.cjs"
        ]
        process.standardInput = lifetime
        process.standardOutput = output
        process.standardError = output
        try process.run()
    }

    func waitForStart() throws {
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
                if line == ready && process.isRunning { return }
                if line.hasPrefix(address + " is already in use.") { throw StartIssue.busy }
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

    func stop() {
        try? lifetime.fileHandleForWriting.close()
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
    private var status: NSStatusItem?
    private var stopping = false
    private let quitTitle = text("Quit OpenMindestro", "OpenMindestroを終了", "ออกจาก OpenMindestro",
                                 "退出 OpenMindestro", "結束 OpenMindestro")

    func applicationDidFinishLaunching(_ notification: Notification) {
        do { try server.start() } catch { return failed(.failed) }
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            do { try server.waitForStart() }
            catch {
                let issue = error as? StartIssue ?? .failed
                DispatchQueue.main.async { self.failed(issue) }
                return
            }
            DispatchQueue.main.async { self.showMenu() }
            server.waitForExit()
            DispatchQueue.main.async { self.failed(.failed) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in
            if let self, self.status == nil { self.failed(.failed) }
        }
    }

    private func showMenu() {
        guard !stopping && server.isRunning else { return }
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
        menu.addItem(withTitle: address, action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: text("Open in Browser", "ブラウザで開く", "เปิดในเบราว์เซอร์",
                                     "在浏览器中打开", "在瀏覽器中打開"),
                     action: #selector(openWorkspace), keyEquivalent: "o").target = self
        menu.addItem(withTitle: text("Copy Address", "アドレスをコピー", "คัดลอกที่อยู่",
                                     "复制地址", "複製網址"),
                     action: #selector(copyAddress), keyEquivalent: "c").target = self
        addCredit(to: menu)
        menu.addItem(.separator())
        menu.addItem(withTitle: quitTitle, action: #selector(quit), keyEquivalent: "q").target = self
        item.menu = menu
        openWorkspace()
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
        guard !stopping && server.isRunning else { return }
        if !NSWorkspace.shared.open(URL(string: address)!) {
            let alert = NSAlert()
            alert.messageText = text("Open this address in your browser", "ブラウザでこのアドレスを開いてください",
                                     "เปิดที่อยู่นี้ในเบราว์เซอร์", "请在浏览器中打开此地址", "請在瀏覽器中打開此網址")
            alert.informativeText = address
            alert.runModal()
        }
    }

    @objc private func copyAddress() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(address, forType: .string)
    }

    private func failed(_ issue: StartIssue) {
        guard !stopping else { return }
        stopping = true
        server.stop()
        let alert = NSAlert()
        alert.messageText = "OpenMindestro"
        alert.informativeText = issue == .busy
            ? text("Port 47183 is in use. Stop the other local server, then open OpenMindestro again.",
                   "ポート47183は使用中です。他のローカルサーバーを停止し、OpenMindestroを開き直してください。",
                   "พอร์ต 47183 ถูกใช้งานอยู่ โปรดหยุดเซิร์ฟเวอร์อีกตัวแล้วเปิด OpenMindestro อีกครั้ง",
                   "端口 47183 正在使用中。请停止另一个本地服务器，然后重新打开 OpenMindestro。",
                   "連接埠 47183 正在使用中。請停止另一個本機伺服器，然後重新開啟 OpenMindestro。")
            : text("The local server stopped. Reopen OpenMindestro from Applications.",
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
if CommandLine.arguments.dropFirst().elementsEqual(["--serve"]) {
    let server = Server()
    do {
        try server.start()
        try server.waitForStart()
        FileHandle.standardOutput.write(Data((ready + "\n").utf8))
        server.waitForExit()
    } catch {
        server.stop()
        let message = (error as? StartIssue) == .busy ? "Port 47183 is in use." : "Server startup failed."
        FileHandle.standardError.write(Data((message + "\n").utf8))
        exit(1)
    }
    exit(1)
} else {
    let app = NSApplication.shared
    let delegate = Launcher()
    app.delegate = delegate
    withExtendedLifetime(delegate) { app.run() }
}
