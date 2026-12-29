import ArchiveCore
import SwiftUI

/// 홈의 리캡 카드: 돌아볼 달과 해를 나란히 건다. 날짜를 남긴 기록이 없으면 보여 주지 않는다.
struct RecapCards: View {
    let onOpen: (Route) -> Void
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today

    var body: some View {
        let periods = [RecapSpan.month, .year].compactMap { archive.records.featuredRecap($0, today: today) }
        if !periods.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("리캡").font(.title3.bold()).accessibilityAddTraits(.isHeader)
                HStack(spacing: 12) {
                    ForEach(periods) { period in
                        Button { onOpen(.recap(period)) } label: {
                            RecapCard(recap: Recap(period, from: archive.records, today: today))
                        }
                        .buttonStyle(PosterButtonStyle())
                    }
                }
            }
            .padding(.horizontal, 20)
        }
    }
}

private struct RecapCard: View {
    let recap: Recap
    @Environment(\.today) private var today

    var body: some View {
        let covers = recap.covers
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: -22) {
                ForEach(Array(covers.enumerated()), id: \.element.id) { index, record in
                    RecordPoster(record: record, width: 56, radius: 5)
                        .frame(width: 56)
                        .shadow(color: .black.opacity(0.45), radius: 5, x: 2, y: 3)
                        .zIndex(-Double(index))
                }
            }
            VStack(alignment: .leading, spacing: 2) {
                // 지난해의 달은 올해로 읽히지 않게 해도 적는다.
                Text(today.hasPrefix(String(recap.period.id.prefix(4))) ? recap.period.shortTitle : recap.period.title).font(.title3.bold())
                Text("작품 \(recap.works.count.formatted())개").font(.subheadline).foregroundStyle(Color.inkOnGlow)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background {
            if let first = covers.first { PosterLight(record: first) }
        }
        .clipShape(.rect(cornerRadius: 20))
        .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(.white.opacity(0.1)) }
        .contentShape(.rect(cornerRadius: 20))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(recap.period.title) 리캡, 작품 \(recap.works.count)개")
        .accessibilityAddTraits(.isButton)
    }
}
