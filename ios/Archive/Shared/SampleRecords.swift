#if DEBUG
import ArchiveCore

/// 시뮬레이터에서 화면을 확인할 때 쓰는 예시 기록. 저장하거나 올리지 않는다.
enum SampleRecords {
    static func makeArchive() throws -> Archive {
        let archive = try Archive(path: ":memory:")
        for (index, sample) in samples.enumerated() {
            try archive.save(ArchiveRecord(
                id: "sample-\(index)", categoryId: sample.category, title: sample.title, rating: sample.rating,
                watchedDate: "2026-12-\(10 + index)", createdAt: "2026-12-\(10 + index)T12:00:00.000Z",
                notes: sample.season.map { RecordNotes(season: $0, review: "다시 봐도 좋았다. 다음 시즌도 기다린다.") },
                posterUrl: Stored(sample.poster.map { "https://image.tmdb.org/t/p/w154/\($0).jpg" })))
        }
        return archive
    }

    private struct Sample {
        let title: String
        let category: String
        let rating: Double
        var poster: String?
        var season: String?
    }

    private static let samples = [
        Sample(title: "인터스텔라", category: "movie", rating: 5, poster: "gDN2NWtHbs8ZWEBQM8Dh5OVXdb4"),
        Sample(title: "기생충", category: "movie", rating: 5, poster: "jjHccoFjbqlfr4VGLVLT7yek0Xn"),
        Sample(title: "라라랜드", category: "movie", rating: 4, poster: "ad9ndytwOckyShSc0A6tx1rZRkW"),
        Sample(title: "비밀의 숲", category: "drama", rating: 4.5, season: "시즌 1"),
        Sample(title: "비밀의 숲", category: "drama", rating: 3.5, season: "시즌 2"),
        Sample(title: "아주 긴 제목을 가진 어느 작가의 두 번째 산문집", category: "book", rating: 3),
        Sample(title: "Hades", category: "game", rating: 4.5),
    ]
}
#endif
