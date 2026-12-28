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
                            Text(record.notes?.season ?? period(record)).multilineTextAlignment(.leading)
                            Spacer()
                            Stars(rating: record.rating)
                        }
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 32)
                    }
                }
            }
        } else if let record = records.first, let notes = record.notes {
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
                Text(period(record)).font(.subheadline).foregroundStyle(.secondary)
            }
            if let notes = record.notes {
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

    private func period(_ record: ArchiveRecord) -> String {
        [record.periodText, record.statusNote].compactMap(\.self).joined(separator: " · ")
    }

    private func isOpen(_ id: String) -> Binding<Bool> {
        Binding { openIds.contains(id) } set: { isOpen in
            if isOpen { openIds.insert(id) } else { openIds.remove(id) }
        }
    }
}

/// 장소, 금액, 명대사, 감상평.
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
            if let review = notes.review {
                Text(review).lineSpacing(5)
            }
        }
        .textSelection(.enabled)
    }

    private var facts: [(label: String, value: String)] {
        [(NoteField.place, notes.place), (.seat, notes.seat), (.price, notes.price.map { "\($0.formatted())원" })].compactMap { field, value in
            value.map { (RecordFields.noteLabel(field, categoryId), $0) }
        }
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
