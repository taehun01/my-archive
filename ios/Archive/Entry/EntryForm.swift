import ArchiveCore
import SwiftUI

/// 고른 작품의 별점, 날짜, 카테고리와 더 적을 내용을 적는 단계.
struct EntryForm: View {
    @Bindable var draft: RecordDraft
    let onChangeWork: () -> Void
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var isNotesOpen: Bool
    @State private var isInfoOpen = false

    init(draft: RecordDraft, onChangeWork: @escaping () -> Void) {
        self.draft = draft
        self.onChangeWork = onChangeWork
        // 고칠 때 이미 적은 내용이 있으면 펼쳐 둔다.
        _isNotesOpen = State(initialValue: draft.editing?.notes != nil)
    }

    var body: some View {
        Form {
            Section { work }
            Section {
                HStack {
                    StarInput(rating: $draft.rating)
                    Spacer()
                    Text("\(draft.rating.formatted())점").font(.headline).monospacedDigit()
                }
            }
            Section { dates }
            Section {
                Picker("꽂을 칸", selection: Binding { draft.categoryId } set: { draft.setCategory($0) }) {
                    ForEach(archive.categories) { Label($0.label, systemImage: $0.symbol).tag($0.id) }
                }
            }
            Section {
                DisclosureGroup("더 적기", isExpanded: $isNotesOpen) { notes }
            }
            if let reference = draft.reference {
                Section {
                    DisclosureGroup("작품 정보 고치기", isExpanded: $isInfoOpen) {
                        WorkInfoFields(draft: draft, type: reference.mediaType)
                    }
                } footer: {
                    if draft.detailStatus == .failed {
                        Text("작품 정보를 가져오지 못했어요. 저장하면 나중에 상세 화면에서 다시 불러와요.")
                    }
                }
            }
        }
        .navigationTitle(draft.editing == nil ? "서재에 꽂기" : "기록 고치기")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: draft.reference.map { "\($0.mediaType) \($0.tmdbId ?? 0) \($0.externalId ?? "")" }) {
            await draft.loadDetails(from: server)
        }
    }

    private var work: some View {
        HStack(alignment: .top, spacing: 16) {
            Poster(url: draft.posterUrl, title: draft.title, category: archive.category(draft.categoryId), width: 96)
                .frame(width: 96)
            VStack(alignment: .leading, spacing: 6) {
                Text(draft.title).font(.headline)
                if let year = draft.reference?.releaseYear {
                    Text(year).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer(minLength: 8)
                Button("작품이나 제목 바꾸기", action: onChangeWork)
                PhotoButton { draft.setPoster($0) }
                if draft.posterUrl != nil {
                    Button("표지 빼기", role: .destructive) { draft.setPoster(nil) }
                }
            }
            .font(.subheadline)
            .buttonStyle(.borderless)
        }
        .padding(.vertical, 6)
    }

    @ViewBuilder
    private var dates: some View {
        switch draft.dateMode {
        case .single:
            DateRow(label: "만난 날", date: $draft.endDate)
        case .ending:
            DateRow(label: "시작한 날", date: $draft.startDate)
            Toggle("엔딩 봤어요", isOn: Binding { draft.status == .done } set: { draft.setStatus($0 ? .done : .watching) })
                .tint(.green)
            if draft.status == .done {
                DateRow(label: "엔딩 본 날", date: $draft.endDate)
            }
        case .period:
            Picker("상태", selection: Binding { draft.status } set: { draft.setStatus($0) }) {
                ForEach(RecordStatus.allCases, id: \.self) { Text(RecordFields.statusLabel($0, draft.categoryId)).tag($0) }
            }
            .pickerStyle(.segmented)
            DateRow(label: "시작한 날", date: $draft.startDate)
            if draft.status != .watching {
                DateRow(label: draft.status == .done ? "끝낸 날" : "그만둔 날", date: $draft.endDate)
            }
        }
    }

    @ViewBuilder
    private var notes: some View {
        ForEach(RecordFields.noteFields(draft.categoryId), id: \.self) { field in
            let label = RecordFields.noteLabel(field, draft.categoryId)
            switch field {
            case .season:
                if !draft.seasons.isEmpty {
                    Menu("시즌 고르기") {
                        ForEach(draft.seasons, id: \.self) { season in
                            Button(season.name) { draft.pick(season) }
                        }
                    }
                }
                TextField("시즌 (예: 시즌 4 파트 1)", text: $draft.notes.season.orEmpty)
            case .place: TextField(label, text: $draft.notes.place.orEmpty)
            case .seat: TextField(label, text: $draft.notes.seat.orEmpty)
            case .price: TextField("\(label)(원)", value: $draft.notes.price, format: .number).keyboardType(.numberPad)
            case .quote: TextField(label, text: $draft.notes.quote.orEmpty, axis: .vertical).lineLimit(2...)
            case .review: TextField(label, text: $draft.notes.review.orEmpty, axis: .vertical).lineLimit(4...)
            }
        }
    }
}

extension Binding where Value == String? {
    /// 빈 칸은 nil로 저장한다.
    var orEmpty: Binding<String> {
        Binding<String> { wrappedValue ?? "" } set: { wrappedValue = $0.isEmpty ? nil : $0 }
    }
}
