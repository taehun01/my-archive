import ArchiveCore
import SwiftUI

/// 홈의 큰 포스터: 새로 꽂은 작품이나 무작위로 꺼낸 작품을 넘겨 본다.
struct HeroSection: View {
    let namespace: Namespace.ID
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @State private var current: String?
    /// 무작위로 꺼낸 작품. 비어 있으면 새로 꽂은 작품을 보여 준다.
    @State private var shuffled: [String] = []
    @State private var deal = 0
    @State private var flip = Flip()

    private static let count = 12

    var body: some View {
        let newest = archive.records.newestWorks(Self.count)
        let picked = shuffled.compactMap { archive.find($0) }
        let records = picked.isEmpty ? newest.placedAroundFirst() : picked
        let shown = records.first { $0.id == current } ?? records.first
        VStack(spacing: 16) {
            HStack {
                if picked.isEmpty {
                    Text("새로 꽂은 작품")
                } else {
                    Button("새로 꽂은 작품", systemImage: "chevron.left") {
                        show([], newest.first?.id)
                        deal += 1
                    }
                }
                Spacer()
                if archive.records.count > 3 {
                    Button("아무거나 꺼내기", systemImage: "shuffle") { shuffle() }
                }
            }
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 20)

            Coverflow(records: records, current: $current, cardWidth: 226, flip: flip, deal: deal) { record in
                Button { onOpen(.detail(id: record.id, context: records.map(\.id), origin: .hero)) } label: {
                    RecordPoster(record: record, width: 226, radius: 9)
                }
                .buttonStyle(.plain)
                .posterMenu(archive.sameWork(as: record), radius: 9, onDraft: onDraft)
                .matchedTransitionSource(id: Route.Origin.hero.source(record.id), in: namespace) { $0.clipShape(.rect(cornerRadius: 9)) }
                .accessibilityLabel(record.title)
            }

            if let shown {
                VStack(spacing: 6) {
                    Text(shown.title).font(.title3.bold()).lineLimit(1)
                    HStack(spacing: 10) {
                        Stars(rating: archive.sameWork(as: shown).averageRating)
                        if let date = shown.watchedDate {
                            Text(CalendarDate.formatAgo(date)).font(.subheadline).foregroundStyle(Color.inkOnGlow)
                        }
                    }
                }
                .padding(.horizontal, 32)
                .padding(.top, 8)
            }
        }
        .background(alignment: .top) { PosterGlow(records: records, current: shown?.id, flip: flip) }
        .onChange(of: newest.first?.id, initial: true) { old, new in
            // 새로 꽂은 작품을 바로 보여 준다. 다른 화면에서 돌아올 때도 불리므로 보던 작품은 그대로 둔다.
            if old != new { withAnimation { show([], new) } } else if current == nil { current = new }
        }
        .onChange(of: records.map(\.id)) { _, ids in
            // 보던 작품이 지워졌으면 가운데 작품으로 옮겨, 포스터와 아래 제목이 어긋나지 않게 한다.
            if let gone = current, !ids.contains(gone) {
                current = picked.isEmpty ? newest.first?.id : ids[ids.count / 2]
                // 목록이 짧아지면 스크롤이 끝으로 밀려 옮긴 자리를 놓치므로 새로 펼친다.
                deal += 1
            }
        }
    }

    private func shuffle() {
        let picked = archive.records.randomWorks(Self.count).map(\.id)
        // 양옆에도 작품이 보이도록 가운데에서 시작한다.
        show(picked, picked[picked.count / 2])
        deal += 1
    }

    private func show(_ ids: [String], _ id: String?) {
        shuffled = ids
        current = id
    }
}
