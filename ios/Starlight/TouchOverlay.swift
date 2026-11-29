import UIKit

/// A transparent view on top of the web view that catches taps during play.
///
/// Why: every touch the WKWebView receives makes it do synchronous work on our main thread
/// (asking the page what's under the finger, for long-press menus, link previews, etc.),
/// which delayed the display link by a frame on each tap. Touches this view catches never
/// reach the web view; it just counts them, and the coordinator hands the count to the game
/// with the next frame tick.
///
/// The page turns capture on and off (`{ type: "touchCapture" }`, see src/native/bridge.ts):
/// off in menus so HTML buttons work, and `passThrough` rects (in page CSS pixels, which equal
/// points here) let touches through to on-screen HTML buttons like Pause.
final class TouchOverlay: UIView {
    var capturing = false
    var passThrough: [CGRect] = []
    /// Taps since the last frame tick.
    private(set) var pendingTaps = 0

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isMultipleTouchEnabled = true
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// Returning nil lets the touch fall through to the web view underneath.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard capturing, !passThrough.contains(where: { $0.contains(point) }) else { return nil }
        return super.hitTest(point, with: event)
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        pendingTaps += touches.count
    }

    /// Returns the taps since the last call and resets the count.
    func takeTaps() -> Int {
        defer { pendingTaps = 0 }
        return pendingTaps
    }
}
