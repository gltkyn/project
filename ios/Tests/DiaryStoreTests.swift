import XCTest
@testable import Daybook

final class DiaryStoreTests: XCTestCase {
    private var directory: URL!
    private var store: DiaryStore!

    override func setUpWithError() throws {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        store = DiaryStore(file: directory.appendingPathComponent("diary.json"))
    }

    override func tearDownWithError() throws {
        try FileManager.default.removeItem(at: directory)
    }

    func testVerbatimHistorySurvivesReopen() throws {
        XCTAssertEqual(try store.read(), [])
        let text = "  First line\nSecond line. Şimdi ☀️  "
        let id = UUID()
        let time = Date(timeIntervalSince1970: 123_456)
        let first = try store.append(text, at: time, id: id)
        XCTAssertEqual(first, [DiaryEntry(id: id, recordedAt: time, text: text)])
        _ = try store.append("Next entry")
        let reopened = try DiaryStore(file: store.file).read()
        XCTAssertEqual(reopened.count, 2)
        XCTAssertEqual(reopened.first, first.first)
        XCTAssertEqual(reopened.last?.text, "Next entry")
    }

    func testBlankCannotCreateRecord() throws {
        XCTAssertThrowsError(try store.append(" \n "))
        XCTAssertEqual(try store.read(), [])
    }

    func testCorruptStoreIsNotOverwritten() throws {
        let corrupt = Data("not JSON".utf8)
        try corrupt.write(to: store.file)
        XCTAssertThrowsError(try store.append("Must not overwrite"))
        XCTAssertEqual(try Data(contentsOf: store.file), corrupt)
    }
}
