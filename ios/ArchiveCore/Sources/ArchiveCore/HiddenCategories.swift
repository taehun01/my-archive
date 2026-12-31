/// 쓰지 않는 카테고리를 숨긴다. 기록은 지우지 않고 화면에서만 감춘다. 무엇을 숨겼는지는 기록 파일에 넣지 않는다.
extension Archive {
    public func isShown(_ category: RecordCategory) -> Bool {
        categories.contains { $0.id == category.id }
    }

    /// 숨길 수 있는지. 기록을 꽂을 칸이 하나는 있어야 하므로 마지막 하나는 숨기지 못한다.
    public func canHide(_ category: RecordCategory) -> Bool {
        categories.contains { $0.id != category.id }
    }

    public func setShown(_ category: RecordCategory, _ isShown: Bool) throws {
        guard isShown || canHide(category) else { return }
        try change { try database.setMeta(Self.hiddenKey(category.id), isShown ? 0 : 1) }
    }

    /// 앱을 처음 열 때 고른 카테고리만 보여 주고 나머지는 숨긴다.
    public func chooseCategories(_ chosen: Set<String>) throws {
        guard allCategories.contains(where: { chosen.contains($0.id) }) else { return }
        try change {
            for category in allCategories { try database.setMeta(Self.hiddenKey(category.id), chosen.contains(category.id) ? 0 : 1) }
            try database.setMeta(Self.chosenKey, 1)
        }
    }

    func hasChosenCategories() throws -> Bool { try database.meta(Self.chosenKey) != nil }

    var isEmpty: Bool { allRecords.isEmpty && allWishes.isEmpty }

    /// 빈 서재에 쓰던 기록을 가져왔을 때 부른다. 처음에 고르지 않은 카테고리의 기록도 바로 보이게 한다.
    func showFilledCategories() throws {
        let filled = Set((allRecords + allWishes).map(\.categoryId)).subtracting(categories.map(\.id))
        guard !filled.isEmpty else { return }
        try change {
            for id in filled { try database.setMeta(Self.hiddenKey(id), 0) }
        }
    }

    /// 숨긴 카테고리의 id. 목록이 바뀌어 남는 카테고리가 없으면 모두 보여 준다.
    func hiddenCategories(in categories: [RecordCategory]) throws -> Set<String> {
        let hidden = try categories.map(\.id).filter { try database.meta(Self.hiddenKey($0)) == 1 }
        return hidden.count < categories.count ? Set(hidden) : []
    }

    private static let chosenKey = "categoriesChosen"
    private static func hiddenKey(_ id: String) -> String { "hidden:" + id }
}
