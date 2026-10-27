import Foundation

/// Ties Orb's world frame to true north, so a panorama can carry a compass heading.
///
/// Orb tracks attitude with the gyroscope alone (`MotionTracker` in the app), so its world X axis
/// is wherever the phone pointed when tracking began. Core Motion's true-north frame has X north,
/// Y west and Z up, but it leans on the compass, which steel and wiring swing indoors. Both frames
/// have Z up, so they differ by one turn about Z, and each pair of attitudes taken at the same
/// instant measures it.
///
/// In the true-north frame, the longitude Orb uses, atan2(-y, x), is the compass bearing:
/// clockwise from north, east at 90°.
public struct NorthReference: Codable, Hashable, Sendable {
    /// The turn about Z, counterclockwise seen from above, that takes Orb's world frame to the
    /// true-north frame, in degrees, (-180, 180].
    public var turnDegrees: Double
    /// Circular standard deviation of the turns measured, in degrees: how far the compass wandered
    /// against the gyroscope while capturing. Several degrees means a disturbed compass.
    public var spreadDegrees: Double
    public var samples: Int
    /// The magnetometer's worst calibration while capturing, as Core Motion reports it:
    /// "uncalibrated", "low", "medium" or "high".
    public var calibration: String?

    public init(turnDegrees: Double, spreadDegrees: Double, samples: Int, calibration: String? = nil) {
        self.turnDegrees = turnDegrees
        self.spreadDegrees = spreadDegrees
        self.samples = samples
        self.calibration = calibration
    }

    /// Whether to trust the heading: the compass held steady against the gyroscope and was
    /// calibrated.
    public var isReliable: Bool {
        spreadDegrees <= Self.reliableSpreadDegrees && calibration != "uncalibrated"
    }

    public static let reliableSpreadDegrees = 5.0

    /// The compass bearing, in degrees in [0, 360), of the direction at `longitude` (radians) in
    /// Orb's world frame. The stitcher centres a panorama on shot 0's longitude
    /// (`StitchReport.centerLongitude`), so that gives the bearing of the panorama's centre.
    public func bearing(longitude: Double) -> Double {
        let b = (degrees(longitude) - turnDegrees).truncatingRemainder(dividingBy: 360)
        return b < 0 ? b + 360 : b
    }

    /// The turn, in radians, that takes Orb's world frame to the true-north frame, from one
    /// attitude of the device measured in both, as device-to-world rotations.
    public static func turn(trueNorth: Mat3, orb: Mat3) -> Double {
        let w = trueNorth * orb.transposed
        return atan2(w.r1.x, w.r0.x)
    }

    /// The reference from the turns (radians) measured through a capture: their circular mean,
    /// after dropping those more than 20° from it, which a fast turn mistimed. Nil with fewer than
    /// `minimum` left.
    public static func estimate(turns: [Double], minimum: Int = 10, calibration: String? = nil) -> NorthReference? {
        guard let first = circularMean(turns) else { return nil }
        let kept = turns.filter { abs(wrapped($0 - first)) <= radians(20) }
        guard kept.count >= minimum, let mean = circularMean(kept) else { return nil }
        // Circular standard deviation, sqrt(-2 ln R), from the mean resultant length R
        let r = hypot(kept.map(sin).reduce(0, +), kept.map(cos).reduce(0, +)) / Double(kept.count)
        let spread = sqrt(max(0, -2 * log(min(1, r))))
        var turn = degrees(mean)
        if turn <= -180 { turn += 360 }
        return NorthReference(turnDegrees: turn, spreadDegrees: degrees(spread), samples: kept.count,
                              calibration: calibration)
    }

    static func circularMean(_ angles: [Double]) -> Double? {
        guard !angles.isEmpty else { return nil }
        return atan2(angles.map(sin).reduce(0, +), angles.map(cos).reduce(0, +))
    }

    static func wrapped(_ a: Double) -> Double { atan2(sin(a), cos(a)) }
}
