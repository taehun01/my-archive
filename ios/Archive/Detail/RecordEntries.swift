import ArchiveCore
import SwiftUI

/// 상세 화면의 내 기록. 기록이 하나면 적은 내용을 바로, 여러 개면 시즌이나 날짜별 목록으로 보여 주고 누르면 펼친다.
struct RecordEntries: View {
    let records: [ArchiveRecord]
    let onEdit: (ArchiveRecord) -> Void
    let onRemove: (ArchiveRecord) -> Void
    @State private var openIds: Set<String>

    init(records: [ArchiveRecord], opened: String, onEdit: @escaping (ArchiveRecord) -> Void, onRemove: @escaping (ArchiveRecord) -> Void) {
        self.records = records
        self.onEdit = onEdit
        self.onRemove = onRemove
        _openIds = State(initialValue: [opened])
    }

    var body: some View {
        if records.count > 1 {
            VStack(alignment: .leading, spacing: 12) {
                Text("기록 \(records.count)개").font(.headline)
                ForEach(records) { record in
                    Divider()
                    DisclosureGroup(isExpanded: isOpen(record.id)) {
                        entry(record).padding(.top, 8)
                    } label: {
                        HStack {
                            Text(record.entryName).multilineTextAlignment(.leading)
                            Spacer()
                            Stars(rating: record.rating)
                        }
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 32)
                    }
                }
            }
        } else if let record = records.first, let notes = record.notes, notes.hasDetails {
            VStack(alignment: .leading, spacing: 12) {
                Divider()
                Text("내 기록").font(.headline)
                NotesView(notes: notes, categoryId: record.categoryId)
            }
        }
    }

    private func entry(_ record: ArchiveRecord) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if record.notes?.season != nil {
                Text(record.periodSummary).font(.subheadline).foregroundStyle(.secondary)
            }
            if let notes = record.notes, notes.hasDetails {
                NotesView(notes: notes, categoryId: record.categoryId)
            }
            HStack {
                Button("수정", systemImage: "pencil") { onEdit(record) }
                Button("삭제", systemImage: "trash", role: .destructive) { onRemove(record) }
            }
            .font(.subheadline)
            .buttonStyle(.glass)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func isOpen(_ id: String) -> Binding<Bool> {
        Binding { openIds.contains(id) } set: { isOpen in
            if isOpen { openIds.insert(id) } else { openIds.remove(id) }
        }
    }
}

/// 본 곳, 장소, 금액, 명대사, 셋리스트, 감상평.
private struct NotesView: View {
    let notes: RecordNotes
    let categoryId: String

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(facts, id: \.label) { FactRow(label: $0.label, value: $0.value) }
            if let quote = notes.quote {
                Text(quote)
                    .foregroundStyle(.secondary)
                    .padding(.leading, 14)
                    .overlay(alignment: .leading) { Color.white.opacity(0.17).frame(width: 3) }
            }
            if !notes.songs.isEmpty {
                SetlistView(songs: notes.songs)
            }
            if let review = notes.review {
                Text(review).lineSpacing(5)
            }
        }
        .textSelection(.enabled)
    }

    private var facts: [(label: String, value: String)] {
        [(NoteField.watchedOn, notes.watchedOn), (.place, notes.place), (.seat, notes.seat), (.price, notes.price.map { "\($0.formatted())원" })].compactMap { field, value in
            value.map { (RecordFields.noteLabel(field, categoryId), $0) }
        }
    }
}

/// 셋리스트. 부른 차례대로 번호를 붙인다.
private struct SetlistView: View {
    let songs: [String]
    /// 번호의 폭. 글자를 키워도 곡 이름과 겹치지 않게 함께 커진다.
    @ScaledMetric(relativeTo: .subheadline) private var numberWidth: CGFloat = 24

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("셋리스트 \(songs.count)곡").foregroundStyle(.secondary)
            ForEach(Array(songs.enumerated()), id: \.offset) { index, song in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text("\(index + 1)").foregroundStyle(.secondary).monospacedDigit().frame(width: numberWidth, alignment: .trailing)
                    Text(song).frame(maxWidth: .infinity, alignment: .leading)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .font(.subheadline)
    }
}

struct FactRow: View {
    let label: String
    let value: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
            Text(label).foregroundStyle(.secondary).frame(width: 84, alignment: .leading)
            Text(value).frame(maxWidth: .infinity, alignment: .leading)
        }
        .font(.subheadline)
    }
}
