import Foundation

public struct RecordCategory: Codable, Equatable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    /// 웹에서 고른 이모지. 화면에서는 SF Symbols로 바꿔 보여 준다.
    public let icon: String
    /// 아이콘 색 id. 없으면 아이콘 모양의 기본색을 쓴다.
    public var color: String?

    /// 작품 검색 API의 경로. 없는 카테고리는 제목을 직접 입력한다.
    public var catalog: String? { Self.catalogs[id] }

    private static let catalogs = [
        "movie": "movies", "drama": "tv", "animation": "animation", "program": "tv", "book": "books", "game": "games",
        "performance": "performances", "concert": "concerts",
    ]

    /// 본 날짜의 앞뒤에서 작품을 찾는지. 공연은 같은 제목으로 여러 번 열린다.
    public var isSearchedByDate: Bool { id == "performance" || id == "concert" }

    public static let defaults: [RecordCategory] = [
        RecordCategory(id: "movie", label: "영화", icon: "🎬"),
        RecordCategory(id: "drama", label: "드라마", icon: "📺"),
        RecordCategory(id: "animation", label: "애니메이션", icon: "🎨"),
        RecordCategory(id: "book", label: "책", icon: "📚"),
        RecordCategory(id: "game", label: "게임", icon: "🎮"),
        RecordCategory(id: "program", label: "TV 프로그램", icon: "📡"),
        RecordCategory(id: "performance", label: "공연", icon: "🎭"),
        RecordCategory(id: "concert", label: "콘서트", icon: "🎵"),
    ]

    /// 목록에 없는 카테고리의 기록에 쓴다.
    static func unknown(_ id: String) -> RecordCategory { RecordCategory(id: id, label: "기타", icon: "⭐") }

    /// 저장된 목록을 해석한다. 저장한 뒤에 생긴 기본 카테고리는 끝에 붙인다. 형식이 잘못되면 nil.
    static func parse(_ json: String) -> [RecordCategory]? {
        guard let items = try? JSONDecoder().decode([RecordCategory].self, from: Data(json.utf8)) else { return nil }
        let ids = Set(items.map(\.id))
        guard ids.count == items.count, items.allSatisfy({ !$0.label.isBlank }) else {
            return nil
        }
        return items + defaults.filter { !ids.contains($0.id) }
    }
}
