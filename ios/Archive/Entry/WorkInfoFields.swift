import ArchiveCore
import SwiftUI

/// 검색으로 고른 작품의 정보를 고치는 칸. 여러 명이나 여러 장르는 쉼표로 나눈다.
struct WorkInfoFields: View {
    let draft: RecordDraft
    let type: MediaType

    var body: some View {
        ForEach(MetadataField.fields(for: type), id: \.self) { field in
            switch field {
            case .genres: names("장르", \.genres)
            case .directors: names("감독", \.directors)
            case .cast: names("주요 출연진", \.cast)
            case .authors: names("저자", \.authors)
            case .translators: names("번역", \.translators)
            case .developers: names("개발사", \.developers)
            case .publishers: names("배급사", \.publishers)
            case .runtime: count(type == .tv ? "회당 시간(분)" : "상영시간(분)", \.runtime)
            case .episodes: count("회차", \.episodes)
            case .pages: count("쪽수", \.pages)
            case .publisher:
                InfoField(label: "출판사", value: draft.metadata.publisher ?? "") { draft.setMetadata(\.publisher, $0.trimmed) }
            case .overview:
                InfoField(label: type.overviewHeading, value: draft.metadata.overview ?? "", isLong: true) { draft.setMetadata(\.overview, $0.trimmed) }
            }
        }
    }

    private func names(_ label: String, _ field: WritableKeyPath<WorkMetadata, [String]?>) -> some View {
        InfoField(label: label, value: draft.metadata[keyPath: field]?.joined(separator: ", ") ?? "") {
            draft.setMetadata(field, $0.split(separator: ",").map { String($0).trimmed }.filter { !$0.isEmpty })
        }
    }

    private func count(_ label: String, _ field: WritableKeyPath<WorkMetadata, Stored<Int>>) -> some View {
        InfoField(label: label, value: draft.metadata[keyPath: field].value.map(String.init) ?? "", isNumber: true) {
            draft.setMetadata(field, Stored(Int($0).flatMap { $0 > 0 ? $0 : nil }))
        }
    }
}

/// 입력하는 동안 글자를 그대로 두고, 불러온 정보는 입력 중이 아닐 때만 채운다.
private struct InfoField: View {
    let label: String
    let value: String
    var isNumber = false
    var isLong = false
    let onEdit: (String) -> Void
    @State private var text = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.secondary)
            TextField(label, text: $text, prompt: Text("비어 있음"), axis: isLong ? .vertical : .horizontal)
                .keyboardType(isNumber ? .numberPad : .default)
                .focused($isFocused)
        }
        .onChange(of: value, initial: true) {
            if !isFocused { text = value }
        }
        .onChange(of: text) {
            if isFocused, text != value { onEdit(text) }
        }
    }
}
