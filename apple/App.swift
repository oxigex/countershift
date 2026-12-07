// COUNTERSHIFT — one app target for iPhone, iPad and Mac.
import SwiftUI
import WebKit

@MainActor
private func loadedGame() -> WKWebView {
    let root = Bundle.main.url(forResource: "Web", withExtension: nil)!
    let view = makeGameWebView(root: root)
    view.load(URLRequest(url: gameURL))
    return view
}

#if os(iOS)
struct GameView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView { loadedGame() }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#else
struct GameView: NSViewRepresentable {
    func makeNSView(context: Context) -> WKWebView {
        let view = loadedGame()
        DispatchQueue.main.async { view.window?.makeFirstResponder(view) } // arrow keys work at once
        return view
    }
    func updateNSView(_ view: WKWebView, context: Context) {}
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
#endif

@main
struct CountershiftApp: App {
    #if os(macOS)
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    #endif

    var body: some Scene {
        WindowGroup {
            #if os(iOS)
            GameView()
                .ignoresSafeArea()
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
            #else
            GameView().frame(minWidth: 900, minHeight: 600)
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1280, height: 800)
        .commands { CommandGroup(replacing: .newItem) {} }
        #endif
    }
}
