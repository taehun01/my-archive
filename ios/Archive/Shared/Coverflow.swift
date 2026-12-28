import ArchiveCore
import SwiftUI

/// 옆으로 넘기는 큰 포스터. 가운데 작품만 정면을 보고 양옆은 비스듬히 선다. 홈과 상세 화면이 함께 쓴다.
struct Coverflow<Card: View>: View {
    let records: [ArchiveRecord]
    /// 가운데 작품의 id.
    @Binding var current: String?
    let cardWidth: CGFloat
    /// 넘긴 자리를 알려 줄 곳.
    let flip: Flip
    /// 바뀔 때마다 포스터를 아래에서 새로 펼친다.
    var deal = 0
    @ViewBuilder let card: (ArchiveRecord) -> Card
    /// 설정에서 고른 '반듯이'.
    @AppStorage(SettingKey.isHeroFlat) private var isFlat = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.displayScale) private var displayScale
    @State private var isDealt = true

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
                            .offset(y: isDealt ? 0 : 40)
                            .opacity(isDealt ? 1 : 0)
                            .animation(isDealt ? .spring(duration: 0.55, bounce: 0.25).delay(Double(min(3, abs(index - center))) * 0.05) : nil, value: isDealt)
                            .zIndex(-Double(abs(index - center)))
                    }
                }
                .scrollTargetLayout()
                .padding(.horizontal, max(0, middle - cardWidth / 2))
            }
            .scrollTargetBehavior(CardSnap(width: cardWidth))
            .scrollPosition(id: $current, anchor: .center)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            .coordinateSpace(.named("flow"))
            // 넘기던 관성이 새로 펼친 작품을 밀어내지 않게 처음부터 다시 만든다.
            .id(deal)
            .onScrollGeometryChange(for: Double.self) { [cardWidth] geometry in
                geometry.contentOffset.x / cardWidth
            } action: { _, offset in
                flip.offset = offset
            }
        }
        .frame(height: cardWidth * 1.5)
        .sensoryFeedback(.selection, trigger: current)
        .task(id: current) {
            // 빠르게 넘겨도 빈 자리가 보이지 않게 가까운 포스터부터 미리 받는다.
            for step in 1...6 {
                for index in [center + step, center - step] where records.indices.contains(index) {
                    guard !Task.isCancelled else { return }
                    if let url = records[index].poster.value {
                        _ = await PosterStore.shared.image(url, pixelWidth: cardWidth * displayScale)
                    }
                }
            }
        }
        .onChange(of: deal) {
            guard !reduceMotion else { return }
            isDealt = false
            Task {
                try? await Task.sleep(for: .milliseconds(30))
                isDealt = true
            }
        }
    }
}

/// 가까운 포스터가 늘 가운데에 멈춘다. viewAligned는 움직이는 중에 목록이 바뀌면 어긋난 채 멈춘다.
private nonisolated struct CardSnap: ScrollTargetBehavior {
    let width: CGFloat

    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        // id로 옮길 때는 화면이 아니라 카드의 자리와 anchor가 들어온다.
        let anchor = target.anchor?.x ?? 0
        let offset = target.rect.minX + anchor * (target.rect.width - context.containerSize.width)
        target.rect = CGRect(origin: CGPoint(x: (offset / width).rounded() * width, y: 0), size: context.containerSize)
        target.anchor = nil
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
