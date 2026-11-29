import CoreMotion
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// A full-screen WKWebView that runs the web build of the game from inside the app bundle,
/// with a `TouchOverlay` on top that catches gameplay taps.
struct GameWebView: UIViewRepresentable {
    static let scheme = "starlight"

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> UIView {
        let config = WKWebViewConfiguration()
        // Serve the bundled `dist/` folder at starlight://game/... instead of file://,
        // so the page behaves like a normal website (ES modules, fetch, motion events).
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: Self.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        // Tell the page it's inside the app (before any game code runs), so it listens
        // for our CoreMotion readings instead of the browser's deviceorientation event.
        config.userContentController.addUserScript(WKUserScript(
            source: "window.starlightNative = true;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        // Messages from the page: window.webkit.messageHandlers.starlight.postMessage(...)
        // (see src/native/bridge.ts).
        config.userContentController.add(context.coordinator, name: "starlight")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true // Safari > Develop menu can attach to the app
        #endif

        let overlay = TouchOverlay()
        let container = UIView()
        container.backgroundColor = .black
        for view in [webView, overlay] as [UIView] {
            view.frame = container.bounds
            view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            container.addSubview(view)
        }

        webView.load(URLRequest(url: URL(string: "\(Self.scheme)://game/index.html")!))
        context.coordinator.startMotion(sendingTo: webView, overlay: overlay)
        return container
    }

    func updateUIView(_ uiView: UIView, context: Context) {}

    static func dismantleUIView(_ uiView: UIView, coordinator: Coordinator) {
        coordinator.stopMotion()
    }

    final class Coordinator: NSObject, WKUIDelegate, WKScriptMessageHandler {
        private let motion = CMMotionManager()
        private var displayLink: CADisplayLink?
        private weak var webView: WKWebView?
        private weak var overlay: TouchOverlay?
        private let haptics = HapticPlayer()
        /// True while the page is still running the previous frame; skip ticks rather than pile them up.
        private var frameInFlight = false
        // Debug timing, printed once a second as a `[native]` line (see `reportTiming`).
        private var lastLinkTime: CFTimeInterval = 0
        private var worstLinkGapMs = 0.0
        private var skippedTicks = 0
        private var worstRoundTripMs = 0.0
        private var reportStart: CFTimeInterval = 0

        /// Drives the game from the screen's refresh. On every refresh (CADisplayLink) we send
        /// the page the latest CoreMotion gravity reading, then tell it to run one frame.
        /// The page converts gravity into tilt angles (see src/input/gravityToTilt.ts) and the
        /// tick drives the game loop (see src/native/ticker.ts) instead of requestAnimationFrame,
        /// which WebKit throttles unevenly in Low Power Mode.
        func startMotion(sendingTo webView: WKWebView, overlay: TouchOverlay) {
            self.webView = webView
            self.overlay = overlay
            if motion.isDeviceMotionAvailable { // not on the Simulator
                motion.deviceMotionUpdateInterval = 1.0 / 120.0
                motion.startDeviceMotionUpdates() // we read the latest value on each tick
            }
            let link = CADisplayLink(target: self, selector: #selector(tick))
            link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            link.add(to: .main, forMode: .common)
            displayLink = link
        }

        @objc private func tick(_ link: CADisplayLink) {
            let now = CACurrentMediaTime()
            if lastLinkTime > 0 { worstLinkGapMs = max(worstLinkGapMs, (now - lastLinkTime) * 1000) }
            lastLinkTime = now
            reportTiming(now)
            guard let webView else { return }
            if frameInFlight {
                skippedTicks += 1
                return
            }
            var js = ""
            if let g = motion.deviceMotion?.gravity {
                js += "window.dispatchEvent(new CustomEvent('starlight:gravity', "
                    + "{ detail: { x: \(g.x), y: \(g.y), z: \(g.z) } }));"
            }
            let taps = overlay?.takeTaps() ?? 0
            if taps > 0 {
                js += "for (let i = 0; i < \(taps); i++) window.starlightTap && window.starlightTap();"
            }
            js += "window.starlightTick && window.starlightTick(\(link.targetTimestamp * 1000)); 0"
            frameInFlight = true
            webView.evaluateJavaScript(js) { [weak self] _, _ in
                guard let self else { return }
                self.frameInFlight = false
                self.worstRoundTripMs = max(self.worstRoundTripMs, (CACurrentMediaTime() - now) * 1000)
            }
        }

        /// Once a second: how late the display link fired on our main thread (`linkGap`, should be
        /// ~16.7ms), how many ticks we skipped because the page was still busy, and the slowest
        /// tick → page → reply round trip.
        private func reportTiming(_ now: CFTimeInterval) {
            if reportStart == 0 { reportStart = now }
            guard now - reportStart >= 1 else { return }
            print(String(format: "[native] linkGap=%.1fms skipped=%d roundTrip=%.1fms",
                         worstLinkGapMs, skippedTicks, worstRoundTripMs))
            fflush(stdout)
            reportStart = now
            worstLinkGapMs = 0
            skippedTicks = 0
            worstRoundTripMs = 0
        }

        func stopMotion() {
            displayLink?.invalidate() // also releases the link's strong reference to us
            displayLink = nil
            motion.stopDeviceMotionUpdates()
        }

        /// A message from the page. `{ type: "log", message }` prints to stdout, which
        /// `pnpm ios:install --console` streams back to the Mac.
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
            switch type {
            case "log":
                print(body["message"] as? String ?? "")
                fflush(stdout) // stdout is buffered when not a terminal; send each line right away
            case "haptic":
                haptics.play(body["events"] as? [[String: Any]] ?? [])
            case "touchCapture":
                overlay?.capturing = body["enabled"] as? Bool ?? false
                let rects = body["passThrough"] as? [[String: Double]] ?? []
                overlay?.passThrough = rects.map {
                    CGRect(x: $0["x"] ?? 0, y: $0["y"] ?? 0, width: $0["width"] ?? 0, height: $0["height"] ?? 0)
                }
            default:
                break
            }
        }

        // Fallback: if the page ever asks for browser motion access, grant it without a prompt.
        func webView(
            _ webView: WKWebView,
            requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            decisionHandler(.grant)
        }
    }
}

/// Answers starlight://game/<path> requests with files from the bundled `dist` folder.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.resourceURL!.appendingPathComponent("dist")

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let fileURL = root.appendingPathComponent(path)

        // Refuse anything that escapes the dist folder (e.g. "/../").
        guard fileURL.standardizedFileURL.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: fileURL)
        else {
            let response = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!
            task.didReceive(response)
            task.didFinish()
            return
        }

        let mime = UTType(filenameExtension: fileURL.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": mime, "Content-Length": String(data.count)]
        )!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
