import ArchiveCore
import SwiftUI

/// 진열장의 단 위에 적는 별점이나 본 해, 그 단의 기록 수.
struct WallHeading: View {
    let group: WallGroup
    /// 단이 하나뿐이면 맨 위의 작품 수와 겹쳐 적지 않는다.
    let showsCount: Bool

    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                switch group.heading {
                case .all: EmptyView()
                case .rating(0): Text(0.0.ratingText).font(.headline)
                case .rating(let rating): Stars(rating: rating, size: 17)
                case .year(let year): Text(year.map { "\($0)년" } ?? "날짜 없음").font(.title3.bold())
                }
                Spacer()
                if showsCount {
                    Text("\(group.records.count.formatted())개").font(.subheadline).foregroundStyle(Color.inkOnGlow)
                }
            }
            Divider()
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

extension WallGroup.Heading {
    var isYear: Bool {
        if case .year = self { true } else { false }
    }
}
