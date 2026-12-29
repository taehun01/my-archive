import ArchiveCore
import SwiftUI

/// 홈의 큰 포스터: 새로 꽂은 작품이나 무작위로 꺼낸 작품을 넘겨 본다.
struct HeroSection: View {
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots
    @Environment(\.today) private var today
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

            Coverflow(place: .hero, records: records, current: $current, cardWidth: 226, flip: flip, deal: deal) {
                onOpen(.detail(id: $0.id, context: records.map(\.id), origin: .hero))
            } card: { record, tap in
                Button(action: tap) {
                    RecordPoster(record: record, width: 226, radius: 9)
                }
                .buttonStyle(.plain)
                .posterMenu(archive.sameWork(as: record), radius: 9, onDraft: onDraft)
                .accessibilityLabel(record.title)
            }

            if let shown {
                VStack(spacing: 6) {
                    Text(shown.title).font(.title3.bold()).lineLimit(1)
                    HStack(spacing: 10) {
                        Stars(rating: archive.sameWork(as: shown).averageRating)
                        if let date = shown.watchedDate {
                            Text(CalendarDate.formatAgo(date, today: today)).font(.subheadline).foregroundStyle(Color.inkOnGlow)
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
        .onChange(of: spots.returning) { _, spot in
            if let spot, spot.place == .hero, records.contains(where: { $0.id == spot.id }) { current = spot.id }
        }
        .onChange(of: records.map(\.id)) { old, ids in
            guard let id = current else { return }
            if !ids.contains(id) {
                // 보던 작품이 지워졌으면 가운데 작품으로 옮겨, 포스터와 아래 제목이 어긋나지 않게 한다.
                current = picked.isEmpty ? newest.first?.id : ids[ids.count / 2]
                deal += 1
            } else if let place = old.firstIndex(of: id), place != ids.firstIndex(of: id) {
                // 다른 작품이 지워져 순서가 밀리면 스크롤이 옛 자리에 남으므로 새로 펼친다.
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
