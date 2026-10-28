import Foundation

/// Compass bearings, in degrees clockwise from north. Core Motion's north frames are X north,
/// Y west, Z up, so a direction's longitude there, atan2(-y, x), is its bearing.
public enum Bearing {
    /// In 0..<360 degrees.
    public static func normalized(_ degrees: Double) -> Double {
        // Twice, since adding 360 to a tiny negative remainder rounds to 360.
        (degrees.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
    }

    /// "47° NE": whole degrees from north, and the nearest of the eight compass points.
    public static func label(_ degrees: Double) -> String {
        let d = normalized(degrees.rounded())
        let points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
        return "\(Int(d))° \(points[Int((d / 45).rounded()) % 8])"
    }

    /// Bearing, in radians, of the gyroscope-only frame's X axis, from one attitude of the device
    /// read in both frames at the same instant (device-to-world rotations).
    public static func worldX(north: Mat3, gyro: Mat3) -> Double {
        let x = (north * gyro.transposed).column(0)
        return atan2(-x.y, x.x)
    }
}

/// Running circular mean of angles, in radians.
public struct BearingMean: Sendable {
    private var x = 0.0, y = 0.0
    public private(set) var count = 0

    public init() {}

    public mutating func add(_ angle: Double) {
        x += cos(angle)
        y += sin(angle)
        count += 1
    }

    /// Length of the mean of the angles' unit vectors: 1 when they all agree.
    private var resultant: Double { count > 0 ? hypot(x, y) / Double(count) : 0 }
    public var mean: Double? { resultant > 1e-6 ? atan2(y, x) : nil }
    /// Circular standard deviation.
    public var spread: Double { sqrt(-2 * log(max(1e-12, resultant))) }
}

/// Which way north is, so every direction in the capture has a compass bearing.
public struct CaptureHeading: Codable, Hashable, Sendable {
    /// Bearing of the shot rotations' world X axis, degrees clockwise from north. Those rotations
    /// come from the gyroscope alone, so X is wherever the phone pointed when tracking began.
    public var worldX: Double
    /// Spread (circular standard deviation) of the compass readings averaged, degrees. A magnetic
    /// disturbance that is the same in every direction biases them without widening it.
    public var spread: Double
    /// From true north, or magnetic north when location was off.
    public var trueNorth: Bool
    /// Whether the readings are from while Core Motion counted the compass as calibrated. Nil in
    /// captures from before it was recorded.
    public var calibrated: Bool?

    public init(worldX: Double, spread: Double, trueNorth: Bool, calibrated: Bool? = nil) {
        self.worldX = worldX
        self.spread = spread
        self.trueNorth = trueNorth
        self.calibrated = calibrated
    }

    /// Compass bearing, in 0..<360 degrees, of the direction at `longitude` (radians) in the shot
    /// rotations' world frame.
    public func bearing(longitude: Double) -> Double {
        Bearing.normalized(worldX + degrees(longitude))
    }

    /// Whether the compass held steady and was calibrated, so the heading is worth writing into
    /// the panorama. Indoors, steel and wiring usually swing it too far.
    public var isReliable: Bool {
        spread <= Self.reliableSpread && calibrated != false
    }

    /// Widest spread of compass readings, in degrees, still trusted.
    public static let reliableSpread = 5.0
}
