// COUNTERSHIFT — the web view that runs the game inside the iOS and Mac app.
// Everything is served from the app bundle; the app makes no network requests.
import Foundation
import WebKit
#if os(iOS)
import UIKit
#endif

/// Serves the game's files as app://game/... (ES modules and workers do not load over file://).
final class GameFiles: NSObject, WKURLSchemeHandler {
    private let root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    private static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css",
                                "svg": "image/svg+xml", "png": "image/png", "json": "application/json"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.count > 1 ? String(url.path.dropFirst()) : "index.html"
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let type = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let headers = ["Content-Type": "\(type); charset=utf-8", "Content-Length": "\(data.count)"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

#if os(iOS)
/// The game's vibration patterns (on, off, on... in milliseconds) as taps of the Taptic Engine.
@MainActor
enum Haptics {
    private static let generator = UIImpactFeedbackGenerator(style: .light)
    static func play(_ pattern: [Double]) {
        var at = 0.0
        for (i, ms) in pattern.enumerated() {
            if i % 2 == 0 {
                let strength = CGFloat(min(1, 0.4 + ms / 120))
                DispatchQueue.main.asyncAfter(deadline: .now() + at) { generator.impactOccurred(intensity: strength) }
            }
            at += ms / 1000
        }
    }
}
#endif

/// Keeps the saved game in UserDefaults and hands it to the page before it starts (see native.js).
@MainActor
final class GameBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private static let storeKey = "countershift.store"

    private var store: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: Self.storeKey) as? [String: String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: Self.storeKey) }
    }

    /// Re-installed after every change, so that a reload of the page (a new language) sees the latest save.
    func install(_ controller: WKUserContentController) {
        let data = (try? JSONSerialization.data(withJSONObject: store)) ?? Data("{}".utf8)
        let json = String(data: data, encoding: .utf8) ?? "{}"
        #if os(iOS)
        let haptics = UIDevice.current.userInterfaceIdiom == .phone
        #else
        let haptics = false
        #endif
        let source = "window.CS_PORTAL = true; window.CS_NATIVE = { store: \(json), haptics: \(haptics) };"
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let key = body["key"] as? String, let value = body["value"] as? String {
            var next = store
            next[key] = value
            store = next
            install(controller)
        }
        #if os(iOS)
        if let pattern = body["vibe"] as? [Double] { Haptics.play(pattern) }
        #endif
    }

    // the system may end the web process while the app is in the background: start the page again
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

@MainActor
private var bridges: [GameBridge] = []

@MainActor
func makeGameWebView(root: URL) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.setURLSchemeHandler(GameFiles(root: root), forURLScheme: "app")
    config.mediaTypesRequiringUserActionForPlayback = []
    #if os(iOS)
    config.allowsInlineMediaPlayback = true
    #endif
    let bridge = GameBridge()
    bridges.append(bridge) // the web view holds its navigation delegate only weakly
    config.userContentController.add(bridge, name: "cs")
    bridge.install(config.userContentController)

    let view = WKWebView(frame: .zero, configuration: config)
    view.navigationDelegate = bridge
    #if os(iOS)
    view.isOpaque = false
    view.backgroundColor = UIColor(red: 0x26 / 255.0, green: 0x76 / 255.0, blue: 0x9f / 255.0, alpha: 1) // the opening's sea
    view.scrollView.bounces = false
    view.scrollView.contentInsetAdjustmentBehavior = .never // the page handles the notch itself
    #endif
    return view
}

let gameURL = URL(string: "app://game/index.html")!
