import Foundation
import Testing
@testable import ArchiveCore

private func decode<Value: Decodable>(_ json: String, as type: Value.Type = Value.self) throws -> Value {
    try JSONDecoder().decode(type, from: Data(json.utf8))
}

private func object(_ data: Data) throws -> NSDictionary {
    try #require(JSONSerialization.jsonObject(with: data) as? NSDictionary)
}

func record(_ id: String, title: String = "작품", rating: Double = 0, date: String? = nil, category: String = "movie", movie: WorkReference? = nil) -> ArchiveRecord {
    ArchiveRecord(id: id, categoryId: category, title: title, rating: rating, watchedDate: date, createdAt: "2026-01-01T00:00:00.000Z", movie: movie)
}

@Suite struct RecordTests {
    @Test(arguments: [
        #"{"id":"a","categoryId":"movie","title":"기생충","rating":4.5,"watchedDate":"2026-12-10","createdAt":"2026-12-10T12:00:00.000Z","notes":{"place":"CGV","price":15000,"review":"좋았다\n\"다시\""},"posterUrl":null,"movie":{"tmdbId":496243,"releaseYear":"2019","posterUrl":"https://image.tmdb.org/t/p/w154/a.jpg"},"movieMetadata":{"genres":["드라마"],"runtime":null,"overview":"","directors":[],"cast":["송강호"]}}"#,
        #"{"id":"b","categoryId":"drama","title":"D","rating":0,"watchedDate":"2026-01-02","createdAt":"x","status":"watching","startDate":"2026-01-02","endDate":null,"movie":{"mediaType":"tv","tmdbId":1,"releaseYear":null},"movieMetadata":{"episodes":8}}"#,
        #"{"id":"c","categoryId":"custom-1","title":"직접","rating":5,"watchedDate":null,"createdAt":"x"}"#,
    ])
    func 웹의_기록을_그대로_되돌린다(json: String) throws {
        let record: ArchiveRecord = try decode(json)
        #expect(try object(JSONEncoder().encode(record)) == object(Data(json.utf8)))
    }

    @Test func 잘못된_값만_버리고_필수값이_잘못되면_거절한다() throws {
        let kept: ArchiveRecord = try decode(#"{"id":"a","categoryId":"movie","title":" 제목 ","rating":3,"createdAt":"x","posterUrl":"http://a.com/b.jpg","movie":{"tmdbId":"1"},"notes":{"price":-1},"startDate":"2026-01-01"}"#)
        #expect(kept.title == "제목")
        #expect(kept.posterUrl.isMissing)
        #expect(kept.movie == nil && kept.notes == nil && kept.startDate == nil)
        for bad in [#""rating":3.3"#, #""rating":6"#, #""rating":3,"watchedDate":"2026-02-29""#] {
            #expect(throws: (any Error).self) { try decode(#"{"id":"a","categoryId":"movie","title":"b","createdAt":"x","# + bad + "}", as: ArchiveRecord.self) }
        }
    }

    @Test func 최근순과_평점순() {
        let records = [record("old", rating: 5, date: "2025-01-01"), record("none", rating: 5), record("a", date: "2026-01-01"), record("b", date: "2026-01-01")]
        #expect(records.sorted(by: .recent).map(\.id) == ["b", "a", "old", "none"])
        #expect(records.sorted(by: .rating).map(\.id) == ["old", "none", "b", "a"])
    }

    @Test func 오래된순은_날짜_없는_기록을_뒤에_둔다() {
        let records = [record("none"), record("new", date: "2026-01-01"), record("old", date: "2025-01-01"), record("old2", date: "2025-01-01")]
        #expect(records.sorted(by: .oldest).map(\.id) == ["old", "old2", "new", "none"])
    }

    @Test func 제목순은_가나다와_숫자_크기를_따른다() {
        let records = [record("c", title: "토이 스토리 10"), record("a", title: "기생충"), record("b", title: "토이 스토리 2"), record("a2", title: "기생충", date: "2026-01-01")]
        #expect(records.sorted(by: .title).map(\.id) == ["a2", "a", "b", "c"])
    }

    @Test func 추가한_순과_출시순() {
        func saved(_ id: String, _ day: String, year: String?) -> ArchiveRecord {
            ArchiveRecord(id: id, categoryId: "movie", title: id, createdAt: "2026-01-\(day)T00:00:00.000Z",
                          movie: WorkReference(mediaType: .movie, tmdbId: 1, releaseYear: year))
        }
        let records = [saved("a", "02", year: "1999"), saved("b", "03", year: nil), saved("c", "01", year: "2024")]
        #expect(records.sorted(by: .added).map(\.id) == ["b", "a", "c"])
        #expect(records.sorted(by: .release).map(\.id) == ["c", "a", "b"])
    }

    @Test func 같은_작품을_묶는다() {
        let movie = WorkReference(mediaType: .movie, tmdbId: 1)
        let tv = WorkReference(mediaType: .tv, tmdbId: 1)
        let records = [record("a", movie: movie), record("b", movie: tv), record("c", movie: movie), record("d", title: "어쩔 수"), record("e", title: "어쩔수")]
        #expect(records.uniqueWorks().map(\.id) == ["a", "b", "d"])
        #expect([record("a", rating: 4), record("b", rating: 4.5), record("c")].averageRating == 4.5)
    }

    @Test func 날짜_표시() {
        #expect(CalendarDate.formatAgo("2026-12-27", today: "2026-12-28") == "어제")
        #expect(CalendarDate.formatAgo("2026-12-10", today: "2026-12-28") == "2주 전")
        #expect(CalendarDate.formatAgo("2025-09-28", today: "2026-12-28") == "1년 3개월 전")
        #expect(CalendarDate.formatFull("2026-12-28") == "2026년 12월 28일 월요일")
        #expect(CalendarDate.format("2025-04-01", today: "2026-12-28") == "2025년 4월 1일")
        #expect(CalendarDate.isValid("2024-02-29") && !CalendarDate.isValid("2026-02-29") && !CalendarDate.isValid("2026-1-1"))
    }

    @Test func 매기지_않은_별점과_시즌만_적은_기록() {
        #expect(0.0.ratingText == "별점 없음" && 3.0.ratingText == "3점" && 4.5.ratingText == "4.5점")
        #expect(!RecordNotes(season: "시즌 1").hasDetails && RecordNotes(season: "시즌 1", review: "좋았다").hasDetails)
    }

    @Test func 목록에_적는_만든_사람과_짧은_글() throws {
        func make(_ rest: String) throws -> ArchiveRecord {
            try decode(#"{"id":"a","categoryId":"movie","title":"b","rating":0,"createdAt":"x""# + rest + "}")
        }
        let metadata = #","movieMetadata":{"genres":[],"overview":"줄거리\n 둘째 줄","directors":["감독","둘째"],"cast":["배우"]}"#
        let plain = try make(metadata)
        #expect(plain.creator == "감독" && plain.excerpt == "줄거리 둘째 줄")
        #expect(try make(metadata + #","notes":{"quote":"명대사"}"#).excerpt == "명대사")
        #expect(try make(metadata + #","notes":{"quote":"명대사","review":"감상"}"#).excerpt == "감상")
        let empty = try make("")
        #expect(empty.creator == nil && empty.excerpt == nil)
    }

    @Test func 여러_기록에서_하나를_가리키는_이름() {
        func drama(_ notes: RecordNotes?) -> ArchiveRecord {
            ArchiveRecord(id: "a", categoryId: "drama", title: "작품", rating: 0, watchedDate: "2025-04-16", createdAt: "2025-04-16T00:00:00Z",
                          status: .watching, startDate: "2025-04-16", notes: notes)
        }
        #expect(drama(RecordNotes(season: "시즌 2")).entryName == "시즌 2")
        #expect(drama(nil).entryName == "2025년 4월 16일부터 · 보는 중")
        #expect(record("b", date: "2025-04-16").entryName == "2025년 4월 16일 수요일")
    }

    @Test func 예스24_상품_링크() throws {
        let json = #"{"mediaType":"book","externalId":"9788966260959","yes24Id":11681152,"releaseYear":"2013","posterUrl":null}"#
        let book = try JSONDecoder().decode(WorkReference.self, from: Data(json.utf8))
        #expect(book.yes24URL?.absoluteString == "https://www.yes24.com/product/goods/11681152")
        #expect(try JSONDecoder().decode(WorkReference.self, from: JSONEncoder().encode(book)) == book)
        // 예스24로 바꾸기 전에 저장한 책에는 상품번호가 없다.
        let old = try JSONDecoder().decode(WorkReference.self, from: Data(#"{"mediaType":"book","externalId":"9788966260959"}"#.utf8))
        #expect(old.yes24URL == nil && old.workKey == book.workKey)
        var saved = record("a")
        #expect(![saved].hasYes24Books)
        saved.movie = book
        #expect([saved].hasYes24Books)
    }

    @Test func 포스터_주소() {
        #expect(PosterURL.candidates(for: "https://image.tmdb.org/t/p/w154/a.jpg", pixelWidth: 700) ==
            ["https://image.tmdb.org/t/p/w780/a.jpg", "https://image.tmdb.org/t/p/w154/a.jpg"])
        #expect(PosterURL.otherSizes(of: "https://image.tmdb.org/t/p/w154/a.jpg").first == "https://image.tmdb.org/t/p/w780/a.jpg")
        #expect(PosterURL.candidates(for: "https://image.yes24.com/goods/1/L", pixelWidth: 700) ==
            ["https://image.yes24.com/goods/1/XL", "https://image.yes24.com/goods/1/L"])
        #expect(PosterURL.candidates(for: "https://image.yes24.com/goods/1/L", pixelWidth: 300) == ["https://image.yes24.com/goods/1/L"])
        #expect(PosterURL.otherSizes(of: "https://a.com/a.jpg").isEmpty)
        #expect(PosterURL.isValid("data:image/jpeg;base64,AAAA") && !PosterURL.isValid("http://a.com/a.jpg"))
    }
}

@MainActor
@Suite struct DraftTests {
    @Test func 새_기록() throws {
        let draft = RecordDraft(categoryId: "movie", date: "2026-12-28")
        #expect(!draft.isDirty)
        #expect(throws: RecordDraft.Problem.self) { try draft.build() }
        draft.setTitle(" 제목 ")
        draft.notes.season = "시즌 1"
        draft.notes.place = " "
        let built = try draft.build(now: Date(timeIntervalSince1970: 0.5))
        #expect(built.title == "제목" && built.watchedDate == "2026-12-28" && built.status == nil && built.notes == nil)
        #expect(built.createdAt == "1970-01-01T00:00:00.500Z")
    }

    @Test func 카테고리를_바꾸면_날짜를_옮긴다() throws {
        let draft = RecordDraft(categoryId: "movie", date: "2026-12-28")
        draft.setTitle("a")
        draft.setCategory("game")
        #expect(try draft.build().startDate == "2026-12-28" && draft.build().endDate == nil)
        draft.setCategory("drama")
        #expect(draft.status == .done && draft.endDate == "2026-12-28")
        draft.startDate = "2026-12-29"
        #expect(throws: RecordDraft.Problem.self) { try draft.build() }
    }

    @Test func 고치지_않고_저장하면_그대로다() throws {
        let json = #"{"id":"a","categoryId":"drama","title":"D","rating":3,"watchedDate":"2026-01-02","createdAt":"x","status":"done","startDate":null,"endDate":"2026-01-02","notes":{"season":"시즌 1"},"posterUrl":"https://a.com/1.jpg","movie":{"mediaType":"tv","tmdbId":1,"releaseYear":"2020","posterUrl":"https://a.com/1.jpg"},"movieMetadata":{"genres":[],"runtime":null,"episodes":8,"overview":"","directors":[],"cast":[]}}"#
        let original = try JSONDecoder().decode(ArchiveRecord.self, from: Data(json.utf8))
        let draft = RecordDraft(editing: original)
        #expect(!draft.isDirty)
        #expect(try draft.build() == original)
    }

    @Test func 사진은_작품_연결에_다시_저장하지_않는다() throws {
        let draft = RecordDraft(editing: record("a", movie: WorkReference(mediaType: .movie, tmdbId: 1)))
        draft.setPoster("data:image/jpeg;base64,AAAA")
        let built = try draft.build()
        #expect(built.posterUrl.value != nil && built.movie?.posterUrl == .null)
    }
}
