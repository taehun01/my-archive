/// 홈의 큰 포스터에 어떤 작품을 꺼내 놓을지.

public enum HeroTheme: String, Sendable, CaseIterable {
    case newest, favorites, longAgo, thisTime, random
}

extension [ArchiveRecord] {
    /// 주제에 맞는 작품. 첫 작품을 가운데에 놓는다. 새로 꽂은 작품만 순서가 있고 나머지는 부를 때마다 섞인다.
    public func heroWorks(_ theme: HeroTheme, count: Int, today: String = CalendarDate.today()) -> [ArchiveRecord] {
        switch theme {
        case .newest: return newestWorks(count)
        case .random: return randomWorks(count)
        case .favorites:
            let works = Dictionary(grouping: self, by: \.workKey)
            return filter { works[$0.workKey]!.averageRating >= 4 }.randomWorks(count)
        case .longAgo:
            // 다시 본 작품은 마지막으로 본 날로 따진다. 기록을 시작한 지 얼마 안 됐어도 나오게, 날수가 아니라 오래된 쪽 3분의 1로 고른다.
            let works = sorted(by: .recent).uniqueWorks().filter { $0.watchedDate != nil }
            return works.suffix(Swift.max(3, works.count / 3))
                .filter { CalendarDate.days(from: $0.watchedDate!, to: today) >= 30 }
                .randomWorks(count)
        case .thisTime:
            return filter { $0.watchedDate.map { CalendarDate.isThisTime($0, today: today) } ?? false }.randomWorks(count)
        }
    }

    /// 앱을 열 때 보여 줄 주제. 고른 주제에 맞는 작품이 없으면 무작위로 꺼낸다.
    /// 고른 주제가 없으면 작품이 충분한 주제 가운데 지난번과 다른 것을 뽑는다.
    public func heroTheme(chosen: HeroTheme?, last: HeroTheme?, today: String = CalendarDate.today()) -> HeroTheme {
        if let chosen { return heroWorks(chosen, count: 1, today: today).isEmpty ? .random : chosen }
        // 양옆까지 세 작품은 있어야 넘겨 볼 만하다.
        let ready = HeroTheme.allCases.filter { heroWorks($0, count: 3, today: today).count == 3 }
        return ready.filter { $0 != last }.randomElement() ?? ready.first ?? .newest
    }
}
