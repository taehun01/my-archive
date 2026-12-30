import ArchiveCore
import SwiftUI

/// 검색으로 고른 작품의 정보를 고치는 칸. 여러 명이나 여러 장르는 쉼표로 나눈다.
struct WorkInfoFields: View {
    let draft: RecordDraft
    let type: MediaType

    var body: some View {
        // 긴 줄거리가 다른 칸을 멀리 밀어내지 않게 맨 끝에 둔다.
        ForEach(MetadataField.fields(for: type).filter { $0 != .overview } + [.overview], id: \.self) { field in
            switch field {
            case .genres: names("장르", \.genres)
            case .directors: names("감독", \.directors)
            case .cast: names("출연진", \.cast)
            case .authors: names("저자", \.authors)
            case .translators: names("번역", \.translators)
            case .developers: names("개발사", \.developers)
            case .publishers: names("배급사", \.publishers)
            case .runtime: count(type == .tv ? "회당 시간" : "상영시간", "분", \.runtime)
            case .episodes: count("회차", "화", \.episodes)
            case .pages: count("쪽수", "쪽", \.pages)
            case .publisher:
                EntryField(label: "출판사", value: draft.metadata.publisher ?? "") { draft.setMetadata(\.publisher, $0.trimmed) }
            case .overview:
                EntryField(label: type.overviewHeading, value: draft.metadata.overview ?? "", isLong: true) { draft.setMetadata(\.overview, $0.trimmed) }
            }
        }
    }

    private func names(_ label: String, _ field: WritableKeyPath<WorkMetadata, [String]?>) -> some View {
        EntryField(label: label, value: draft.metadata[keyPath: field]?.joined(separator: ", ") ?? "") {
            draft.setMetadata(field, $0.split(separator: ",").map { String($0).trimmed }.filter { !$0.isEmpty })
        }
    }

    private func count(_ label: String, _ unit: String, _ field: WritableKeyPath<WorkMetadata, Stored<Int>>) -> some View {
        EntryField(label: label, value: draft.metadata[keyPath: field].value.map(String.init) ?? "", unit: unit, isNumber: true) {
            draft.setMetadata(field, Stored(Int($0).flatMap { $0 > 0 ? $0 : nil }))
        }
    }
}
