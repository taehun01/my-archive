/// 홈과 진열장에 어떤 기록을 어떤 순서로 놓을지.

/// 진열장의 한 단. 평점순이면 점수마다 하나, 아니면 전체가 하나다.
public struct WallGroup: Equatable, Sendable {
    /// 평점순이 아니면 nil.
    public let rating: Double?
    public let records: [ArchiveRecord]
}

extension [ArchiveRecord] {
    /// 나중에 저장한 작품부터.
    public func newestWorks(_ count: Int) -> [ArchiveRecord] {
        Array(sorted { $0.createdAt > $1.createdAt }.uniqueWorks().prefix(count))
    }

    /// 무작위로 꺼낸 작품. 여러 번 본 작품은 가장 최근 기록으로 꺼낸다.
    public func randomWorks(_ count: Int) -> [ArchiveRecord] {
        Array(sorted(by: .recent).uniqueWorks().shuffled().prefix(count))
    }

    /// 첫 작품을 가운데 두고 나머지를 오른쪽, 왼쪽 차례로 놓아 양옆이 비지 않게 한다.
    public func placedAroundFirst() -> [ArchiveRecord] {
        let indexed = enumerated().dropFirst()
        let left = indexed.filter { $0.offset % 2 == 0 }.map(\.element).reversed()
        let right = indexed.filter { $0.offset % 2 == 1 }.map(\.element)
        return left + prefix(1) + right
    }

    /// 선반 한 칸에 꽂을 작품을 최근순으로.
    public func shelfWorks(in categoryId: String) -> [ArchiveRecord] {
        inCategory(categoryId).sorted(by: .recent).uniqueWorks()
    }

    /// nil이면 모든 기록.
    public func inCategory(_ categoryId: String?) -> [ArchiveRecord] {
        filter { categoryId == nil || $0.categoryId == categoryId }
    }

    /// 제목과 시즌에서 찾는다. 찾는 말이 비어 있으면 모두 남긴다.
    public func matching(_ query: String) -> [ArchiveRecord] {
        let key = query.searchKey
        return filter { key.isEmpty || ($0.title + ($0.notes?.season ?? "")).searchKey.contains(key) }
    }

    /// 이미 order로 정렬한 기록을 진열장의 단으로 나눈다.
    public func wallGroups(by order: RecordOrder) -> [WallGroup] {
        guard order == .rating else { return isEmpty ? [] : [WallGroup(rating: nil, records: self)] }
        return Dictionary(grouping: self, by: \.rating).sorted { $0.key > $1.key }.map { WallGroup(rating: $0.key, records: $0.value) }
    }
}
