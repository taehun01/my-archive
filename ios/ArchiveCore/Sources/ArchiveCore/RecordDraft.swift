import Foundation
import Observation

/// 작성 중인 기록 하나. 화면 없이 값, 작품 정보 불러오기, 검증을 맡는다.
@MainActor
@Observable
public final class RecordDraft: Identifiable {
    public enum DetailStatus: Sendable {
        case idle, loading, failed
    }

    public struct Problem: Error, Equatable {
        public let message: String
    }

    public let editing: ArchiveRecord?
    /// 이 기록을 시작한 보고 싶은 작품. 저장하면 담아 둔 목록에서 뺀다.
    public private(set) var wish: ArchiveRecord?
    /// 보던 작품을 다 봤다고 적으려고 열었는지. 더 고치지 않아도 저장할 수 있다.
    private var isFinishing = false
    public private(set) var categoryId: String
    public private(set) var title = ""
    public var rating = 0.0 { didSet { isDirty = true } }
    public private(set) var status: RecordStatus
    public var startDate: String? { didSet { isDirty = true } }
    /// 날짜를 하나만 적는 카테고리에서는 감상한 날.
    public var endDate: String? { didSet { isDirty = true } }
    public var notes = RecordNotes() { didSet { isDirty = true } }
    public private(set) var posterUrl: String?
    /// 고른 작품. 제목을 직접 입력했으면 없다.
    public private(set) var reference: WorkReference?
    /// 고른 작품에 있는 시즌. 작품 정보를 불러온 뒤 채운다.
    public private(set) var seasons: [WorkSeason] = []
    public private(set) var detailStatus = DetailStatus.idle
    /// 열고 나서 사용자가 값을 바꿨는지. 닫기 전에 물어볼지 정한다.
    public private(set) var isDirty = false
    /// 사용자가 고쳤거나 이미 저장한 작품 정보. 불러온 정보로 덮어쓰지 않는다.
    private var own = WorkMetadata()
    private var loaded = WorkMetadata()
    private var isPosterChosen = false
    /// 고른 공연에서 미리 적은 장소. 사용자가 고쳤는지 견준다.
    private var filledPlace: String?

    /// 고칠 때는 바꾼 것이 있어야 저장한다.
    public var canSave: Bool { editing == nil || isDirty || isFinishing }

    public var dateMode: DateMode { RecordFields.dateMode(categoryId) }

    /// 새 기록. title이 비어 있으면 작품부터 고른다.
    public init(categoryId: String, date: String? = CalendarDate.today()) {
        editing = nil
        self.categoryId = categoryId
        let isGame = RecordFields.dateMode(categoryId) == .ending
        status = isGame ? .watching : .done
        startDate = isGame ? date : nil
        endDate = isGame ? nil : date
        isDirty = false
    }

    public init(editing record: ArchiveRecord) {
        editing = record
        categoryId = record.categoryId
        let period = record.period
        status = period.status
        startDate = period.startDate
        endDate = period.endDate
        notes = record.notes ?? RecordNotes()
        rating = record.rating
        copyWork(record)
        isDirty = false
    }

    /// 같은 작품을 별점과 시즌 없이 새 기록으로 시작한다.
    public convenience init(again record: ArchiveRecord, date: String = CalendarDate.today()) {
        self.init(categoryId: record.categoryId, date: date)
        copyWork(record)
        isDirty = false
    }

    /// 보던 작품을 오늘 다 본 것으로 고친다.
    public convenience init(finishing record: ArchiveRecord) {
        self.init(editing: record)
        setStatus(.done)
        isFinishing = true
        isDirty = false
    }

    /// 담아 둔 작품을 새 기록으로 시작한다.
    public convenience init(wish: ArchiveRecord) {
        self.init(categoryId: wish.categoryId)
        copyWork(wish)
        self.wish = wish
        isDirty = false
    }

    /// 작품을 고르는 중에 담아 둔 작품을 골랐다.
    public func take(_ wish: ArchiveRecord) {
        if categoryId != wish.categoryId { setCategory(wish.categoryId) }
        loaded = WorkMetadata()
        seasons = []
        detailStatus = .idle
        if editing == nil {
            notes.season = nil
        }
        copyWork(wish)
        self.wish = wish
        isDirty = true
    }

    private func copyWork(_ record: ArchiveRecord) {
        title = record.title
        posterUrl = record.poster.value
        // 사용자가 일부러 뺀 포스터는 다시 채우지 않는다.
        isPosterChosen = record.poster == .null
        reference = record.movie
        own = record.movieMetadata ?? WorkMetadata()
    }

    /// 검색 결과에서 고른 작품으로 채운다.
    public func select(_ work: Work) {
        title = work.title
        wish = nil
        posterUrl = work.reference.posterUrl.value
        isPosterChosen = false
        own = WorkMetadata()
        loaded = work.metadata
        seasons = []
        detailStatus = .idle
        // 고치는 기록에 작품만 다시 연결할 때는 적어 둔 시즌을 지키고, 새 기록은 비운다.
        if editing == nil {
            notes.season = nil
            fillPlace(work.venue)
        }
        reference = work.reference
        isDirty = true
    }

    /// 비어 있거나 앞서 고른 공연의 공연장이 적힌 장소만 바꾼다.
    private func fillPlace(_ venue: String?) {
        guard notes.place == nil || notes.place == filledPlace else { return }
        filledPlace = venue
        notes.place = venue
    }

    /// 제목을 직접 입력한다. 고른 작품이 있었으면 연결을 끊는다.
    public func setTitle(_ title: String) {
        self.title = title
        wish = nil
        isDirty = true
        guard reference != nil else { return }
        if editing == nil { fillPlace(nil) }
        reference = nil
        own = WorkMetadata()
        loaded = WorkMetadata()
        seasons = []
        detailStatus = .idle
        if !isPosterChosen, !hasPhoto {
            posterUrl = nil
        }
    }

    public func setPoster(_ url: String?) {
        posterUrl = url
        isPosterChosen = true
        isDirty = true
    }

    /// 적어 둔 날짜를 새 카테고리에 맞는 자리로 옮긴다.
    public func setCategory(_ id: String) {
        let (old, new) = (dateMode, RecordFields.dateMode(id))
        categoryId = id
        isDirty = true
        guard old != new else { return }
        if status == .dropped {
            // 중단은 어느 카테고리에나 있으므로 지킨다.
            if new == .single { endDate = endDate ?? startDate }
        } else if new == .ending {
            startDate = startDate ?? endDate
            endDate = nil
            status = .watching
        } else if old == .ending || new == .single {
            endDate = endDate ?? startDate
            status = .done
        }
    }

    public func setStatus(_ status: RecordStatus) {
        if status == .watching {
            startDate = startDate ?? CalendarDate.today()
        } else if self.status == .watching {
            endDate = endDate ?? CalendarDate.today()
        }
        self.status = status
        isDirty = true
    }

    /// 시즌의 이름, 포스터, 회차를 채운다. 직접 고른 포스터는 그대로 둔다.
    public func pick(_ season: WorkSeason) {
        if let url = season.posterUrl, !isPosterChosen, !hasPhoto {
            posterUrl = url
        }
        if let episodes = season.episodes {
            own.episodes = .value(episodes)
        }
        notes.season = season.name
    }

    /// 화면에 보여 주고 고치는 작품 정보. 고치면 불러온 정보보다 우선한다.
    public var metadata: WorkMetadata { own.filled(from: loaded) }

    public func setMetadata<Value>(_ field: WritableKeyPath<WorkMetadata, Value>, _ value: Value) {
        own[keyPath: field] = value
        isDirty = true
    }

    /// 저장하지 않은 작품 정보와 시즌을 불러온다. 작품이 바뀌면 다시 부른다.
    public func loadDetails(from server: Server) async {
        guard let reference, reference.hasDetails else { return }
        let fields = MetadataField.fields(for: reference.mediaType)
        // 시즌 목록과 공연장은 작품 정보로 저장하지 않으므로, 드라마와 장소가 빈 새 공연 기록은 늘 불러온다.
        let needsVenue = reference.mediaType == .performance && editing == nil && notes.place == nil
        guard reference.mediaType == .tv || needsVenue || fields.contains(where: own.isMissing) else { return }
        detailStatus = .loading
        do {
            guard let work = try await server.details(of: reference), self.reference == reference else { return }
            loaded = work.metadata
            seasons = work.seasons
            if self.reference?.releaseYear == nil {
                self.reference?.releaseYear = work.reference.releaseYear
            }
            // 담아 둔 공연으로 시작한 기록은 여기서 처음 공연장을 안다.
            if editing == nil, let venue = work.venue, notes.place == nil {
                let wasDirty = isDirty
                fillPlace(venue)
                isDirty = wasDirty
            }
            if !isPosterChosen, posterUrl == nil {
                posterUrl = work.reference.posterUrl.value
            }
            detailStatus = .idle
        } catch {
            if self.reference == reference {
                detailStatus = .failed
            }
        }
    }

    /// 저장할 기록을 만든다. 저장할 수 없으면 Problem을 던진다.
    public func build(now: Date = .now) throws(Problem) -> ArchiveRecord {
        guard !title.isBlank else { throw Problem(message: "작품 제목을 입력해 주세요.") }
        let isSingle = dateMode == .single
        let start = isSingle ? nil : startDate
        let end = !isSingle && status == .watching ? nil : endDate
        if let start, let end, end < start {
            throw Problem(message: "끝난 날이 시작한 날보다 빨라요. 날짜를 확인해 주세요.")
        }
        return ArchiveRecord(
            id: editing?.id ?? UUID().uuidString.lowercased(),
            categoryId: categoryId,
            title: title.trimmed,
            rating: rating,
            watchedDate: end ?? start,
            createdAt: editing?.createdAt ?? now.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)),
            status: isSingle && status != .dropped ? nil : status,
            startDate: start,
            endDate: isSingle ? nil : end,
            notes: builtNotes,
            posterUrl: Stored(posterUrl),
            movie: builtReference,
            // 작품을 연결하지 않은 기록은 저장돼 있던 정보를 유지한다.
            movieMetadata: reference.map { metadata.limited(to: MetadataField.fields(for: $0.mediaType)) }
                ?? (editing?.movie == nil ? editing?.movieMetadata : nil)
        )
    }

    private var hasPhoto: Bool { posterUrl.map(PosterURL.isData) ?? false }

    private var builtReference: WorkReference? {
        var result = reference
        // 직접 고른 사진은 커서 두 번 저장하지 않는다.
        result?.posterUrl = Stored(hasPhoto ? nil : posterUrl)
        return result
    }

    /// 지금 카테고리에 있는 항목만, 빈 칸을 빼고 저장한다.
    private var builtNotes: RecordNotes? {
        let fields = RecordFields.noteFields(categoryId)
        func text(_ field: NoteField, _ value: String?) -> String? {
            guard fields.contains(field), let value, !value.isBlank else { return nil }
            return value.trimmed
        }
        let result = RecordNotes(
            season: text(.season, notes.season), watchedOn: text(.watchedOn, notes.watchedOn), place: text(.place, notes.place), seat: text(.seat, notes.seat),
            price: fields.contains(.price) ? notes.price : nil, quote: text(.quote, notes.quote),
            setlist: text(.setlist, notes.setlist), review: text(.review, notes.review))
        return result.isEmpty ? nil : result
    }
}
