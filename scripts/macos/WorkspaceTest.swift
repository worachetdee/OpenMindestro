// Compile separately from the app. No visible windows, Finder, personal
// profiles, real provider requests or file panels are used in this test.
import AppKit
import WebKit

@main @MainActor
private enum WorkspaceTest {
    struct Failure: Error { let reason: String }
    static let title = "Pine journal"
    static let body = "Tuesday morning • 火曜日 • เช้าวันอังคาร"
    static var password = ""
    static var handedOff = false

    static func main() async {
        NSApplication.shared.setActivationPolicy(.prohibited)
        do { try await run() }
        catch {
            FileHandle.standardError.write(Data("Workspace test failed: \(error)\n".utf8))
            exit(1)
        }
    }

    static func run() async throws {
        let arguments = CommandLine.arguments
        guard arguments.count >= 2, let port = UInt16(arguments[1]),
              port >= 1024 else { throw Failure(reason: "Pass a test server port") }
        if arguments.count == 6, let id = UUID(uuidString: arguments[3]) {
            let file = URL(fileURLWithPath: arguments[4])
            password = arguments[5]
            switch arguments[2] {
            case "write": try await write(port, id)
            case "export": try await export(port, id, file)
            case "restore": try await restore(port, id, file)
            case "model": try await model(port, id)
            default: throw Failure(reason: "Unknown test")
            }
            guard !handedOff, !NSApp.windows.contains(where: { $0.isVisible }) else {
                throw Failure(reason: "Unexpected handoff or window")
            }
            return
        }
        // Initialize WebKit on the main run loop before removing the child
        // profiles. The parent itself never opens a persistent store.
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let parent = WKWebView(frame: .zero, configuration: config)
        defer { withExtendedLifetime(parent) {} }
        let temp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: temp, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: temp) }
        let file = temp.appendingPathComponent("saved.om-backup")
        let first = UUID(), second = UUID()
        let secret = "local-test-" + UUID().uuidString
        do {
            for (test, store) in [("write", first), ("export", first), ("restore", second),
                                  ("model", second)] {
                let child = Process()
                child.executableURL = URL(fileURLWithPath: arguments[0])
                child.arguments = [String(port), test, store.uuidString, file.path, secret]
                try child.run()
                child.waitUntilExit()
                guard child.terminationStatus == 0 else { throw Failure(reason: test) }
            }
        } catch {
            try? await remove(first)
            try? await remove(second)
            throw error
        }
        try await remove(first)
        try await remove(second)
        print("PASS isolated native workspace, no external browser or visible test windows")
    }

    static func remove(_ id: UUID) async throws {
        for attempt in 0...20 {
            do { try await WKWebsiteDataStore.remove(forIdentifier: id); return }
            catch { if attempt == 20 { throw error } }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
    }

    static func open(_ port: UInt16, _ id: UUID) -> Workspace {
        let workspace = Workspace(port: port, storage: WKWebsiteDataStore(forIdentifier: id))
        workspace.openLink = { _ in handedOff = true }
        workspace.chooseExport = { _, _, reply in reply(nil) }
        workspace.load()
        return workspace
    }

    static func write(_ port: UInt16, _ id: UUID) async throws {
        let w = open(port, id)
        try await w.click("onboarding-next")
        try await w.wait("document.querySelector('.tiptap[contenteditable=true]')")
        try await w.run("""
            const editor = document.querySelector('.tiptap[contenteditable=true]');
            editor.focus();
            editor.querySelector('p').textContent = '\(body)';
            editor.dispatchEvent(new InputEvent('input', {bubbles: true}));
            """)
        try await w.fill("note-title", title)
        try await w.wait("document.querySelector('[data-save-state]')")
        let ready = await withCheckedContinuation { continuation in
            w.prepareToQuit { continuation.resume(returning: $0) }
        }
        guard ready else { throw Failure(reason: "Could not finish saving") }
        try await w.saved()
        print("PASS first launch and immediate save before quitting")
    }

    static func export(_ port: UInt16, _ id: UUID, _ file: URL) async throws {
        let w = open(port, id)
        try await w.saved()
        print("PASS exact Unicode note after reopening the persistent WebKit data store")
        w.chooseExport = { _, name, reply in
            print("Export", name)
            reply(name.hasSuffix(".om-backup") ? file : nil)
        }
        try await w.run("localStorage.setItem('om-shortcuts', 'off')")
        w.perform(.settings, viaKey: true)
        try await w.wait("!location.pathname.startsWith('/settings')")
        w.perform(.settings, viaKey: false)
        try await w.click("settings-tab=\"help\"")
        try await w.run("localStorage.removeItem('om-shortcuts')")
        try await w.wait("document.querySelector('[data-build-id]')?.textContent.includes('macOS')")
        try await w.wait("document.querySelectorAll('[data-creator] a').length === 3")
        try await w.click("settings-tab=\"data\"")
        try await w.click("backup-open")
        try await w.fill("backup-password", password)
        try await w.fill("backup-repeat", password)
        try await w.click("backup-submit")
        for _ in 0..<250 {
            if FileManager.default.fileExists(atPath: file.path) {
                print("PASS native download of a protected backup")
                return
            }
            try await Task.sleep(nanoseconds: 80_000_000)
        }
        throw Failure(reason: "No completed backup")
    }

    static func model(_ port: UInt16, _ id: UUID) async throws {
        let w = open(port, id)
        try await w.saved()
        try await w.click("chat-launcher")
        try await w.fill("chat-input", "What is the capital city of Japan? Reply with the city name.")
        try await w.click("chat-setup-ai")
        try await w.click("use-starter")
        try await w.wait("document.querySelector('[data-model-selected=\"file\"]')", seconds: 60)
        try await w.click("model-open-chat")
        try await w.wait("document.querySelector('[data-chat-model=\"file\"]')")
        try await w.click("chat-api")
        try await w.fill("api-key", "fixture-openai-local")
        try await w.click("api-use")
        try await w.click("api-open-chat")
        try await w.wait("document.querySelector('[data-chat-model=\"api\"]')")
        try await w.click("chat-setup-ai")
        try await w.wait("document.querySelector('[data-chat-model=\"file\"]')")
        try await w.click("chat-send")
        try await w.wait("document.querySelector('[data-chat-via=\"model\"]')", seconds: 180)
        try await w.wait("document.querySelector('[data-chat-msg=\"assistant\"]')?.textContent.includes('Tokyo')")
        print("PASS API key selection, return to local mode and real bundled model reply")
    }

    static func restore(_ port: UInt16, _ id: UUID, _ file: URL) async throws {
        let w = open(port, id)
        let contents = try Data(contentsOf: file).base64EncodedString()
        try await w.click("setup-restore")
        try await w.wait("document.querySelector('[data-backup-file]')")
        try await w.run("""
            const transfer = new DataTransfer();
            const data = Uint8Array.from(atob('\(contents)'), x => x.charCodeAt(0));
            transfer.items.add(new File([data], 'saved.om-backup', {type:'application/octet-stream'}));
            const input = document.querySelector('[data-backup-file]');
            input.files = transfer.files;
            input.dispatchEvent(new Event('change', {bubbles:true}));
            """)
        try await w.fill("backup-password", password)
        try await w.click("backup-submit")
        try await w.wait("document.querySelector('[data-backup-preview]')")
        try await w.click("backup-submit")
        try await w.saved()
        print("PASS protected backup restored in an empty app profile")
    }
}

private extension Workspace {
    func run(_ code: String) async throws {
        _ = try await view.evaluateJavaScript("(() => { \(code) })()")
    }

    func wait(_ expression: String, seconds: Int = 20) async throws {
        for _ in 0..<(seconds * 1000 / 80) {
            if (try? await view.evaluateJavaScript("Boolean(\(expression))")) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 80_000_000)
        }
        throw WorkspaceTest.Failure(reason: "Timed out waiting for \(expression)")
    }

    func click(_ key: String) async throws {
        let element = "document.querySelector('[data-\(key)]')"
        try await wait("\(element) && !\(element).disabled")
        try await run("\(element).click()")
    }

    func fill(_ key: String, _ value: String) async throws {
        try await wait("document.querySelector('[data-\(key)]')")
        try await run("""
            const element = document.querySelector('[data-\(key)]');
            const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set;
            setter.call(element, '\(value)');
            element.dispatchEvent(new Event('input', {bubbles:true}));
            """)
    }

    func saved() async throws {
        try await wait("""
            document.querySelector('[data-note-title]')?.value === '\(WorkspaceTest.title)' &&
            document.querySelector('.tiptap')?.textContent === '\(WorkspaceTest.body)' &&
            document.querySelector('[data-save-state="saved"]')
            """)
    }
}
