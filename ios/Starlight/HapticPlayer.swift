import CoreHaptics

/// Plays haptic patterns sent by the page (see src/engine/haptics.ts) with Core Haptics.
///
/// Each event has an intensity and a sharpness (0–1). Without a duration it's an instant tap
/// (a "transient" event); with one it's a sustained buzz ("continuous"), optionally faded out
/// with an intensity curve.
final class HapticPlayer {
    private var engine: CHHapticEngine?

    init() {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        do {
            let engine = try CHHapticEngine()
            engine.playsHapticsOnly = true
            // iOS stops the engine when the app goes to the background, and can reset it.
            // Start it again so the next haptic still plays.
            engine.resetHandler = { [weak engine] in try? engine?.start() }
            engine.stoppedHandler = { [weak engine] _ in try? engine?.start() }
            try engine.start()
            self.engine = engine
        } catch {
            print("Haptics unavailable: \(error)")
        }
    }

    /// `events`: the page's `HapticEvent` objects (time, intensity, sharpness, duration?, fadeOut?).
    func play(_ events: [[String: Any]]) {
        guard let engine else { return }
        var hapticEvents: [CHHapticEvent] = []
        var curves: [CHHapticParameterCurve] = []

        for e in events {
            let time = e["time"] as? Double ?? 0
            let params = [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: clamp01(e["intensity"])),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: clamp01(e["sharpness"])),
            ]
            if let duration = e["duration"] as? Double, duration > 0 {
                hapticEvents.append(CHHapticEvent(
                    eventType: .hapticContinuous, parameters: params, relativeTime: time, duration: duration))
                if e["fadeOut"] as? Bool == true {
                    // Scale intensity from 100% down to 0 across the buzz
                    curves.append(CHHapticParameterCurve(
                        parameterID: .hapticIntensityControl,
                        controlPoints: [
                            .init(relativeTime: 0, value: 1),
                            .init(relativeTime: duration, value: 0),
                        ],
                        relativeTime: time))
                }
            } else {
                hapticEvents.append(CHHapticEvent(eventType: .hapticTransient, parameters: params, relativeTime: time))
            }
        }

        do {
            let pattern = try CHHapticPattern(events: hapticEvents, parameterCurves: curves)
            do {
                try engine.makePlayer(with: pattern).start(atTime: CHHapticTimeImmediate)
            } catch {
                // iOS stops the engine when the app goes to the background or the phone locks,
                // and restarting it from `stoppedHandler` fails while we're still backgrounded.
                // So restart it here, now that we're in the foreground again, and retry once.
                try engine.start()
                try engine.makePlayer(with: pattern).start(atTime: CHHapticTimeImmediate)
            }
        } catch {
            print("Haptic failed: \(error)")
        }
    }

    private func clamp01(_ value: Any?) -> Float {
        Float(max(0, min(1, value as? Double ?? 0)))
    }
}
