import CoreMotion
import Foundation
import PanoCore

/// Measures how `MotionTracker`'s gyroscope-only world frame sits against true north while a
/// capture runs, so the panorama can carry a compass heading (`NorthReference`).
///
/// A second Core Motion stream, in the true-north frame, runs at a low rate beside
/// MotionTracker's. Each of its samples is paired with MotionTracker's attitude at the same
/// instant (both are stamped with the time since boot), and each pair measures the turn between
/// the two frames. MotionTracker itself stays on the gyroscope, so a disturbed compass only
/// shows up here, as a wide spread, and never moves the shot targets.
final class CompassTracker: @unchecked Sendable {
    private let manager = CMMotionManager()
    private let queue: OperationQueue = {
        let q = OperationQueue()
        q.maxConcurrentOperationCount = 1
        q.qualityOfService = .utility
        return q
    }()
    private let lock = NSLock()
    private var turns: [Double] = []
    private var worstCalibration: CMMagneticFieldCalibrationAccuracy?
    private var transposed: Bool?
    private weak var motion: MotionTracker?

    /// True north needs the compass and a location; without either there's no heading.
    static var isAvailable: Bool {
        CMMotionManager.availableAttitudeReferenceFrames().contains(.xTrueNorthZVertical)
    }

    func start(pairingWith motion: MotionTracker, hz: Double = 10) {
        guard Self.isAvailable, !manager.isDeviceMotionActive else { return }
        self.motion = motion
        lock.lock(); turns.removeAll(); worstCalibration = nil; lock.unlock()
        manager.deviceMotionUpdateInterval = 1 / hz
        // No calibration prompt over the capture screen; an uncalibrated compass is recorded.
        manager.showsDeviceMovementDisplay = false
        manager.startDeviceMotionUpdates(using: .xTrueNorthZVertical, to: queue) { [weak self] motion, _ in
            if let motion { self?.record(motion) }
        }
    }

    func stop() {
        manager.stopDeviceMotionUpdates()
    }

    /// The turn to true north measured so far; nil with too few samples.
    var reference: NorthReference? {
        lock.lock(); defer { lock.unlock() }
        return NorthReference.estimate(turns: turns, calibration: worstCalibration.map(Self.label))
    }

    private func record(_ m: CMDeviceMotion) {
        let r = m.rotationRate
        // While the phone turns fast, a few milliseconds between the two streams' samples is
        // already a degree; the pauses on each target give plenty of steady samples.
        guard sqrt(r.x * r.x + r.y * r.y + r.z * r.z) < 0.5,
              let orb = motion?.rotation(at: m.timestamp) else { return }
        let q = m.attitude.quaternion
        let raw = Mat3.fromQuaternion(w: q.w, x: q.x, y: q.y, z: q.z)
        lock.lock(); defer { lock.unlock() }
        if transposed == nil { transposed = MotionTracker.isTransposed(raw, gravity: m.gravity) }
        guard let flip = transposed else { return }
        turns.append(NorthReference.turn(trueNorth: flip ? raw.transposed : raw, orb: orb))
        let accuracy = m.magneticField.accuracy
        if worstCalibration.map({ accuracy.rawValue < $0.rawValue }) ?? true { worstCalibration = accuracy }
    }

    private static func label(_ a: CMMagneticFieldCalibrationAccuracy) -> String {
        switch a {
        case .uncalibrated: "uncalibrated"
        case .low: "low"
        case .medium: "medium"
        case .high: "high"
        @unknown default: "unknown"
        }
    }
}
