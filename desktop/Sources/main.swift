import AppKit
import WebKit

/// Lets the page start a native window drag.
///
/// The window uses a full-size content view so the traffic lights sit in the
/// toolbar, which means the web view covers the titlebar and AppKit never sees
/// a drag there. The page reports a mouse-down on toolbar background and this
/// moves the window from the current event.
final class WindowDrag {
    private weak var window: NSWindow?
    private var monitor: Any?

    init(window: NSWindow) {
        self.window = window
    }

    /// Follow the mouse until release and move the window by the same delta.
    /// The page posts on mouse-down, so the button is still held here and the
    /// window tracks the pointer from this point on.
    func begin() {
        guard let window, monitor == nil else { return }
        let startMouse = NSEvent.mouseLocation
        let startOrigin = window.frame.origin

        monitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDragged, .leftMouseUp]) { [weak self] event in
            guard let self, let window = self.window else { return event }
            if event.type == .leftMouseDragged {
                let now = NSEvent.mouseLocation
                window.setFrameOrigin(NSPoint(x: startOrigin.x + (now.x - startMouse.x),
                                              y: startOrigin.y + (now.y - startMouse.y)))
                return nil
            }
            self.end()
            return event
        }
    }

    func end() {
        if let monitor {
            NSEvent.removeMonitor(monitor)
            self.monitor = nil
        }
    }
}

/// Receives messages from the page: window actions, and the file access the
/// classpath needs (pick a folder, list its scripts, read and write files).
final class PageBridge: NSObject, WKScriptMessageHandler {
    static let name = "qstudio"
    var onDrag: (() -> Void)?
    var onZoom: (() -> Void)?
    weak var webView: WKWebView?

    private let scriptExts: Set<String> = ["q", "k", "md", "txt", "sql", "d"]

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        switch action {
        case "drag": onDrag?()
        case "zoom": onZoom?()
        case "pickFolder": pickFolder()
        case "listScripts": listScripts(body["root"] as? String ?? "")
        case "readFile": readFile(body["path"] as? String ?? "")
        case "writeFile":
            writeFile(body["path"] as? String ?? "", body["content"] as? String ?? "")
        default: break
        }
    }

    private func reply(_ event: String, _ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        let js = "window.dispatchEvent(new CustomEvent(\"\(event)\", { detail: \(json) }));"
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(js)
        }
    }

    private func pickFolder() {
        DispatchQueue.main.async { [weak self] in
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true
            panel.canChooseFiles = false
            panel.allowsMultipleSelection = false
            panel.prompt = "Add to Classpath"
            panel.message = "Choose a folder of q scripts to add to the classpath"
            let result = panel.runModal()
            guard result == .OK, let url = panel.url else {
                self?.reply("qstudio:folder", ["path": NSNull()])
                return
            }
            self?.reply("qstudio:folder", ["path": url.path])
        }
    }

    private func listScripts(_ root: String) {
        guard !root.isEmpty else {
            reply("qstudio:scripts", ["root": root, "error": "no folder given"])
            return
        }
        let url = URL(fileURLWithPath: root)
        var paths: [String] = []
        let keys: [URLResourceKey] = [.isRegularFileKey]
        if let walker = FileManager.default.enumerator(at: url, includingPropertiesForKeys: keys,
                                                       options: [.skipsHiddenFiles, .skipsPackageDescendants]) {
            for case let file as URL in walker {
                if file.lastPathComponent == "node_modules" { continue }
                if scriptExts.contains(file.pathExtension.lowercased()) {
                    paths.append(file.path)
                }
            }
        }
        paths.sort()
        reply("qstudio:scripts", ["root": root, "paths": paths])
    }

    private func readFile(_ path: String) {
        guard !path.isEmpty else {
            reply("qstudio:file", ["path": path, "error": "no path"])
            return
        }
        do {
            let text = try String(contentsOfFile: path, encoding: .utf8)
            reply("qstudio:file", ["path": path, "content": text])
        } catch {
            reply("qstudio:file", ["path": path, "error": error.localizedDescription])
        }
    }

    private func writeFile(_ path: String, _ content: String) {
        do {
            try content.write(toFile: path, atomically: true, encoding: .utf8)
            reply("qstudio:written", ["path": path])
        } catch {
            reply("qstudio:written", ["path": path, "error": error.localizedDescription])
        }
    }

    /// Installed in the page: a press on empty toolbar space starts a window
    /// drag, and a double-click zooms the window.
    static let installScript = """
    (function () {
      if (window.__qstudioDrag) return;
      window.__qstudioDrag = true;

      function post(action) {
        try { window.webkit.messageHandlers.qstudio.postMessage({ action: action }); } catch (e) {}
      }

      function inToolbar(el) {
        return !!(el && el.closest && el.closest('.toolbar'));
      }

      function onControl(el) {
        return !!(el && el.closest &&
          el.closest('button, input, textarea, select, a, label, [role="button"], [contenteditable="true"]'));
      }

      // A press on the toolbar's own background starts a window drag. Buttons
      // and fields keep their normal behaviour.
      document.addEventListener('mousedown', function (e) {
        if (e.button !== 0 || e.detail >= 2) return;
        if (!inToolbar(e.target) || onControl(e.target)) return;
        e.preventDefault();
        post('drag');
      }, true);

      document.addEventListener('dblclick', function (e) {
        if (e.button !== 0) return;
        if (!inToolbar(e.target) || onControl(e.target)) return;
        e.preventDefault();
        post('zoom');
      }, true);

      // The page draws its own traffic lights in a browser; the app has real
      // ones in the titlebar, so hide them and keep the toolbar tidy.
      var style = document.createElement('style');
      style.textContent =
        '.toolbar { padding-left: 12px !important; }' +
        '.toolbar .traffic { display: none !important; }' +
        '.toolbar { cursor: default; }';
      document.head.appendChild(style);
    })();
    """
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var server: LocalServer!
    private var baseURL: URL?
    private var drag: WindowDrag?
    private let bridge = PageBridge()

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()

        guard let webRoot = Bundle.main.resourceURL?.appendingPathComponent("web"),
              FileManager.default.fileExists(atPath: webRoot.appendingPathComponent("index.html").path) else {
            fail("The bundled web app is missing from this build.")
            return
        }

        do {
            server = LocalServer(root: webRoot)
            try server.start()
        } catch {
            fail("Could not start the local server: \(error.localizedDescription)")
            return
        }

        let url = URL(string: "http://127.0.0.1:\(server.port)/")!
        baseURL = url

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")

        let controller = WKUserContentController()
        controller.add(bridge, name: PageBridge.name)
        controller.addUserScript(WKUserScript(
            source: PageBridge.installScript,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        ))
        config.userContentController = controller

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.setValue(false, forKey: "drawsBackground")
        self.webView = webView

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "q Studio"
        window.titleVisibility = .visible
        window.toolbarStyle = .unifiedCompact
        window.isMovableByWindowBackground = true
        window.minSize = NSSize(width: 900, height: 600)
        window.contentView = webView
        // Center on the screen the window will actually open on, and keep the
        // whole frame on screen so the traffic lights are never off the edge.
        if let screen = NSScreen.main {
            let visible = screen.visibleFrame
            let size = window.frame.size
            let origin = NSPoint(x: visible.midX - size.width / 2,
                                 y: visible.midY - size.height / 2)
            window.setFrameOrigin(origin)
        } else {
            window.center()
        }
        window.makeKeyAndOrderFront(nil)
        window.setFrameAutosaveName("qstudio.main")
        if let screen = window.screen ?? NSScreen.main {
            window.setFrame(window.constrainFrameRect(window.frame, to: screen), display: false)
        }
        self.window = window

        bridge.webView = webView

        let drag = WindowDrag(window: window)
        self.drag = drag
        bridge.onDrag = { [weak drag] in drag?.begin() }
        bridge.onZoom = { [weak window] in window?.performZoom(nil) }

        // A double-click on the toolbar background behaves like a titlebar
        // double-click, which the user may have set to zoom or minimize.
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(windowDidResignKey),
            name: NSWindow.didResignKeyNotification,
            object: window
        )

        webView.load(URLRequest(url: url))
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func windowDidResignKey() {
        drag?.end()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        webView?.configuration.userContentController.removeAllUserScripts()
    }

    // MARK: - Navigation

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showLoadError(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showLoadError(error.localizedDescription)
    }

    /// Keep external links in the default browser instead of inside the app.
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        let isLocal = url.host == "127.0.0.1" && url.port == Int(server?.port ?? 0)
        if navigationAction.navigationType == .linkActivated && !isLocal {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    private func showLoadError(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "q Studio could not load"
        alert.informativeText = message
        alert.addButton(withTitle: "Reload")
        alert.addButton(withTitle: "Quit")
        if alert.runModal() == .alertFirstButtonReturn, let baseURL {
            webView?.load(URLRequest(url: baseURL))
        } else {
            NSApp.terminate(nil)
        }
    }

    private func fail(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "q Studio could not start"
        alert.informativeText = message
        alert.addButton(withTitle: "Quit")
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: - Menu

    private func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About q Studio", action: #selector(about), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide q Studio", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
            .keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit q Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        main.addItem(editItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "r")
            .keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(withTitle: "Open in Browser", action: #selector(openInBrowser), keyEquivalent: "b")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Actual Size", action: #selector(zoomReset), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomIn), keyEquivalent: "+")
        viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOut), keyEquivalent: "-")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Toggle Developer Tools", action: #selector(toggleDevTools), keyEquivalent: "i")
            .keyEquivalentModifierMask = [.command, .option]
        viewMenu.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = viewMenu
        main.addItem(viewItem)

        let windowItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowItem.submenu = windowMenu
        main.addItem(windowItem)

        NSApp.mainMenu = main
        NSApp.windowsMenu = windowMenu
    }

    @objc private func about() {
        let alert = NSAlert()
        alert.messageText = "q Studio"
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"
        alert.informativeText = """
        An Xcode-style IDE for kdb+/q, built for pv.

        Version \(version)

        Connect a pv process to run against the live engine:
          PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
        """
        alert.addButton(withTitle: "OK")
        alert.runModal()
    }

    @objc private func reload() {
        if let baseURL { webView?.load(URLRequest(url: baseURL)) }
    }

    @objc private func openInBrowser() {
        if let baseURL { NSWorkspace.shared.open(baseURL) }
    }

    @objc private func zoomIn() { webView?.pageZoom = min(2.0, (webView?.pageZoom ?? 1) + 0.1) }
    @objc private func zoomOut() { webView?.pageZoom = max(0.5, (webView?.pageZoom ?? 1) - 0.1) }
    @objc private func zoomReset() { webView?.pageZoom = 1.0 }

    @objc private func toggleDevTools() {
        guard #available(macOS 13.3, *) else { return }
        webView?.isInspectable.toggle()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
