import ArchiveCore
import SwiftUI

/// 숫자로 보는 기간. 값이 없는 칸은 뺀다.
struct RecapFacts: View {
    let recap: Recap

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 10)], spacing: 10) {
            ForEach(facts, id: \.label) { fact in
                VStack(alignment: .leading, spacing: 4) {
                    Text(fact.value).font(.title2.bold()).lineLimit(1).minimumScaleFactor(0.6)
                    Text(fact.label).font(.footnote).foregroundStyle(Color.inkOnGlow)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .background(.white.opacity(0.08), in: .rect(cornerRadius: 16))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(fact.label) \(fact.value)")
            }
        }
    }

    private var facts: [(label: String, value: String)] {
        let perfect = recap.rated.count { $0.rating == 5 }
        let all: [(String, String?)] = [
            ("평균 별점", recap.average.map { "\($0.formatted(.number.precision(.fractionLength(1))))점" }),
            ("별 다섯 개", perfect > 0 ? "\(perfect.formatted())작품" : nil),
            // 다시 보거나 시즌을 나눠 적었을 때만 작품 수와 다르다.
            ("남긴 기록", recap.records.count > recap.works.count ? "\(recap.records.count.formatted())개" : nil),
            ("영화를 본 시간", recap.movieMinutes > 0 ? duration(recap.movieMinutes) : nil),
            ("다 읽은 쪽수", recap.pages > 0 ? "\(recap.pages.formatted())쪽" : nil),
        ]
        return all.compactMap { label, value in value.map { (label, $0) } }
    }

    private func duration(_ minutes: Int) -> String {
        let (hours, rest) = (minutes / 60, minutes % 60)
        return [hours > 0 ? "\(hours.formatted())시간" : nil, rest > 0 ? "\(rest)분" : nil].compactMap(\.self).joined(separator: " ")
    }
}

/// 달마다 만난 작품 수. 가장 많은 달을 밝게 한다. 정확한 수는 아래 포스터에 함께 적는다.
struct RecapMonthBars: View {
    let recap: Recap

    var body: some View {
        RecapBars(bars: recap.slots.map { slot in
            RecapBar(id: Double(slot.number), count: slot.records.count, label: "\(slot.number)", spoken: "\(slot.number)월",
                     isStrong: slot.number == recap.busiest?.number)
        }, tint: .white)
    }
}

/// 별점마다 기록 수.
struct RecapRatings: View {
    let recap: Recap

    var body: some View {
        let ratings = recap.ratings
        let most = ratings.map(\.count).max() ?? 0
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "별점", detail: favorites(ratings.filter { $0.count == most }.map(\.rating)))
            RecapBars(bars: ratings.map { rating, count in
                // 자리가 좁아 정수 별점만 적는다.
                RecapBar(id: rating, count: count, label: rating == rating.rounded() ? rating.formatted() : "", spoken: rating.ratingText, isStrong: count == most)
            }, tint: .brass)
        }
    }

    /// 가장 많이 준 별점. 셋 이상이 같으면 말하지 않는다.
    private func favorites(_ ratings: [Double]) -> String? {
        guard ratings.count <= 2 else { return nil }
        return ratings.map(\.ratingText).joined(separator: "과 ") + "을 가장 많이 줬어요"
    }
}

private struct RecapBar: Identifiable {
    let id: Double
    let count: Int
    let label: String
    let spoken: String
    let isStrong: Bool
}

/// 세로 막대. 화면에 들어오면 바닥에서 자라난다.
private struct RecapBars: View {
    let bars: [RecapBar]
    let tint: Color
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var isGrown = false

    private static let height: CGFloat = 84

    var body: some View {
        let most = max(1, bars.map(\.count).max() ?? 1)
        HStack(alignment: .bottom, spacing: 6) {
            ForEach(bars) { bar in
                VStack(spacing: 5) {
                    Text(bar.count > 0 ? bar.count.formatted() : " ")
                        .foregroundStyle(bar.isStrong ? .primary : .secondary)
                    UnevenRoundedRectangle(topLeadingRadius: 4, topTrailingRadius: 4)
                        .fill(bar.count == 0 ? .white.opacity(0.14) : tint.opacity(bar.isStrong ? 1 : 0.45))
                        .frame(maxWidth: 24)
                        .frame(height: bar.count == 0 ? 2 : max(4, Self.height * CGFloat(bar.count) / CGFloat(most)))
                        .scaleEffect(y: isGrown || reduceMotion ? 1 : 0.02, anchor: .bottom)
                    Text(bar.label.isEmpty ? " " : bar.label).foregroundStyle(.secondary)
                }
                .font(.system(size: 11, weight: .medium))
                .monospacedDigit()
                .lineLimit(1)
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(bar.spoken)
                .accessibilityValue("\(bar.count)개")
            }
        }
        .onScrollVisibilityChange(threshold: 0.4) { isVisible in
            if isVisible { withAnimation(.spring(duration: 0.6, bounce: 0.15)) { isGrown = true } }
        }
    }
}

/// 카테고리마다 만난 작품 수.
struct RecapCategories: View {
    let recap: Recap
    @Environment(Archive.self) private var archive

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "무엇을 만났나")
            VStack(spacing: 14) {
                ForEach(recap.categories) { entry in
                    let category = archive.category(entry.item)
                    RecapRow(title: category.label, symbol: category.symbol, count: entry.count, most: recap.categories[0].count, tint: category.tint)
                }
            }
        }
    }
}

/// 자주 만난 장르와 사람. 셀 것이 없으면 아무것도 보여 주지 않는다.
struct RecapTaste: View {
    let recap: Recap

    var body: some View {
        if !recap.genres.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                RecapHeading(title: "자주 만난 장르")
                VStack(spacing: 14) {
                    ForEach(recap.genres.prefix(5)) { RecapRow(title: $0.item, count: $0.count, most: recap.genres[0].count, tint: .white.opacity(0.75)) }
                }
            }
        }
        if !recap.people.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                RecapHeading(title: "거듭 만난 이름", detail: "두 작품 이상에서 만났어요")
                VStack(spacing: 0) {
                    ForEach(Array(recap.people.prefix(5).enumerated()), id: \.element.id) { index, entry in
                        if index > 0 { Divider() }
                        HStack(alignment: .firstTextBaseline) {
                            Text(entry.item.name).fontWeight(.semibold)
                            Text(entry.item.role.rawValue).font(.footnote).foregroundStyle(.secondary)
                            Spacer()
                            Text("\(entry.count)작품").foregroundStyle(.secondary).monospacedDigit()
                        }
                        .font(.subheadline)
                        .padding(.vertical, 11)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }
}

/// 이름, 막대, 수를 한 줄로.
private struct RecapRow: View {
    let title: String
    var symbol: String?
    let count: Int
    let most: Int
    let tint: Color
    /// 아이콘의 폭. 글자를 키워도 이름과 겹치지 않게 함께 커진다.
    @ScaledMetric(relativeTo: .subheadline) var symbolWidth: CGFloat = 22

    var body: some View {
        VStack(spacing: 7) {
            HStack(spacing: 8) {
                if let symbol { Image(systemName: symbol).foregroundStyle(tint).frame(width: symbolWidth) }
                Text(title).fontWeight(.medium)
                Spacer()
                Text(count.formatted()).foregroundStyle(.secondary).monospacedDigit()
            }
            .font(.subheadline)
            GeometryReader { proxy in
                Capsule().fill(.white.opacity(0.08))
                Capsule().fill(tint).frame(width: max(6, proxy.size.width * CGFloat(count) / CGFloat(max(1, most))))
            }
            .frame(height: 6)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue("\(count)개")
    }
}

/// 적어 둔 명대사와 감상평.
struct RecapWords: View {
    let recap: Recap
    let onOpen: (Route) -> Void

    var body: some View {
        let words = Array(recap.words.prefix(3))
        VStack(alignment: .leading, spacing: 14) {
            RecapHeading(title: "남긴 말")
            ForEach(words) { record in
                Button { onOpen(.detail(id: record.id, context: words.map(\.id), origin: .recapWords)) } label: {
                    HStack(alignment: .top, spacing: 14) {
                        RecordPoster(record: record, width: 52).posterSpot(.recapWords, record.id).frame(width: 52)
                        VStack(alignment: .leading, spacing: 6) {
                            // 명대사는 따옴표로 묶어 감상평과 구별한다.
                            Text(record.notes?.quote.map { "“\($0)”" } ?? record.notes?.review ?? "")
                                .lineLimit(5)
                                .lineSpacing(3)
                            // 시즌마다 남긴 말을 구별한다.
                            Text([record.title, record.notes?.season].compactMap(\.self).joined(separator: " · "))
                                .font(.footnote).foregroundStyle(.secondary).lineLimit(2)
                        }
                        .font(.subheadline)
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(14)
                    .background(.white.opacity(0.06), in: .rect(cornerRadius: 16))
                }
                .buttonStyle(PosterButtonStyle())
                .accessibilityElement(children: .combine)
                .id(PosterSpot(place: .recapWords, id: record.id))
            }
        }
    }
}
