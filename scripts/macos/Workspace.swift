import AppKit
import WebKit

// A single, persistent app workspace. Only the loopback origin bound by this
// process may navigate in the window. There is no general-purpose script bridge.
@MainActor
final class Workspace: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let origin: URL
    let view: WKWebView
    private var exports: [ObjectIdentifier: Export] = [:]
    var hasExports: Bool { !exports.isEmpty }
    private(set) var appleModel: AppleModel?
    var onFailure: (() -> Void)?
    var openLink: (URL) -> Void = { NSWorkspace.shared.open($0) }
    var chooseExport: (NSWindow?, String, @escaping (URL?) -> Void) -> Void = { window, name, reply in
        guard let window else { return reply(nil) }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { result in reply(result == .OK ? panel.url : nil) }
    }

    init(port: UInt16, storage: WKWebsiteDataStore) {
        origin = URL(string: "http://127.0.0.1:\(port)")!
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = storage
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
        configuration.applicationNameForUserAgent = "OpenMindestroMac/\(version)"
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        // WKWebView has no macOS delegate for window.print(). Only the main
        // document can request Apple's print panel. No paths or code cross it.
        let header = HeaderLayout()
        header.install(in: configuration.userContentController)
        let apple = AppleModel()
        configuration.userContentController.addScriptMessageHandler(apple, contentWorld: .page,
                                                                     name: "appleIntelligence")
        let printing = PrintRequest()
        configuration.userContentController.add(printing, name: "printNote")
        configuration.userContentController.addUserScript(WKUserScript(
            source: "window.print = () => window.webkit.messageHandlers.printNote.postMessage(null)",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: CGRect(x: 0, y: 0, width: 1240, height: 800),
                         configuration: configuration)
        super.init()
        printing.workspace = self
        apple.workspace = self
        header.workspace = self
        appleModel = apple
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.allowsLinkPreview = false
        view.setAccessibilityLabel("OpenMindestro")
    }

    func load() {
        view.load(URLRequest(url: origin, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    // Window buttons stay the same size in points even when the web page zooms.
    func setZoom(_ factor: CGFloat) {
        let scale = max(0.6, min(2, factor))
        view.pageZoom = scale
        view.evaluateJavaScript("""
            document.documentElement.style.setProperty('--mac-controls', '\(90 / scale)px');
            document.documentElement.style.setProperty('--mac-header', '\(40 / scale)px');
            """)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView.pageZoom != 1 { setZoom(webView.pageZoom) }
    }

    func accepts(_ message: WKScriptMessage) -> Bool {
        let frame = message.frameInfo
        return message.webView === view && frame.isMainFrame &&
            frame.securityOrigin.protocol == origin.scheme && frame.securityOrigin.host == origin.host &&
            frame.securityOrigin.port == origin.port && owns(view.url) && owns(frame.request.url)
    }

    func owns(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port
            && url.user == nil && url.password == nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler decide: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decide(.cancel) }
        if action.shouldPerformDownload && url.absoluteString.hasPrefix("blob:\(origin.absoluteString)/")
            && action.sourceFrame.isMainFrame && owns(webView.url) {
            return decide(.download)
        }
        if owns(url) && action.targetFrame?.isMainFrame == true { return decide(.allow) }
        // An explicit link or a user-initiated new-window request may leave
        // the app. Never hand a workspace address or local file to another app.
        let link = action.navigationType == .linkActivated || action.targetFrame == nil
        if link && action.sourceFrame.isMainFrame && owns(webView.url) &&
            (url.scheme == "https" || url.scheme == "http") && url.host != nil &&
            url.host != origin.host && url.user == nil && url.password == nil {
            openLink(url)
        }
        decide(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler decide: @escaping (WKNavigationResponsePolicy) -> Void) {
        decide(owns(response.response.url) && response.canShowMIMEType ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled && webView.url == nil { onFailure?() }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        appleModel?.cancel()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        appleModel?.cancel()
        onFailure?()
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, owns(webView.url), let window = webView.window else {
            return completionHandler(nil)
        }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = !parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    // WebKit needs a new path. Write beside the destination and complete the
    // Save panel's confirmed replacement only once the download has finished.
    private struct Export {
        let temp: URL
        let destination: URL
        let replacing: Bool
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction,
                 didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let name = (suggestedFilename as NSString).lastPathComponent
        chooseExport(view.window, name) { [weak self] url in
            guard let self, let destination = url, destination.isFileURL else {
                return completionHandler(nil)
            }
            let temp = destination.deletingLastPathComponent()
                .appendingPathComponent(".OpenMindestro-\(UUID().uuidString).download")
            self.exports[ObjectIdentifier(download)] = Export(temp: temp, destination: destination,
                replacing: FileManager.default.fileExists(atPath: destination.path))
            completionHandler(temp)
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        do {
            if file.replacing {
                _ = try FileManager.default.replaceItemAt(file.destination, withItemAt: file.temp)
            } else {
                try FileManager.default.moveItem(at: file.temp, to: file.destination)
            }
        } catch { exportFailed(file, error) }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        guard let file = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        exportFailed(file, error)
    }

    private func exportFailed(_ file: Export, _ error: Error) {
        try? FileManager.default.removeItem(at: file.temp)
        if let window = view.window { NSAlert(error: error).beginSheetModal(for: window) }
    }

    func printNote() {
        guard let window = view.window, window.attachedSheet == nil, owns(view.url) else { return }
        let job = view.printOperation(with: NSPrintInfo.shared)
        job.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    private final class PrintRequest: NSObject, WKScriptMessageHandler {
        weak var workspace: Workspace?
        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, let workspace,
                  workspace.accepts(message) else { return }
            workspace.printNote()
        }
    }

    // Menu clicks share the workspace's overlay guards. Key equivalents also
    // respect its shortcuts preference. Save always flushes the editor.
    enum Command: String { case settings = ",", note = "n", save = "s", search = "k" }
    func perform(_ command: Command) {
        perform(command, viaKey: NSApp.currentEvent?.type == .keyDown)
    }

    func perform(_ command: Command, viaKey: Bool) {
        guard owns(view.url) else { return }
        if command != .save && !viaKey {
            view.evaluateJavaScript("""
                window.dispatchEvent(new CustomEvent('om:mac-menu', {detail:'\(command.rawValue)'}))
                """)
            return
        }
        view.evaluateJavaScript("""
            window.dispatchEvent(new KeyboardEvent('keydown',
                {key:'\(command.rawValue)', metaKey:true, cancelable:true, bubbles:true}))
            """)
    }

    func prepareToQuit(_ reply: @escaping (Bool) -> Void) {
        guard owns(view.url) else { return reply(!hasExports) }
        perform(.save)
        checkWrites(remaining: 20, reply)
    }

    private func checkWrites(remaining: Int, _ reply: @escaping (Bool) -> Void) {
        view.evaluateJavaScript("""
            !Number(document.documentElement.dataset.workHeld || 0)
                && !document.querySelector('[data-save-state="pending"],[data-save-state="failed"]')
            """) { [weak self] value, error in
            guard let self else { return reply(true) }
            if (value as? Bool) == true && !self.hasExports { return reply(true) }
            if remaining == 0 || error != nil { return reply(false) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                self.checkWrites(remaining: remaining - 1, reply)
            }
        }
    }
}
