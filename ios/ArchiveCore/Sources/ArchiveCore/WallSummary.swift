/// 진열장 맨 위에 적는, 한 카테고리나 전체의 통계.
public struct WallSummary: Equatable, Sendable {
    /// 시즌이나 다시 본 기록을 하나로 묶은 작품 수.
    public let works: Int
    /// 이번 달과 올해 본 작품 수.
    public let thisMonth: Int
    public let thisYear: Int
    /// 별점을 매긴 기록의 평균. 매긴 것이 없으면 nil.
    public let average: Double?
    /// 5점을 준 작품 수.
    public let best: Int
    /// 영화를 본 시간(분)과 다 읽은 책의 쪽수.
    public let movieMinutes: Int
    public let pages: Int

    public init(_ records: [ArchiveRecord], today: String = CalendarDate.today()) {
        func seen(in period: RecapPeriod) -> Int {
            records.filter { $0.watchedDate.map(period.contains) ?? false }.uniqueWorks().count
        }
        works = records.uniqueWorks().count
        thisMonth = seen(in: RecapPeriod(.month, containing: today))
        thisYear = seen(in: RecapPeriod(.year, containing: today))
        average = records.meanRating
        best = records.filter { $0.rating == 5 }.uniqueWorks().count
        movieMinutes = records.movieMinutes
        pages = records.pages
    }
}
