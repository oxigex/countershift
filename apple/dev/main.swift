// Developer tool, not part of the app: runs the app's own web view off screen on this Mac.
//   harness WEB_DIR JOB.js OUT_DIR WIDTH HEIGHT ZOOM [--test-page]
// JOB.js is the body of an async function. It may call `await shot('name')` (a picture of the view,
// WIDTH*ZOOM x HEIGHT*ZOOM pixels); what it returns is printed. A line `//RELOAD` splits it into parts,
// and the page is reloaded between them.
// --test-page runs the page as a developer build (unlocks window.__cs) instead of as the shipped app.
import AppKit
import WebKit

let args = CommandLine.arguments
let root = URL(fileURLWithPath: args[1])
let job = try! String(contentsOfFile: args[2], encoding: .utf8)
let outDir = URL(fileURLWithPath: args[3])
let width = Double(args[4])!, height = Double(args[5])!, zoom = Double(args[6])!
let testPage = args.contains("--test-page")

@MainActor
final class Harness: NSObject, WKScriptMessageHandlerWithReply {
    var view: WKWebView!
    var window: NSWindow!

    func start() {
        view = makeGameWebView(root: root)
        let controller = view.configuration.userContentController
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "harness")
        var setup = """
        Object.defineProperty(window, 'devicePixelRatio', { get: () => \(zoom) });
        window.CS_DPR_MAX = \(zoom);
        window.__errors = [];
        window.addEventListener('error', e => __errors.push(String(e.message || e.type)));
        window.addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
        """
        if testPage { setup += "window.CS_PORTAL = false; window.CS_NATIVE = null; localStorage.setItem('cs.dev', '1');" }
        controller.addUserScript(WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let frame = NSRect(x: 0, y: 0, width: width * zoom, height: height * zoom)
        window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
        view.frame = frame
        view.pageZoom = zoom
        window.contentView = view
        window.alphaValue = 0.01          // on screen for WebKit, invisible to the person at the Mac
        window.ignoresMouseEvents = true
        window.orderBack(nil)
        view.load(URLRequest(url: gameURL))
        Task { await run() }
    }

    func wait(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }

    func ready() async {
        for _ in 0..<100 {
            let ok = try? await view.callAsyncJavaScript("return document.body.classList.contains('ready')", contentWorld: .page)
            if ok as? Bool == true { return }
            await wait(0.2)
        }
        print("page never became ready")
    }

    func run() async {
        await ready()
        for (i, part) in job.components(separatedBy: "//RELOAD").enumerated() {
            if i > 0 {
                view.reload()
                await wait(1)
                await ready()
            }
            let wrapped = "const shot = name => window.webkit.messageHandlers.harness.postMessage({ shot: name });\n" + part
            do {
                let result = try await view.callAsyncJavaScript(wrapped, contentWorld: .page)
                print(result ?? "done")
            } catch {
                print("script failed: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error)")
            }
        }
        exit(0)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let name = body["shot"] as? String else { return (nil, "unknown") }
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        do {
            let image = try await view.takeSnapshot(configuration: config)
            guard let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let png = rep.representation(using: .png, properties: [:]) else { return (nil, "no picture") }
            try png.write(to: outDir.appendingPathComponent(name + ".png"))
            return ("\(rep.pixelsWide)x\(rep.pixelsHigh)", nil)
        } catch { return (nil, "\(error)") }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let harness = MainActor.assumeIsolated { Harness() }
MainActor.assumeIsolated { harness.start() }
DispatchQueue.main.asyncAfter(deadline: .now() + 120) { print("timed out"); exit(1) }
app.run()
