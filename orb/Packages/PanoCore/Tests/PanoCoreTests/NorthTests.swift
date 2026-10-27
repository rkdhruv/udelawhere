import Foundation
import XCTest
@testable import PanoCore

final class NorthTests: XCTestCase {
    private let up = Vec3(0, 0, 1)

    /// A device attitude: yaw about Z, then pitch and roll, as a device-to-world rotation.
    private func attitude(yaw: Double, pitch: Double, roll: Double) -> Mat3 {
        Mat3.rotation(axis: up, angle: yaw) * Mat3.rotation(axis: Vec3(1, 0, 0), angle: pitch)
            * Mat3.rotation(axis: Vec3(0, 1, 0), angle: roll)
    }

    func testTurnRecoversTheYawBetweenFramesAtAnyAttitude() {
        for turn in [-179.0, -90, -12.5, 0, 33, 90, 179.5] {
            for (yaw, pitch, roll) in [(0.0, 90.0, 0.0), (40.0, 80.0, 5.0), (-120.0, 100.0, -8.0), (200.0, 10.0, 0.0)] {
                let orb = attitude(yaw: radians(yaw), pitch: radians(pitch), roll: radians(roll))
                let trueNorth = Mat3.rotation(axis: up, angle: radians(turn)) * orb
                let got = degrees(NorthReference.turn(trueNorth: trueNorth, orb: orb))
                XCTAssertEqual(NorthReference.wrapped(radians(got - turn)), 0, accuracy: 1e-9,
                               "turn \(turn) at yaw \(yaw) pitch \(pitch)")
            }
        }
    }

    func testBearingIsClockwiseFromTrueNorth() {
        // Orb's X axis points east: the turn to the true-north frame (X north, Y west) is -90°.
        let east = Vec3(0, -1, 0)  // east in the true-north frame
        let turn = NorthReference.turn(trueNorth: Mat3(columns: east, Vec3(1, 0, 0), up), orb: .identity)
        XCTAssertEqual(degrees(turn), -90, accuracy: 1e-9)
        let ref = NorthReference(turnDegrees: degrees(turn), spreadDegrees: 0, samples: 10)
        XCTAssertEqual(ref.bearing(longitude: 0), 90, accuracy: 1e-9)  // Orb's X: east
        XCTAssertEqual(ref.bearing(longitude: radians(90)), 180, accuracy: 1e-9)  // clockwise: south
        XCTAssertEqual(ref.bearing(longitude: radians(-90)), 0, accuracy: 1e-9)  // north
        XCTAssertEqual(ref.bearing(longitude: radians(-100)), 350, accuracy: 1e-9)
    }

    /// The whole chain on a synthetic capture: shot 0 aims due east-north-east (bearing 67.5°),
    /// the gyroscope's frame starts at an arbitrary turn, and the bearing of the panorama's centre
    /// comes out as 67.5°.
    func testPanoramaCentreBearingFromShotZero() {
        let arbitrary = radians(123.0)  // true-north frame -> Orb's frame
        let bearing = radians(67.5)
        // In the true-north frame the camera's optical axis is at longitude = bearing, level.
        let axisTrue = Vec3(cos(bearing), -sin(bearing), 0)
        let axisOrb = Mat3.rotation(axis: up, angle: -arbitrary) * axisTrue
        let centre = atan2(-axisOrb.y, axisOrb.x)  // as the stitcher centres the panorama
        let device = attitude(yaw: 0.3, pitch: radians(90), roll: 0)
        let turns = (0..<30).map { k -> Double in
            let noise = radians(0.5 * sin(Double(k)))
            return NorthReference.turn(trueNorth: Mat3.rotation(axis: up, angle: arbitrary + noise) * device, orb: device)
        }
        let ref = NorthReference.estimate(turns: turns)!
        XCTAssertEqual(ref.bearing(longitude: centre), 67.5, accuracy: 0.1)
        XCTAssertLessThan(ref.spreadDegrees, 1)
        XCTAssertTrue(ref.isReliable)
    }

    func testEstimateWrapsAroundAndDropsMistimedTurns() {
        var turns = (0..<20).map { radians($0 % 2 == 0 ? 179 : -179) }
        turns.append(radians(100))  // a pairing mistimed during a fast turn
        let ref = NorthReference.estimate(turns: turns)!
        XCTAssertEqual(ref.samples, 20)
        XCTAssertEqual(abs(ref.turnDegrees), 180, accuracy: 1e-6)
        XCTAssertEqual(ref.spreadDegrees, 1, accuracy: 0.01)
    }

    func testEstimateNeedsEnoughSamples() {
        XCTAssertNil(NorthReference.estimate(turns: []))
        XCTAssertNil(NorthReference.estimate(turns: [0, 0.01, 0.02]))
    }

    func testDisturbedCompassIsNotReliable() {
        let turns = (0..<40).map { radians(15 * sin(Double($0))) }
        let ref = NorthReference.estimate(turns: turns)!
        XCTAssertGreaterThan(ref.spreadDegrees, NorthReference.reliableSpreadDegrees)
        XCTAssertFalse(ref.isReliable)
        XCTAssertFalse(NorthReference(turnDegrees: 0, spreadDegrees: 1, samples: 10, calibration: "uncalibrated").isReliable)
    }

    func testOldCapturesWithoutAReferenceStillDecode() throws {
        struct Record: Codable { var north: NorthReference? }
        let r = try JSONDecoder().decode(Record.self, from: Data("{}".utf8))
        XCTAssertNil(r.north)
    }
}
