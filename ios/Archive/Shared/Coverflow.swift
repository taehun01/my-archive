import ArchiveCore
import SwiftUI

/// 옆으로 넘기는 큰 포스터. 가운데 작품만 정면을 보고 양옆은 비스듬히 선다. 홈과 상세 화면이 함께 쓴다.
struct Coverflow<Card: View>: View {
    let records: [ArchiveRecord]
    /// 가운데 작품의 id.
    @Binding var current: String?
    let cardWidth: CGFloat
    @ViewBuilder let card: (ArchiveRecord) -> Card
    /// 설정에서 고른 '반듯이'.
    @AppStorage("isHeroFlat") private var isFlat = false

    var body: some View {
        let center = records.firstIndex { $0.id == current } ?? 0
        let look = isFlat ? Look.flat : .tilted
        GeometryReader { proxy in
            let middle = proxy.size.width / 2
            ScrollView(.horizontal) {
                LazyHStack(spacing: 0) {
                    ForEach(Array(records.enumerated()), id: \.element.id) { index, record in
                        card(record)
                            .overlay {
                                Color(hex: 0x0D0D0E)
                                    .clipShape(.rect(cornerRadius: 9))
                                    .visualEffect { content, proxy in
                                        content.opacity(min(1, abs(distance(proxy, middle))) * look.dim)
                                    }
                                    .allowsHitTesting(false)
                            }
                            .shadow(color: .black.opacity(0.5), radius: 14, y: 14)
                            .frame(width: cardWidth)
                            .visualEffect { content, proxy in
                                let offset = distance(proxy, middle)
                                let near = min(1, max(-1, offset))
                                return content
                                    .rotation3DEffect(.degrees(near * look.tilt), axis: (0, 1, 0), perspective: 0.35)
                                    .scaleEffect(1 - abs(near) * look.shrink)
                                    .offset(x: offset * look.tuck * proxy.size.width)
                            }
                            .zIndex(-Double(abs(index - center)))
                    }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, max(0, middle - cardWidth / 2), for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .scrollPosition(id: $current, anchor: .center)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            .coordinateSpace(.named("flow"))
        }
        .frame(height: cardWidth * 1.5)
        .sensoryFeedback(.selection, trigger: current)
    }
}

/// 가운데에서 몇 장 떨어졌는지.
private nonisolated func distance(_ proxy: GeometryProxy, _ middle: CGFloat) -> CGFloat {
    (proxy.frame(in: .named("flow")).midX - middle) / max(1, proxy.size.width)
}

/// 양옆이 기울고, 겹치고, 작아지고, 어두워지는 정도.
private nonisolated struct Look: Sendable {
    let tilt: Double
    let tuck: Double
    let shrink: Double
    let dim: Double

    static let tilted = Look(tilt: -44, tuck: -0.22, shrink: 0.13, dim: 0.45)
    static let flat = Look(tilt: 0, tuck: 0.04, shrink: 0.16, dim: 0.5)
}
