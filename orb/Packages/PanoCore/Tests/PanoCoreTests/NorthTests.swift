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

    private func wrapped(_ a: Double) -> Double { atan2(sin(a), cos(a)) }

    func testWorldXRecoversTheYawBetweenFramesAtAnyAttitude() {
        for turn in [-179.0, -90, -12.5, 0, 33, 90, 179.5] {
            for (yaw, pitch, roll) in [(0.0, 90.0, 0.0), (40.0, 80.0, 5.0), (-120.0, 100.0, -8.0), (200.0, 10.0, 0.0)] {
                let gyro = attitude(yaw: radians(yaw), pitch: radians(pitch), roll: radians(roll))
                // The north frame is the gyroscope's turned by `turn` about Z, so the gyroscope's
                // X sits at longitude -turn in it.
                let north = Mat3.rotation(axis: up, angle: radians(turn)) * gyro
                let got = Bearing.worldX(north: north, gyro: gyro)
                XCTAssertEqual(wrapped(got + radians(turn)), 0, accuracy: 1e-9,
                               "turn \(turn) at yaw \(yaw) pitch \(pitch)")
            }
        }
    }

    func testBearingIsClockwiseFromNorth() {
        // The gyroscope's X axis points east: in the north frame (X north, Y west), that's -Y.
        let east = Vec3(0, -1, 0)
        let worldX = Bearing.worldX(north: Mat3(columns: east, Vec3(1, 0, 0), up), gyro: .identity)
        XCTAssertEqual(degrees(worldX), 90, accuracy: 1e-9)
        let heading = CaptureHeading(worldX: degrees(worldX), spread: 0, trueNorth: true)
        XCTAssertEqual(heading.bearing(longitude: 0), 90, accuracy: 1e-9)  // X: east
        XCTAssertEqual(heading.bearing(longitude: radians(90)), 180, accuracy: 1e-9)  // clockwise: south
        XCTAssertEqual(heading.bearing(longitude: radians(-90)), 0, accuracy: 1e-9)  // north
        XCTAssertEqual(heading.bearing(longitude: radians(-100)), 350, accuracy: 1e-9)
    }

    /// The whole chain on a synthetic capture: shot 0 aims east-north-east (bearing 67.5°), the
    /// gyroscope's frame starts at an arbitrary turn, and the panorama's centre comes out at 67.5°.
    func testPanoramaCentreBearingFromShotZero() {
        let arbitrary = radians(123.0)  // north frame -> gyroscope frame
        let bearing = radians(67.5)
        // In the north frame the camera's optical axis is at longitude = bearing, level.
        let axisNorth = Vec3(cos(bearing), -sin(bearing), 0)
        let axisGyro = Mat3.rotation(axis: up, angle: -arbitrary) * axisNorth
        let centre = atan2(-axisGyro.y, axisGyro.x)  // as the stitcher centres the panorama
        let device = attitude(yaw: 0.3, pitch: radians(90), roll: 0)
        var mean = BearingMean()
        for k in 0..<30 {
            let noise = radians(0.5 * sin(Double(k)))
            mean.add(Bearing.worldX(north: Mat3.rotation(axis: up, angle: arbitrary + noise) * device, gyro: device))
        }
        let heading = CaptureHeading(worldX: Bearing.normalized(degrees(mean.mean!)), spread: degrees(mean.spread),
                                     trueNorth: true, calibrated: true)
        XCTAssertEqual(heading.bearing(longitude: centre), 67.5, accuracy: 0.1)
        XCTAssertLessThan(heading.spread, 1)
        XCTAssertTrue(heading.isReliable)
    }

    func testMeanWrapsAroundSouth() {
        var mean = BearingMean()
        for k in 0..<20 { mean.add(radians(k % 2 == 0 ? 179 : -179)) }
        XCTAssertEqual(abs(degrees(mean.mean!)), 180, accuracy: 1e-6)
        XCTAssertEqual(degrees(mean.spread), 1, accuracy: 0.01)
    }

    func testMeanNeedsReadings() {
        XCTAssertNil(BearingMean().mean)
        var opposite = BearingMean()
        opposite.add(0)
        opposite.add(.pi)
        XCTAssertNil(opposite.mean)
    }

    func testDisturbedOrUncalibratedCompassIsNotReliable() {
        var mean = BearingMean()
        for k in 0..<40 { mean.add(radians(15 * sin(Double(k)))) }
        XCTAssertGreaterThan(degrees(mean.spread), CaptureHeading.reliableSpread)
        XCTAssertFalse(CaptureHeading(worldX: 0, spread: degrees(mean.spread), trueNorth: true).isReliable)
        XCTAssertFalse(CaptureHeading(worldX: 0, spread: 1, trueNorth: true, calibrated: false).isReliable)
        XCTAssertTrue(CaptureHeading(worldX: 0, spread: 1, trueNorth: true, calibrated: true).isReliable)
    }

    func testOlderCapturesStillDecode() throws {
        struct Record: Codable { var heading: CaptureHeading? }
        XCTAssertNil(try JSONDecoder().decode(Record.self, from: Data("{}".utf8)).heading)
        // From before `calibrated` was recorded: trusted on its spread alone.
        let json = #"{"heading": {"worldX": 12.5, "spread": 2, "trueNorth": true}}"#
        let heading = try XCTUnwrap(JSONDecoder().decode(Record.self, from: Data(json.utf8)).heading)
        XCTAssertNil(heading.calibrated)
        XCTAssertTrue(heading.isReliable)
    }

    func testLabel() {
        XCTAssertEqual(Bearing.label(47), "47° NE")
        XCTAssertEqual(Bearing.label(359.6), "0° N")
        XCTAssertEqual(Bearing.label(-90), "270° W")
        XCTAssertLessThan(Bearing.normalized(-1e-15), 360)
    }
}
