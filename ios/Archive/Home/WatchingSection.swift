import ArchiveCore
import SwiftUI

/// 홈과 진열장의 보는 중인 작품: 시작한 지 며칠째인지 보고, 다 봤으면 바로 별점을 남긴다. 없으면 보여 주지 않는다.
struct WatchingSection: View {
    /// 이 카테고리의 작품만 놓는다. nil이면 모두.
    var categoryId: String?
    var place = PosterSpot.Place.watching
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots
    @Environment(\.today) private var today

    var body: some View {
        let records = archive.records.inCategory(categoryId).inProgress(today: today)
        if !records.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text(RecordFields.watchingTitle(categoryId)).font(.title3.bold()).accessibilityAddTraits(.isHeader).padding(.horizontal, 20)
                ScrollViewReader { scroll in
                    ScrollView(.horizontal) {
                        LazyHStack(spacing: 12) {
                            ForEach(records) { record in
                                WatchingCard(record: record, place: place, showsCategory: categoryId == nil, onFinish: { onDraft(RecordDraft(finishing: record)) }) {
                                    onOpen(.detail(id: record.id, context: records.map(\.id), origin: place))
                                }
                                .posterMenu([record], radius: 18, onDraft: onDraft)
                            }
                        }
                        .scrollTargetLayout()
                    }
                    .scrollTargetBehavior(.viewAligned)
                    .contentMargins(.horizontal, 20, for: .scrollContent)
                    .scrollIndicators(.hidden)
                    .scrollClipDisabled()
                    .onChange(of: spots.returning) { _, spot in
                        if let spot, spot.place == place { scroll.scrollTo(spot.id) }
                    }
                }
            }
        }
    }
}

private struct WatchingCard: View {
    let record: ArchiveRecord
    let place: PosterSpot.Place
    let showsCategory: Bool
    let onFinish: () -> Void
    let onOpen: () -> Void
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today
    @ScaledMetric(relativeTo: .headline) private var width: CGFloat = 296

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Button(action: onOpen) {
                RecordPoster(record: record, width: 76).frame(width: 76).posterSpot(place, record.id)
            }
            .buttonStyle(PosterButtonStyle())
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Button(action: onOpen) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(record.title).font(.headline).lineLimit(1)
                        if let detail { Text(detail).font(.footnote).foregroundStyle(Color.inkOnGlow).lineLimit(1) }
                        if let elapsed { Text(elapsed).font(.footnote).foregroundStyle(Color.inkOnGlow).lineLimit(1) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                Spacer(minLength: 6)
                Button(RecordFields.finishLabel(record.categoryId), systemImage: "checkmark", action: onFinish)
                    .font(.footnote.weight(.semibold))
                    .labelIconToTitleSpacing(5)
                    .buttonStyle(.bordered)
                    // 밝은 빛 위에서도 글자가 읽히게 바탕을 옅게 한다.
                    .tint(.white.opacity(0.6))
                    .foregroundStyle(.white)
                    .buttonBorderShape(.capsule)
                    .accessibilityLabel("\(record.title), \(RecordFields.finishLabel(record.categoryId))")
            }
        }
        .padding(12)
        .frame(width: min(width, 340))
        .background(.white.opacity(0.07), in: .rect(cornerRadius: 18))
        .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(.white.opacity(0.1)) }
    }

    private var detail: String? {
        let parts = [showsCategory ? archive.category(record.categoryId).label : nil, record.notes?.season].compactMap(\.self)
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// 시작한 날을 첫날로 센다. 앞으로 볼 날짜를 적었으면 그 날짜를 보여 준다.
    private var elapsed: String? {
        guard let start = record.startDate else { return nil }
        let days = CalendarDate.days(from: start, to: today)
        return days < 0 ? "\(CalendarDate.format(start, today: today))부터" : "\((days + 1).formatted())일째"
    }
}
