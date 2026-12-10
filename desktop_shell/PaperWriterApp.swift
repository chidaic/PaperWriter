import Cocoa
import WebKit
import Darwin

final class PaperWriterDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?
    private var serverPort: Int = 8788
    private var projectRoot: String = ""
    private var isStandaloneBundle: Bool = false
    private var logFilePath: String = ""
    private var termSource: DispatchSourceSignal?
    private var intSource: DispatchSourceSignal?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let resolved = resolveProjectRoot()
        projectRoot = resolved.root
        isStandaloneBundle = resolved.standalone
        serverPort = findAvailablePort(preferred: 8788)

        installSignalHandlers()
        setupMenuBar()
        setupWindow()
        startBackendServer()
        waitForBackendAndLoad()
    }

    private func installSignalHandlers() {
        signal(SIGTERM, SIG_IGN)
        signal(SIGINT, SIG_IGN)
        let ts = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
        ts.setEventHandler { NSApp.terminate(nil) }
        ts.resume()
        self.termSource = ts

        let isrc = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
        isrc.setEventHandler { NSApp.terminate(nil) }
        isrc.resume()
        self.intSource = isrc
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
            let deadline = Date().addingTimeInterval(1.5)
            while proc.isRunning && Date() < deadline {
                Thread.sleep(forTimeInterval: 0.05)
            }
            if proc.isRunning {
                kill(proc.processIdentifier, SIGKILL)
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    // MARK: - Project & Port Resolution

    private func resolveProjectRoot() -> (root: String, standalone: Bool) {
        let fm = FileManager.default
        if let plistRoot = Bundle.main.object(forInfoDictionaryKey: "PaperWriterProjectRoot") as? String,
           !plistRoot.isEmpty,
           fm.fileExists(atPath: plistRoot + "/backend/paper_writer/server.py") {
            return (plistRoot, false)
        }
        if let resPath = Bundle.main.resourcePath,
           fm.fileExists(atPath: resPath + "/backend/paper_writer/server.py") {
            return (resPath, true)
        }
        let bundleParent = Bundle.main.bundleURL.deletingLastPathComponent().path
        if fm.fileExists(atPath: bundleParent + "/backend/paper_writer/server.py") {
            return (bundleParent, false)
        }
        return (fm.currentDirectoryPath, false)
    }

    private func findAvailablePort(preferred: Int) -> Int {
        // Default port 8788 with clean fallback range 8831..8860.
        let candidates = [preferred, 8789] + Array(8831...8860)
        for candidate in candidates {
            if isPortAvailable(candidate) {
                return candidate
            }
        }
        return preferred
    }

    private func discoverTexliveBinPaths() -> [String] {
        let fm = FileManager.default
        let home = NSHomeDirectory()
        var found: [String] = []
        let fixed = [
            "/Library/TeX/texbin",
            "/usr/texbin",
            home + "/Library/TinyTeX/bin/universal-darwin",
        ]
        for p in fixed where fm.fileExists(atPath: p) {
            found.append(p)
        }
        for base in [home + "/texlive", "/usr/local/texlive"] {
            guard let years = try? fm.contentsOfDirectory(atPath: base) else { continue }
            for year in years.sorted(by: >) {
                let binRoot = "\(base)/\(year)/bin"
                guard let archs = try? fm.contentsOfDirectory(atPath: binRoot) else { continue }
                for arch in archs.sorted() {
                    let cand = "\(binRoot)/\(arch)"
                    if fm.fileExists(atPath: cand + "/latexmk") {
                        found.append(cand)
                    }
                }
            }
        }
        return found
    }

    private func isPortAvailable(_ port: Int) -> Bool {
        let sock = socket(AF_INET, SOCK_STREAM, 0)
        guard sock >= 0 else { return false }
        defer { close(sock) }
        var reuse: Int32 = 1
        setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))
        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = in_port_t(UInt16(port).bigEndian)
        addr.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
        let res = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { ptr in
                Darwin.bind(sock, ptr, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        return res == 0
    }

    // MARK: - Backend Process Management

    private func startBackendServer() {
        let fm = FileManager.default
        let venvPython = projectRoot + "/.venv/bin/python"
        let proc = Process()
        proc.currentDirectoryURL = URL(fileURLWithPath: projectRoot)

        var env = ProcessInfo.processInfo.environment
        let extraPaths = discoverTexliveBinPaths() + [
            NSHomeDirectory() + "/.local/bin",
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "/usr/bin",
            "/bin",
        ]
        let curPath = env["PATH"] ?? ""
        env["PATH"] = (extraPaths + [curPath]).filter { !$0.isEmpty }.joined(separator: ":")
        env["PYTHONPATH"] = projectRoot + "/backend"

        let logPath: String
        if isStandaloneBundle {
            let appSupport = NSHomeDirectory() + "/Library/Application Support/PaperWriter"
            let libDir = appSupport + "/library"
            let cfgDir = appSupport + "/config"
            let logsDir = NSHomeDirectory() + "/Library/Logs"
            try? fm.createDirectory(atPath: libDir, withIntermediateDirectories: true)
            try? fm.createDirectory(atPath: cfgDir, withIntermediateDirectories: true)
            try? fm.createDirectory(atPath: logsDir, withIntermediateDirectories: true)
            env["PAPER_WRITER_LIBRARY_DIR"] = libDir
            env["PAPER_WRITER_CONFIG_DIR"] = cfgDir
            logPath = logsDir + "/PaperWriter.log"
        } else {
            logPath = projectRoot + "/paper_writer_desktop.log"
        }
        self.logFilePath = logPath
        proc.environment = env

        let pythonCandidates = [
            venvPython,
            "/opt/homebrew/bin/python3",
            "/usr/local/bin/python3",
            "/usr/bin/python3",
        ]
        if let py = pythonCandidates.first(where: { fm.isExecutableFile(atPath: $0) }) {
            proc.executableURL = URL(fileURLWithPath: py)
            proc.arguments = ["-m", "paper_writer.server", "--host", "127.0.0.1", "--port", String(serverPort)]
        } else if let uv = [NSHomeDirectory() + "/.local/bin/uv", "/opt/homebrew/bin/uv", "/usr/local/bin/uv"].first(where: { fm.isExecutableFile(atPath: $0) }) {
            proc.executableURL = URL(fileURLWithPath: uv)
            proc.arguments = ["run", "python", "-m", "paper_writer.server", "--host", "127.0.0.1", "--port", String(serverPort)]
        } else {
            proc.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
            proc.arguments = ["-m", "paper_writer.server", "--host", "127.0.0.1", "--port", String(serverPort)]
        }

        let logURL = URL(fileURLWithPath: logPath)
        fm.createFile(atPath: logURL.path, contents: nil)
        if let fh = try? FileHandle(forWritingTo: logURL) {
            fh.seekToEndOfFile()
            proc.standardOutput = fh
            proc.standardError = fh
        }

        do {
            try proc.run()
            self.serverProcess = proc
        } catch {
            showStartupError("无法启动本地 Python 后端服务：\(error.localizedDescription)\n项目路径：\(projectRoot)")
        }
    }

    private func waitForBackendAndLoad() {
        guard let healthURL = URL(string: "http://127.0.0.1:\(serverPort)/api/health") else { return }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            let deadline = Date().addingTimeInterval(15.0)
            var ok = false
            while Date() < deadline {
                if let data = try? Data(contentsOf: healthURL),
                   let txt = String(data: data, encoding: .utf8),
                   txt.contains("\"ok\"") {
                    ok = true
                    break
                }
                Thread.sleep(forTimeInterval: 0.12)
            }
            DispatchQueue.main.async {
                if ok {
                    let appURL = URL(string: "http://127.0.0.1:\(self.serverPort)/")!
                    self.webView.load(URLRequest(url: appURL))
                } else {
                    self.showStartupError("本地服务在端口 \(self.serverPort) 启动超时，请查看 \(self.logFilePath)。")
                }
            }
        }
    }

    private func showStartupError(_ message: String) {
        let html = """
        <!doctype html><meta charset="utf-8">
        <body style="font-family:-apple-system,sans-serif;padding:48px;background:#f8fafc;color:#1e293b;">
        <h2 style="color:#b91c1c;">PaperWriter 启动失败</h2>
        <pre style="white-space:pre-wrap;background:#fff;padding:16px;border-radius:8px;border:1px solid #e2e8f0;">\(message)</pre>
        </body>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - Window & WebView Setup

    private func setupWindow() {
        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let w = min(1520, max(1120, screenFrame.width * 0.90))
        let h = min(960, max(720, screenFrame.height * 0.90))
        let rect = NSRect(
            x: screenFrame.midX - w / 2,
            y: screenFrame.midY - h / 2,
            width: w,
            height: h
        )

        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "PaperWriter Studio"
        window.minSize = NSSize(width: 960, height: 640)
        window.titlebarAppearsTransparent = false

        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "nativeBridge")
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        window.contentView?.addSubview(webView)

        let splash = """
        <!doctype html><meta charset="utf-8">
        <body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:-apple-system,PingFang SC,sans-serif;background:#161e2b;color:#f1f5f9;">
          <div style="width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,#2563eb,#38bdf8);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;margin-bottom:14px;">W</div>
          <div style="font-size:17px;font-weight:600;margin-bottom:6px;">PaperWriter Studio</div>
          <div style="font-size:12.5px;color:#94a3b8;">正在启动本地双语论文写作与 AI 批注工作台...</div>
        </body>
        """
        webView.loadHTMLString(splash, baseURL: nil)

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func setupMenuBar() {
        let mainMenu = NSMenu()

        // App Menu
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "关于 PaperWriter Studio", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏 PaperWriter", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "退出 PaperWriter", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        // File Menu (deliberately avoids Cmd+S so web editor Cmd+S saves directly)
        let fileItem = NSMenuItem()
        let fileMenu = NSMenu(title: "文件")
        let switchItem = NSMenuItem(title: "切换论文项目目录...", action: #selector(menuSwitchProjectDir), keyEquivalent: "o")
        switchItem.target = self
        fileMenu.addItem(switchItem)
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileItem.submenu = fileMenu
        mainMenu.addItem(fileItem)

        // Edit Menu (critical for Cmd+C/V/X/A/Z in WKWebView)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        // View Menu
        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "视图")
        let reloadItem = NSMenuItem(title: "重新加载界面", action: #selector(menuReload), keyEquivalent: "r")
        reloadItem.target = self
        viewMenu.addItem(reloadItem)
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        // Window Menu
        let winItem = NSMenuItem()
        let winMenu = NSMenu(title: "窗口")
        winMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        winItem.submenu = winMenu
        mainMenu.addItem(winItem)

        NSApp.mainMenu = mainMenu
    }

    @objc private func menuSwitchProjectDir() {
        openDirectoryPicker(title: "选择要关联或导入的论文项目目录") { [weak self] path in
            guard let self else { return }
            if let data = try? JSONSerialization.data(withJSONObject: path, options: .fragmentsAllowed),
               let jsonStr = String(data: data, encoding: .utf8) {
                self.webView.evaluateJavaScript("window.__paperWriterQuickLinkDir ? window.__paperWriterQuickLinkDir(\(jsonStr)) : false;") { result, _ in
                    if let handled = result as? Bool, handled {
                        return
                    }
                    self.switchProjectDirectory(path)
                }
            } else {
                self.switchProjectDirectory(path)
            }
        }
    }

    private func openDirectoryPicker(title: String, onPicked: @escaping (String) -> Void) {
        let panel = NSOpenPanel()
        panel.title = title
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { resp in
            guard resp == .OK, let url = panel.url else { return }
            onPicked(url.path)
        }
    }

    private func switchProjectDirectory(_ path: String) {
        guard let endpoint = URL(string: "http://127.0.0.1:\(serverPort)/api/project_dir") else { return }
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["acl_dir": path])

        URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
            guard let self else { return }
            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 500
            DispatchQueue.main.async {
                if let error {
                    self.showSimpleAlert(title: "切换目录失败", message: error.localizedDescription)
                    return
                }
                if statusCode == 200 {
                    self.webView.reload()
                } else {
                    var errMsg = "所选目录无效"
                    if let data,
                       let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                       let msg = obj["error"] as? String {
                        errMsg = msg
                    }
                    self.showSimpleAlert(title: "无法切换论文目录", message: errMsg)
                }
            }
        }.resume()
    }

    private func showSimpleAlert(title: String, message: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: "好")
        alert.beginSheetModal(for: window, completionHandler: nil)
    }

    @objc private func menuReload() {
        webView.evaluateJavaScript("window.__paperWriterRefresh ? window.__paperWriterRefresh() : false;") { [weak self] result, _ in
            if let handled = result as? Bool, handled {
                return
            }
            self?.webView.reload()
        }
    }

    // MARK: - Native Bridge

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "nativeBridge",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "copyText":
            if let text = body["text"] as? String {
                let pb = NSPasteboard.general
                pb.clearContents()
                pb.setString(text, forType: .string)
            }
        case "pickDirectory":
            let title = (body["title"] as? String) ?? "选择本地论文项目目录"
            let target = (body["target"] as? String) ?? "linkProject"
            openDirectoryPicker(title: title) { [weak self] path in
                guard let self else { return }
                if let pData = try? JSONSerialization.data(withJSONObject: path, options: .fragmentsAllowed),
                   let tData = try? JSONSerialization.data(withJSONObject: target, options: .fragmentsAllowed),
                   let pJson = String(data: pData, encoding: .utf8),
                   let tJson = String(data: tData, encoding: .utf8) {
                    self.webView.evaluateJavaScript("window.__paperWriterDirPicked && window.__paperWriterDirPicked(\(pJson), \(tJson));")
                }
            }
        case "openExternalUrl":
            if let urlStr = body["url"] as? String, let url = URL(string: urlStr) {
                NSWorkspace.shared.open(url)
            }
        default:
            break
        }
    }

    // MARK: - WKUIDelegate

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "PaperWriter Studio"
        alert.informativeText = message
        alert.addButton(withTitle: "好")
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "确认操作"
        alert.informativeText = message
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = "PaperWriter Studio"
        alert.informativeText = prompt
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 360, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.beginSheetModal(for: window) { resp in
            if resp == .alertFirstButtonReturn {
                completionHandler(input.stringValue)
            } else {
                completionHandler(nil)
            }
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }
}

let app = NSApplication.shared
let delegate = PaperWriterDelegate()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
