/// 홈과 진열장에 어떤 기록을 어떤 순서로 놓을지.

/// 진열장의 한 단. 평점순이면 점수마다, 본 날짜순이면 해마다 하나고, 아니면 전체가 하나다.
public struct WallGroup: Equatable, Sendable {
    public enum Heading: Hashable, Sendable {
        case all
        case rating(Double)
        /// 본 해(YYYY). 날짜가 없는 기록은 nil.
        case year(String?)
    }

    public let heading: Heading
    public let records: [ArchiveRecord]
}

/// 홈에서 큰 포스터 아래에 놓는 칸.
public enum HomeSection: Equatable, Sendable, Identifiable {
    /// 보는 중인 작품과 보고 싶은 작품.
    case watching, wishes
    case shelf(RecordCategory)
    case recap

    public var id: String {
        switch self {
        case .shelf(let category): category.id
        case .recap: "recap"
        case .watching: "watching"
        case .wishes: "wishes"
        }
    }
}

extension [RecordCategory] {
    /// 저장한 순서대로 놓은 홈의 칸. 정한 적이 없으면 보는 중, 선반, 보고 싶은 작품, 리캡의 차례다. 순서에 없는 새 카테고리는 끝에 온다.
    public func homeSections(order: String) -> [HomeSection] {
        let sections = [.watching] + map(HomeSection.shelf) + [.wishes, .recap]
        let ids = order.split(separator: "\n").map(String.init)
        let placed = ids.compactMap { id in sections.first { $0.id == id } }
        let added = sections.filter { !ids.contains($0.id) }
        // 보는 중과 보고 싶은 작품이 없던 때에 정한 순서에서도 보는 중은 맨 앞에, 끝에 둔 리캡은 끝에 남긴다.
        let last = placed.last == .recap ? [HomeSection.recap] : []
        return added.filter { $0 == .watching } + placed.dropLast(last.count) + added.filter { $0 != .watching } + last
    }
}

extension [HomeSection] {
    /// 저장해 둘 순서.
    public var homeOrder: String { map(\.id).joined(separator: "\n") }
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

    /// 보거나 읽는 중인 작품을 나중에 시작한 것부터. 시작하자마자 '보는 중'이 되고 끝이 없는 것도 많은 게임은 시작한 지 60일까지만 넣는다.
    public func inProgress(today: String = CalendarDate.today()) -> [ArchiveRecord] {
        filter { record in
            guard record.status == .watching, record.period.status == .watching, RecordFields.dateMode(record.categoryId) != .single else { return false }
            guard RecordFields.dateMode(record.categoryId) == .ending else { return true }
            return record.startDate.map { CalendarDate.days(from: $0, to: today) <= 60 } ?? false
        }.sorted(by: .recent).uniqueWorks()
    }

    /// nil이면 모든 기록.
    public func inCategory(_ categoryId: String?) -> [ArchiveRecord] {
        filter { categoryId == nil || $0.categoryId == categoryId }
    }

    /// 이미 order로 정렬한 기록을 진열장의 단으로 나눈다. splitsYears가 false면 본 날짜순이어도 해로 나누지 않는다.
    public func wallGroups(by order: RecordOrder, splitsYears: Bool = true) -> [WallGroup] {
        let heading: (ArchiveRecord) -> WallGroup.Heading
        switch order {
        case .rating: heading = { .rating($0.rating) }
        case .recent, .oldest: heading = { splitsYears ? .year($0.watchedDate.map { String($0.prefix(4)) }) : .all }
        case .added, .title, .release: heading = { _ in .all }
        }
        // 정렬한 차례가 곧 단의 차례다.
        var groups: [(heading: WallGroup.Heading, records: [ArchiveRecord])] = []
        for record in self {
            let key = heading(record)
            if groups.last?.heading == key {
                groups[groups.count - 1].records.append(record)
            } else {
                groups.append((key, [record]))
            }
        }
        return groups.map { WallGroup(heading: $0.heading, records: $0.records) }
    }
}
