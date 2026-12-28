import Foundation
import SQLite3

public struct DatabaseError: Error {
    public let message: String
}

/// 기기에 두는 기록. 서버의 items 표처럼 JSON을 그대로 넣고, 아직 올리지 않은 항목과 동기화 상태를 함께 둔다.
/// 기록과 '올릴 것' 표시를 한 번에 저장해, 도중에 앱이 꺼져도 고친 내용이 서버에서 빠지지 않는다.
@MainActor
final class Database {
    private nonisolated(unsafe) var handle: OpaquePointer?

    /// path가 ":memory:"이면 저장하지 않는다.
    init(path: String) throws {
        guard sqlite3_open(path, &handle) == SQLITE_OK else { throw error }
        try run("PRAGMA journal_mode = WAL")
        // rowid가 저장한 순서다. 고쳐도 바뀌지 않는다.
        try run("CREATE TABLE IF NOT EXISTS items (key TEXT PRIMARY KEY, data TEXT NOT NULL)")
        try run("CREATE TABLE IF NOT EXISTS pending (key TEXT PRIMARY KEY, updated_at INTEGER NOT NULL)")
        try run("CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value INTEGER NOT NULL)")
    }

    deinit { sqlite3_close_v2(handle) }

    func transaction<Result>(_ body: () throws -> Result) throws -> Result {
        try run("BEGIN IMMEDIATE")
        do {
            let result = try body()
            try run("COMMIT")
            return result
        } catch {
            try? run("ROLLBACK")
            throw error
        }
    }

    func items() throws -> [(key: String, data: String)] {
        var items: [(key: String, data: String)] = []
        try run("SELECT key, data FROM items ORDER BY rowid") { row in
            items.append((Self.text(row, 0), Self.text(row, 1)))
        }
        return items
    }

    /// data가 nil이면 지운다.
    func setItem(_ key: String, _ data: String?) throws {
        if let data {
            try run("INSERT INTO items (key, data) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET data = excluded.data", [.text(key), .text(data)])
        } else {
            try run("DELETE FROM items WHERE key = ?1", [.text(key)])
        }
    }

    func pending() throws -> [(key: String, updatedAt: Int)] {
        var items: [(key: String, updatedAt: Int)] = []
        try run("SELECT key, updated_at FROM pending ORDER BY rowid") { row in
            items.append((Self.text(row, 0), Int(sqlite3_column_int64(row, 1))))
        }
        return items
    }

    func setPending(_ key: String, _ updatedAt: Int) throws {
        try run("INSERT INTO pending (key, updated_at) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET updated_at = excluded.updated_at",
                [.text(key), .number(updatedAt)])
    }

    /// 보내는 동안 다시 고친 항목은 시각이 달라 남는다.
    func clearPending(_ key: String, _ updatedAt: Int) throws {
        try run("DELETE FROM pending WHERE key = ?1 AND updated_at = ?2", [.text(key), .number(updatedAt)])
    }

    func meta(_ name: String) throws -> Int? {
        var value: Int?
        try run("SELECT value FROM meta WHERE name = ?1", [.text(name)]) { row in
            value = Int(sqlite3_column_int64(row, 0))
        }
        return value
    }

    func setMeta(_ name: String, _ value: Int) throws {
        try run("INSERT INTO meta (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = excluded.value", [.text(name), .number(value)])
    }

    private enum Value {
        case text(String)
        case number(Int)
    }

    private var error: DatabaseError {
        DatabaseError(message: handle.map { String(cString: sqlite3_errmsg($0)) } ?? "열지 못함")
    }

    private func run(_ sql: String, _ values: [Value] = [], onRow: (OpaquePointer) -> Void = { _ in }) throws {
        var statement: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &statement, nil) == SQLITE_OK, let statement else { throw error }
        defer { sqlite3_finalize(statement) }
        for (index, value) in values.enumerated() {
            let position = Int32(index + 1)
            let status = switch value {
            // SQLITE_TRANSIENT: 넘긴 글자를 SQLite가 복사한다.
            case .text(let text): sqlite3_bind_text(statement, position, text, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self))
            case .number(let number): sqlite3_bind_int64(statement, position, Int64(number))
            }
            guard status == SQLITE_OK else { throw error }
        }
        while true {
            switch sqlite3_step(statement) {
            case SQLITE_ROW: onRow(statement)
            case SQLITE_DONE: return
            default: throw error
            }
        }
    }

    private static func text(_ row: OpaquePointer, _ column: Int32) -> String {
        sqlite3_column_text(row, column).map { String(cString: $0) } ?? ""
    }
}
