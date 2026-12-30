import ArchiveCore
import SwiftUI

/// 리캡에서 누르면 상세가 열리는 포스터. 상세에서 돌아올 때 그 자리로 이어진다.
private struct RecapPoster: View {
    let record: ArchiveRecord
    let place: PosterSpot.Place
    let width: CGFloat
    /// 상세에서 좌우로 넘길 순서.
    let context: [ArchiveRecord]
    /// 읽어 주는 말. 없으면 제목과 별점.
    var label: String?
    /// 비스듬히 선 표지를 덮는 어둠.
    var shade = 0.0
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void

    var body: some View {
        Button { onOpen(.detail(id: record.id, context: context.map(\.id), origin: place)) } label: {
            RecordPoster(record: record, width: width, radius: place.radius)
                .overlay { Color(hex: 0x0D0D0E).opacity(shade).clipShape(.rect(cornerRadius: place.radius)) }
                .background {
                    if place == .recapCover { PosterShadow() }
                }
                .posterSpot(place, record.id)
        }
        .buttonStyle(PosterButtonStyle())
        .posterMenu([record], radius: place.radius, onDraft: onDraft)
        .accessibilityLabel(label ?? "\(record.title), \(record.rating.ratingText)")
        // 상세에서 돌아올 때 이 자리로 스크롤한다.
        .id(PosterSpot(place: place, id: record.id))
    }
}

/// 섹션의 제목과 한 줄 설명.
struct RecapHeading: View {
    let title: String
    var detail: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
            if let detail {
                Text(detail).font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }
}

/// 표지: 가장 좋았던 작품을 가운데 크게, 그다음 둘을 양옆에 세운다. 양옆은 큰 포스터 설정대로 사선이나 반듯이 선다.
struct RecapCovers: View {
    let recap: Recap
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @AppStorage(SettingKey.isHeroFlat) private var isFlat = false

    private static let width: CGFloat = 168

    var body: some View {
        let covers = recap.covers
        let look = CoverLook.tilted
        let step: CGFloat = isFlat ? 104 : Self.width * (1 + look.tuck)
        // 상세에서도 여기 놓인 대로, 왼쪽에 선 둘째 작품부터 넘긴다.
        let context = Array(covers.prefix(2).reversed() + covers.dropFirst(2))
        VStack(spacing: 18) {
            ZStack {
                ForEach(Array(covers.enumerated()), id: \.element.id) { index, record in
                    let side: CGFloat = index == 0 ? 0 : index == 1 ? -1 : 1
                    let isTilted = !isFlat && index > 0
                    let width = isFlat && index > 0 ? 122 : Self.width
                    RecapPoster(record: record, place: .recapCover, width: width, context: context, shade: isTilted ? look.dim : 0, onOpen: onOpen, onDraft: onDraft)
                        .frame(width: width)
                        .rotation3DEffect(.degrees(isTilted ? side * look.tilt : 0), axis: (0, 1, 0), perspective: 0.35)
                        .scaleEffect(isTilted ? 1 - look.shrink : 1)
                        .offset(x: side * step, y: isFlat && index > 0 ? 14 : 0)
                        .zIndex(-Double(index))
                }
            }
            .frame(maxWidth: .infinity)
            if let first = covers.first {
                VStack(spacing: 6) {
                    Text(first.rating > 0 ? "가장 좋았던 작품" : "가장 최근 작품").font(.footnote.weight(.semibold)).foregroundStyle(Color.inkOnGlow)
                    Text(first.title).font(.title3.bold()).lineLimit(2)
                    if first.rating > 0 { Stars(rating: first.rating, size: 15) }
                }
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// 한 달의 달력. 작품을 본 날에는 그날의 포스터가 놓인다.
struct RecapCalendar: View {
    let recap: Recap
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(\.today) private var today

    private static let columns = Array(repeating: GridItem(.flexible(), spacing: 5), count: 7)

    var body: some View {
        let days = recap.slots.count { !$0.records.isEmpty }
        // 상세에서는 그달의 첫날부터 차례로 넘긴다.
        let context = recap.slots.flatMap(\.records)
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "\(recap.period.shortTitle)의 달력", detail: "\(days)일 동안 기록을 남겼어요")
            LazyVGrid(columns: Self.columns, spacing: 5) {
                ForEach(["일", "월", "화", "수", "목", "금", "토"], id: \.self) {
                    Text($0).font(.caption2).foregroundStyle(.secondary).accessibilityHidden(true)
                }
                ForEach(0..<recap.leadingBlanks, id: \.self) { index in
                    Color.clear.id("blank-\(index)").accessibilityHidden(true)
                }
                ForEach(recap.slots) { slot in
                    if let record = slot.records.first {
                        RecapPoster(record: record, place: .recapSlot, width: 48, context: context, label: label(slot), onOpen: onOpen, onDraft: onDraft)
                            .overlay(alignment: .topLeading) { badge("\(slot.number)") }
                            .overlay(alignment: .bottomTrailing) {
                                if slot.records.count > 1 { badge("+\(slot.records.count - 1)") }
                            }
                    } else {
                        emptyDay(slot.number)
                    }
                }
            }
        }
    }

    private func badge(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 10, weight: .bold))
            .monospacedDigit()
            .padding(.horizontal, 4)
            .padding(.vertical, 1.5)
            .background(.black.opacity(0.62), in: .rect(cornerRadius: 4))
            .padding(2)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    private func emptyDay(_ day: Int) -> some View {
        let isToday = recap.isOngoing && Int(today.suffix(2)) == day
        return RoundedRectangle(cornerRadius: 4)
            .fill(.white.opacity(0.045))
            .strokeBorder(.white.opacity(isToday ? 0.5 : 0))
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay(alignment: .topLeading) {
                Text("\(day)").font(.system(size: 10, weight: .medium)).monospacedDigit().foregroundStyle(.secondary).padding(5)
            }
            .accessibilityHidden(true)
    }

    private func label(_ slot: RecapSlot) -> String {
        let more = slot.records.count > 1 ? " 외 \(slot.records.count - 1)개" : ""
        return "\(recap.period.shortTitle) \(slot.number)일, \(slot.records[0].title)\(more)"
    }
}

/// 한 해의 열두 달. 달마다 가장 좋았던 작품을 세우고, 누르면 그달의 리캡을 연다.
struct RecapMonths: View {
    let recap: Recap
    let onOpen: (Route) -> Void

    private static let columns = Array(repeating: GridItem(.flexible(), spacing: 10, alignment: .top), count: 4)

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "달마다 한 작품", detail: recap.busiest.map { "\($0.number)월에 가장 많이 만났어요" })
            RecapMonthBars(recap: recap)
            LazyVGrid(columns: Self.columns, spacing: 14) {
                ForEach(Array(zip(recap.period.months, recap.slots)), id: \.0) { month, slot in
                    if let record = slot.records.first {
                        Button { onOpen(.recap(month)) } label: {
                            VStack(alignment: .leading, spacing: 5) {
                                RecordPoster(record: record, width: 84)
                                name(slot)
                            }
                        }
                        .buttonStyle(PosterButtonStyle())
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(slot.number)월, 작품 \(slot.records.count)개, \(record.title)")
                        .accessibilityHint("그달의 리캡을 열어요")
                        .accessibilityAddTraits(.isButton)
                    } else {
                        VStack(alignment: .leading, spacing: 5) {
                            RoundedRectangle(cornerRadius: 6).fill(.white.opacity(0.045)).aspectRatio(2 / 3, contentMode: .fit)
                            name(slot)
                        }
                        .accessibilityHidden(true)
                    }
                }
            }
        }
    }

    private func name(_ slot: RecapSlot) -> some View {
        HStack(spacing: 4) {
            Text("\(slot.number)월").font(.footnote.bold())
            if !slot.records.isEmpty {
                Text(slot.records.count.formatted()).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .monospacedDigit()
        // 글자를 키우면 줄이 나뉘지 않게 칸에 맞춰 줄인다.
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .foregroundStyle(slot.records.isEmpty ? .tertiary : .primary)
    }
}

/// 별점이 높은 작품을 차례로.
struct RecapBest: View {
    let recap: Recap
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void

    private static let width: CGFloat = 112

    var body: some View {
        let best = Array(recap.rated.prefix(10))
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "별점이 높은 작품")
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 12) {
                    ForEach(best) { record in
                        VStack(alignment: .leading, spacing: 5) {
                            RecapPoster(record: record, place: .recapBest, width: Self.width, context: best, onOpen: onOpen, onDraft: onDraft)
                                .padding(.bottom, 2)
                            Group {
                                // 제목의 줄 수가 달라도 별의 높이가 맞게 별을 먼저 놓는다.
                                Stars(rating: record.rating, size: 11)
                                Text(record.title).font(.footnote.bold()).lineLimit(2)
                            }
                            .accessibilityHidden(true)
                        }
                        .frame(width: Self.width)
                    }
                }
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            .padding(.horizontal, -20)
        }
    }
}

/// 이 기간에 꽂은 모든 작품.
struct RecapAll: View {
    let recap: Recap
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "\(recap.period.shortTitle)에 만난 작품", detail: "모두 \(recap.works.count.formatted())개")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 74), spacing: 9)], spacing: 9) {
                ForEach(recap.works) {
                    RecapPoster(record: $0, place: .recapAll, width: 84, context: recap.works, onOpen: onOpen, onDraft: onDraft)
                }
            }
        }
    }
}
