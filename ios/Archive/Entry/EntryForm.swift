import ArchiveCore
import SwiftUI

/// 고른 작품의 별점, 날짜, 내 기록과 작품 정보를 적는 단계. 접어 두는 칸 없이 모두 펼쳐 놓는다.
struct EntryForm: View {
    @Bindable var draft: RecordDraft
    let onChangeWork: () -> Void
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server

    var body: some View {
        Form {
            Section {
                WorkHeader(draft: draft, onChangeWork: onChangeWork)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
            }
            Section {
                VStack(spacing: 8) {
                    StarInput(rating: $draft.rating)
                    Text(draft.rating.ratingText)
                        .font(.headline)
                        .monospacedDigit()
                        .foregroundStyle(draft.rating > 0 ? .primary : .secondary)
                        .accessibilityHidden(true)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 6)
            }
            Section("날짜") { dates }
            Section("내 기록") { notes }
            Section {
                Picker(selection: Binding { draft.categoryId } set: { draft.setCategory($0) }) {
                    ForEach(archive.categories) { Label($0.label, systemImage: $0.symbol).tag($0.id) }
                } label: {
                    Text("꽂을 칸").font(.subheadline).foregroundStyle(.secondary)
                }
                if let reference = draft.reference {
                    WorkInfoFields(draft: draft, type: reference.mediaType)
                }
            } header: {
                HStack(spacing: 8) {
                    Text("작품 정보")
                    if draft.detailStatus == .loading { ProgressView().controlSize(.small) }
                }
            } footer: {
                if draft.detailStatus == .failed {
                    Text("작품 정보를 가져오지 못했어요. 저장하면 나중에 상세 화면에서 다시 불러와요.")
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(draft.editing == nil ? "서재에 꽂기" : "기록 고치기")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: draft.reference.map { "\($0.mediaType) \($0.tmdbId ?? 0) \($0.externalId ?? "")" }) {
            await draft.loadDetails(from: server)
        }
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

    private var notes: some View {
        ForEach(RecordFields.noteFields(draft.categoryId), id: \.self) { field in
            let label = RecordFields.noteLabel(field, draft.categoryId)
            switch field {
            case .season:
                EntryField(label: label, value: draft.notes.season ?? "", prompt: "예: 시즌 4 파트 1",
                           choices: draft.seasons.map { season in (season.name, { draft.pick(season) }) }) { draft.notes.season = $0.nonEmpty }
            case .place: EntryField(label: label, value: draft.notes.place ?? "") { draft.notes.place = $0.nonEmpty }
            case .seat: EntryField(label: label, value: draft.notes.seat ?? "") { draft.notes.seat = $0.nonEmpty }
            case .price:
                EntryField(label: label, value: draft.notes.price?.formatted() ?? "", unit: "원", isNumber: true) {
                    draft.notes.price = Int(String($0.filter { ("0"..."9").contains($0) }.prefix(12)))
                }
            case .quote:
                EntryField(label: label, value: draft.notes.quote ?? "", prompt: "기억에 남는 한마디", isLong: true) { draft.notes.quote = $0.nonEmpty }
            case .review:
                EntryField(label: label, value: draft.notes.review ?? "", prompt: "어떤 작품이었나요?", isLong: true) { draft.notes.review = $0.nonEmpty }
            }
        }
    }
}

private extension String {
    /// 빈 칸은 nil로 저장한다.
    var nonEmpty: String? { isEmpty ? nil : self }
}
