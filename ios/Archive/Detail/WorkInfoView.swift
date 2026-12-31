import ArchiveCore
import SwiftUI

/// 상세 화면의 작품 정보. 저장하지 않은 항목은 서버에서 불러와 채우고 기록에 저장한다.
struct WorkInfoView: View {
    let record: ArchiveRecord
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var loaded: WorkMetadata?
    @State private var isFailed = false
    @State private var attempt = 0

    var body: some View {
        let type = record.movie?.mediaType ?? .movie
        let saved = record.movieMetadata ?? WorkMetadata()
        let metadata = loaded.map { saved.filled(from: $0) } ?? saved
        let facts = metadata.facts(for: type)
        VStack(alignment: .leading, spacing: 12) {
            if !facts.isEmpty || metadata.overview?.isEmpty == false {
                Divider()
            }
            ForEach(facts, id: \.label) { FactRow(label: $0.label, value: $0.value) }
            if let overview = metadata.overview, !overview.isEmpty {
                Text(type.overviewHeading).font(.headline).padding(.top, 12)
                Text(overview).font(.subheadline).lineSpacing(5).textSelection(.enabled)
            }
            if isFailed {
                HStack {
                    Text("작품 정보를 가져오지 못했어요.").foregroundStyle(.secondary)
                    Button("다시 시도") { attempt += 1 }
                }
                .font(.subheadline)
            } else if record.hasMissingDetails, loaded == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
            if let url = record.movie?.yes24URL {
                WorkCredit(source: .yes24, url: url)
            }
            if let url = record.movie?.kopisURL {
                WorkCredit(source: .kopis, url: url)
            }
        }
        .task(id: attempt) { await load() }
    }

    private func load() async {
        guard record.hasMissingDetails, let movie = record.movie else { return }
        isFailed = false
        do {
            // 빠르게 넘기는 작품은 불러오지 않는다.
            try await Task.sleep(for: .milliseconds(250))
            guard let work = try await server.details(of: movie) else { return }
            loaded = work.metadata
            // 저장하지 못해도 화면에는 보여 준다. 다음에 다시 불러온다.
            try? archive.fill(from: [work])
        } catch {
            isFailed = !Task.isCancelled
        }
    }
}
