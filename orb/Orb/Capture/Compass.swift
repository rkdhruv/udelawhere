import CoreMotion
import Foundation
import PanoCore
import SwiftUI

/// Finds which way north is in `MotionTracker`'s gyroscope-only frame, whose X axis points
/// wherever the phone happened to when tracking began. A second tracker, steered by the compass,
/// reads the same attitudes against north, and each pair of readings gives the bearing of that X
/// axis. The compass swings near steel and wiring, which is why the shots don't use it directly,
/// but a capture turns the phone all the way round, and averaging over it evens the swings out.
@MainActor
final class Compass {
    private var tracker = MotionTracker()
    private var trueNorth = true
    private var all = BearingMean()
    private var calibrated = BearingMean()
    private var first: TimeInterval?
    private var last: TimeInterval?

    /// True north needs location access, for the magnetic declination; without it, the
    /// bearings are from magnetic north.
    func start(trueNorth: Bool) {
        self.trueNorth = trueNorth
        tracker = MotionTracker(frame: trueNorth ? .xTrueNorthZVertical : .xMagneticNorthZVertical)
        all = BearingMean()
        calibrated = BearingMean()
        first = nil
        last = nil
        tracker.start(hz: 30)
    }

    func stop() {
        tracker.stop()
    }

    /// Pairs the newest compass reading with `motion`'s attitude at the same instant. Call
    /// often while capturing.
    func update(against motion: MotionTracker) {
        guard let north = tracker.latest, north.time != last else { return }
        last = north.time
        if first == nil { first = north.time }
        // The compass frame takes a moment to settle after it starts.
        guard let first, north.time - first > 1, let gyro = motion.rotation(at: north.time) else { return }
        let x = Bearing.worldX(north: north.rotation, gyro: gyro)
        all.add(x)
        if north.compassCalibrated { calibrated.add(x) }
    }

    /// Readings from while Core Motion counted the compass as calibrated, if there are enough;
    /// nil until there are enough of any.
    var heading: CaptureHeading? {
        let isCalibrated = calibrated.count >= 30
        let readings = isCalibrated ? calibrated : all
        guard readings.count >= 30, let mean = readings.mean else { return nil }
        return CaptureHeading(worldX: Bearing.normalized(mean * 180 / .pi), spread: readings.spread * 180 / .pi,
                              trueNorth: trueNorth, calibrated: isCalibrated)
    }
}

/// The bearing the camera or the view faces, with an arrow that points north.
struct BearingLabel: View {
    let degrees: Double

    var body: some View {
        Label {
            Text(Bearing.label(degrees))
        } icon: {
            Image(systemName: "location.north.fill").rotationEffect(.degrees(-degrees))
        }
        .font(.caption.monospacedDigit())
        .padding(.horizontal, 10).padding(.vertical, 5)
        .background(.ultraThinMaterial, in: Capsule())
        .accessibilityLabel("Facing \(Bearing.label(degrees))")
    }
}
