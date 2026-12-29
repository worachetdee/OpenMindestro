import AppKit
import WebKit

// The workspace header is the title bar. Keep the native window buttons,
// resizing, full screen and keyboard behavior without a separate title strip.
@MainActor
final class WorkspaceWindow: NSWindow {
    static let initialSize = NSSize(width: 1360, height: 860)
    static let minimumSize = NSSize(width: 1100, height: 700)
    private let dragArea = DragArea()
    private weak var page: WKWebView?

    init() {
        super.init(contentRect: NSRect(origin: .zero, size: Self.initialSize),
                   styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                   backing: .buffered, defer: false)
        title = "OpenMindestro"
        titleVisibility = .hidden
        titlebarAppearsTransparent = true
        titlebarSeparatorStyle = .none
        tabbingMode = .disallowed
        isReleasedWhenClosed = false
        minSize = Self.minimumSize
        backgroundColor = Self.paper
        if let screen {
            let visible = screen.visibleFrame
            setContentSize(NSSize(width: min(Self.initialSize.width, visible.width - 48),
                                  height: min(Self.initialSize.height, visible.height - 80)))
        }
        center()
        alignButtons()
    }

    private static let paper = NSColor(srgbRed: 250/255, green: 249/255, blue: 246/255, alpha: 1)

    func install(_ workspace: Workspace) {
        let host = NSView(frame: NSRect(origin: .zero, size: frame.size))
        contentView = host
        let view = workspace.view
        page = view
        view.frame = host.bounds
        view.autoresizingMask = [.width, .height]
        view.underPageBackgroundColor = backgroundColor
        host.addSubview(view)
        host.addSubview(dragArea)
        makeFirstResponder(view)
        alignButtons()
    }

    // AppKit can re-lay out its buttons after a resize or leaving full screen.
    // Use the real button sizes and the same 20 pt center as the app's header.
    func alignButtons() {
        guard !styleMask.contains(.fullScreen) else { return }
        for (i, kind) in [ButtonType.closeButton, .miniaturizeButton, .zoomButton].enumerated() {
            guard let button = standardWindowButton(kind), let owner = button.superview else { continue }
            let center = owner.convert(NSPoint(x: 16 + 21 * CGFloat(i), y: frame.height - 20), from: nil)
            let position = NSPoint(x: center.x, y: center.y - button.frame.height / 2)
            if button.frame.origin != position { button.setFrameOrigin(position) }
        }
    }

    override func update() {
        super.update()
        alignButtons()
    }

    func apply(theme: String, left: CGFloat, right: CGFloat, height: CGFloat) {
        let color: NSColor
        switch theme {
        case "dim": color = NSColor(srgbRed: 43/255, green: 42/255, blue: 38/255, alpha: 1)
        case "dark": color = NSColor(srgbRed: 19/255, green: 19/255, blue: 17/255, alpha: 1)
        default: color = Self.paper
        }
        if backgroundColor != color { backgroundColor = color }
        if page?.underPageBackgroundColor != color { page?.underPageBackgroundColor = color }
        // Only the measured empty area can start a drag. The native controls,
        // sidebar, action menus, search and modals always own their clicks.
        guard let host = contentView, let page else { return }
        let x = max(85, left * page.pageZoom)
        let end = min(host.bounds.width - 5, right * page.pageZoom)
        let h = max(0, min(80, height * page.pageZoom))
        dragArea.frame = NSRect(x: x, y: host.bounds.height - h, width: max(0, end - x), height: h)
        dragArea.autoresizingMask = [.width, .minYMargin]
        dragArea.isHidden = h == 0 || end <= x
    }

    private final class DragArea: NSView {
        override var mouseDownCanMoveWindow: Bool { false }
        override func mouseDown(with event: NSEvent) {
            if event.clickCount == 2 { window?.performZoom(nil) }
            else { window?.performDrag(with: event) }
        }
    }
}

// WebKit has no app-region CSS. Read only the header's empty span in an
// isolated script world. Document scripts cannot send window layout messages.
@MainActor
final class HeaderLayout: NSObject, WKScriptMessageHandler {
    weak var workspace: Workspace?

    func install(in content: WKUserContentController) {
        content.add(self, contentWorld: .defaultClient, name: "headerLayout")
        content.addUserScript(WKUserScript(source: Self.layout, injectionTime: .atDocumentStart,
                                           forMainFrameOnly: true, in: .defaultClient))
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let workspace, workspace.accepts(message),
              let window = workspace.view.window as? WorkspaceWindow,
              let row = message.body as? [String: Any], let theme = row["theme"] as? String,
              let left = row["left"] as? Double, let right = row["right"] as? Double,
              let height = row["height"] as? Double,
              left.isFinite, right.isFinite, height.isFinite else { return }
        window.apply(theme: theme, left: left, right: right, height: height)
    }

    private static let layout = """
    (() => {
      const root = document.documentElement;
      root.dataset.shell = "mac";
      let area, last;
      const bounds = new ResizeObserver(measure);
      function measure() {
        const span = document.querySelector("header[data-topbar] > [data-window-drag]");
        if (area !== span) {
          bounds.disconnect();
          if (span) bounds.observe(span);
          area = span;
        }
        const setup = document.querySelector("[data-onboarding]");
        const modal = document.querySelector('[aria-modal="true"]:not([data-onboarding] > [role="dialog"])');
        const rect = span?.getBoundingClientRect();
        const row = {
          theme: root.hasAttribute("data-dim") ? "dim" : root.dataset.theme || "light",
          left: setup ? 0 : rect?.left ?? 0,
          right: setup ? innerWidth : rect?.right ?? 0,
          height: modal ? 0 : setup ? 40 : span?.parentElement.offsetHeight ?? 0,
        };
        const key = JSON.stringify(row);
        if (key === last) return;
        last = key;
        window.webkit.messageHandlers.headerLayout.postMessage(row);
      }
      addEventListener("DOMContentLoaded", () => {
        new MutationObserver(measure).observe(root, {attributes:true, attributeFilter:["data-theme","data-dim"]});
        // Typing, streamed replies and canvases must not force a full layout.
        const relevant = 'header[data-topbar], [data-onboarding], [aria-modal="true"]';
        const affectsHeader = node => node.nodeType === Node.ELEMENT_NODE &&
          (node.matches(relevant) || node.querySelector(relevant));
        new MutationObserver(changes => {
          if (changes.some(change => [...change.addedNodes, ...change.removedNodes].some(affectsHeader)))
            measure();
        }).observe(document.body, {childList:true,subtree:true});
        addEventListener("resize",measure);
        measure();
      }, {once:true});
    })();
    """
}
