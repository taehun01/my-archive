/// 보고 싶은 작품은 별점과 날짜가 없는 기록의 모습으로 담는다. 기록을 시작할 때 작품 정보를 그대로 옮긴다.
import Foundation

extension ArchiveRecord {
    /// 검색에서 고른 작품을 담는다.
    public init(wishing work: Work, in categoryId: String, now: Date = .now) {
        self.init(wishing: work.title, in: categoryId, now: now)
        posterUrl = work.reference.posterUrl
        movie = work.reference
        movieMetadata = work.metadata.limited(to: MetadataField.fields(for: work.reference.mediaType))
    }

    /// 제목만 적어 담는다.
    public init(wishing title: String, in categoryId: String, now: Date = .now) {
        self.init(id: UUID().uuidString.lowercased(), categoryId: categoryId, title: title.trimmed,
                  createdAt: now.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
    }
}
