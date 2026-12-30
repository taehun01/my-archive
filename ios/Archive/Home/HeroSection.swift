import ArchiveCore
import SwiftUI

/// 홈의 큰 포스터: 앱을 열 때마다 설정에서 고른 주제의 작품을 새로 꺼내 놓고 넘겨 본다.
struct HeroSection: View {
    /// 홈 위에 다른 화면이 없는지.
    let isFront: Bool
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots
    @Environment(\.today) private var today
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(SettingKey.heroTheme) private var chosen = ""
    @AppStorage(SettingKey.lastHeroTheme) private var lastTheme = ""
    @AppStorage(SettingKey.lastHeroWork) private var lastWork = ""
    @State private var current: String?
    @State private var theme = HeroTheme.newest
    /// 주제에 맞춰 꺼낸 작품. 비어 있으면 새로 꽂은 작품을 보여 준다.
    @State private var drawn: [String] = []
    @State private var leftAt: Date?
    @State private var deal = 0
    @State private var flip = Flip()

    private static let count = 12
    /// 이만큼 떠나 있다가 돌아오면 앱을 새로 연 것으로 친다.
    private static let awayTime: TimeInterval = 10 * 60

    var body: some View {
        let newest = archive.records.newestWorks(Self.count)
        let picked = drawn.compactMap { archive.find($0) }
        let records = picked.isEmpty ? newest.placedAroundFirst() : picked
        let shown = records.first { $0.id == current } ?? records.first
        VStack(spacing: 16) {
            Text((picked.isEmpty ? .newest : theme).label)
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity, alignment: .leading)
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
            // 다른 화면에서 돌아올 때도 불리므로 보던 작품은 그대로 둔다.
            if current == nil {
                drawForOpening()
            } else if old != new, picked.isEmpty || old.flatMap({ archive.find($0) }) != nil {
                // 새로 꽂은 작품은 어느 주제를 보고 있었든 바로 보여 준다. 가장 새 작품이 지워진 때는 보던 주제에 머문다.
                withAnimation { show(.newest, [], new) }
            }
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .background: leftAt = .now
            case .active:
                // 상세가 열려 있으면 돌아갈 포스터가 사라지지 않게 그대로 둔다.
                if let leftAt, isFront, Date.now.timeIntervalSince(leftAt) >= Self.awayTime { drawForOpening() }
                leftAt = nil
            default: break
            }
        }
        .onChange(of: chosen) { drawForOpening() }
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

    /// 앱을 열 때 보여 줄 작품을 새로 펼친다. 지난번과 같은 작품이 가운데에 오지 않게 한다.
    private func drawForOpening() {
        let theme = archive.records.heroTheme(chosen: HeroTheme(rawValue: chosen), last: HeroTheme(rawValue: lastTheme), today: today)
        var works = archive.records.heroWorks(theme, count: Self.count, today: today)
        if works.count > 1, theme != .newest, works[0].id == lastWork { works.swapAt(0, 1) }
        show(theme, theme == .newest ? [] : works.placedAroundFirst().map(\.id), works.first?.id)
        deal += 1
        lastTheme = theme.rawValue
        lastWork = works.first?.id ?? ""
    }

    private func show(_ theme: HeroTheme, _ ids: [String], _ id: String?) {
        self.theme = theme
        drawn = ids
        current = id
    }
}

extension HeroTheme {
    var label: String {
        switch self {
        case .newest: "새로 꽂은 작품"
        case .favorites: "별점 높은 작품"
        case .longAgo: "오래전에 본 작품"
        case .thisTime: "이맘때 본 작품"
        case .random: "아무거나 꺼낸 작품"
        }
    }

    /// 설정에서 고른 주제 아래에 적는 설명.
    var explanation: String {
        switch self {
        case .newest: "앱을 열면 나중에 꽂은 작품부터 보여 줘요."
        case .favorites: "앱을 열 때마다 별점이 4점 이상인 작품을 섞어 보여 줘요."
        case .longAgo: "앱을 열 때마다 본 지 가장 오래된 작품들을 섞어 보여 줘요."
        case .thisTime: "앱을 열 때마다 지난 해들의 이맘때 본 작품을 보여 줘요."
        case .random: "앱을 열 때마다 모든 작품에서 아무거나 꺼내요."
        }
    }
}
