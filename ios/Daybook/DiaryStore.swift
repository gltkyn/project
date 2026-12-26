import Foundation

struct DiaryEntry: Codable, Equatable, Identifiable {
    let id: UUID
    let recordedAt: Date
    let text: String
}

enum DiaryError: LocalizedError {
    case blankEntry
    var errorDescription: String? {
        "Write something first."
    }
}

/// The native prototype has one storage boundary. Never write from a view.
struct DiaryStore {
    let file: URL

    static func local() throws -> DiaryStore {
        let directory = try FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask,
            appropriateFor: nil, create: true
        ).appendingPathComponent("Daybook", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return DiaryStore(file: directory.appendingPathComponent("diary-v1.json"))
    }

    func read() throws -> [DiaryEntry] {
        do {
            return try JSONDecoder().decode([DiaryEntry].self, from: Data(contentsOf: file))
        } catch let error as NSError where error.domain == NSCocoaErrorDomain && error.code == NSFileReadNoSuchFileError {
            return []
        }
    }

    /// Read, preserve, then atomically commit. A corrupt file is never overwritten.
    func append(_ text: String, at date: Date = Date(), id: UUID = UUID()) throws -> [DiaryEntry] {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw DiaryError.blankEntry
        }
        var entries = try read()
        entries.append(DiaryEntry(id: id, recordedAt: date, text: text))
        let data = try JSONEncoder().encode(entries)
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        return entries
    }
}
