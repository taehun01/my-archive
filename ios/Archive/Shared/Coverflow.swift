import ArchiveCore
import SwiftUI

/// 옆으로 넘기는 큰 포스터. 가운데 작품만 정면을 보고 양옆은 비스듬히 선다. 홈과 상세 화면이 함께 쓴다.
struct Coverflow<Card: View>: View {
    let place: PosterSpot.Place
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
    @State private var swipe = Swipe()
    /// 넘기는 동안 보여 줄 자리의 범위. 손가락을 길게 끌어도 바로 옆 작품을 지나치지 않는다.
    @State private var reach: ClosedRange<Double>?

    var body: some View {
        let center = records.firstIndex { $0.id == current } ?? 0
        let look = isFlat ? Look.flat : .tilted
        GeometryReader { proxy in
            // 화면 폭만큼 끌어도 두 장이 넘어가지 않게 카드보다 넓게 띄워 두고, 보일 때만 모은다.
            let stride = max(cardWidth * 1.1, proxy.size.width * 0.68)
            // 옆 작품이 늦게 그려지지 않게 스크롤 영역을 양옆으로 한 칸씩 넓힌다.
            let width = proxy.size.width + stride * 2
            ScrollView(.horizontal) {
                LazyHStack(spacing: 0) {
                    ForEach(Array(records.enumerated()), id: \.element.id) { index, record in
                        let slot = Slot(index: Double(index), middle: width / 2, stride: stride, reach: reach)
                        card(record)
                            .overlay {
                                Color(hex: 0x0D0D0E)
                                    .clipShape(.rect(cornerRadius: 9))
                                    .visualEffect { content, proxy in
                                        content.opacity(min(1, abs(slot.distance(proxy).shown)) * look.dim)
                                    }
                                    .allowsHitTesting(false)
                            }
                            .posterSpot(place, record.id)
                            .shadow(color: .black.opacity(0.5), radius: 14, y: 14)
                            .frame(width: cardWidth)
                            .visualEffect { content, proxy in
                                let (offset, scrolled) = slot.distance(proxy)
                                let near = min(1, max(-1, offset))
                                return content
                                    .rotation3DEffect(.degrees(near * look.tilt), axis: (0, 1, 0), perspective: 0.35)
                                    .scaleEffect(1 - abs(near) * look.shrink)
                                    .offset(x: offset * (1 + look.tuck) * proxy.size.width - scrolled * stride)
                            }
                            .frame(width: stride)
                            .offset(y: isDealt ? 0 : 40)
                            .opacity(isDealt ? 1 : 0)
                            .animation(isDealt ? .spring(duration: 0.55, bounce: 0.25).delay(Double(min(3, abs(index - center))) * 0.05) : nil, value: isDealt)
                            .zIndex(-Double(abs(index - center)))
                    }
                }
                .scrollTargetLayout()
                .padding(.horizontal, (width - stride) / 2)
            }
            .scrollTargetBehavior(CardSnap(width: stride, count: records.count, swipe: swipe))
            .scrollPosition(id: $current, anchor: .center)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            .coordinateSpace(.named("flow"))
            // 넘기던 관성이 새로 펼친 작품을 밀어내지 않게 처음부터 다시 만든다.
            .id(deal)
            .onScrollGeometryChange(for: Double.self) { geometry in
                geometry.contentOffset.x / stride
            } action: { _, offset in
                flip.offset = offset.held(in: reach)
            }
            .onScrollPhaseChange { old, new, context in
                switch new {
                case .tracking, .interacting:
                    guard !swipe.isHeld else { break }
                    // 넘어가는 중에 다시 넘기면 가려던 작품에서 한 장 더 간다.
                    swipe.start = old == .decelerating ? swipe.goal : (context.geometry.contentOffset.x / stride).rounded()
                    swipe.isHeld = true
                    swipe.isActive = true
                    reach = swipe.start - 1...swipe.start + 1
                case .idle:
                    swipe.isHeld = false
                    swipe.isActive = false
                    reach = nil
                default:
                    swipe.isHeld = false
                }
            }
            .frame(width: width)
            .offset(x: -stride)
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

/// 한 번 넘기는 손짓의 시작과 끝 자리.
private nonisolated final class Swipe: @unchecked Sendable {
    var start = 0.0
    var goal = 0.0
    /// 손가락이 닿아 있는지, 손을 뗀 뒤 멈출 때까지 포함해 넘기는 중인지.
    var isHeld = false
    var isActive = false
}

/// 한 번 넘길 때마다 한 장씩만 옮겨 가운데에 멈춘다. 조금만 끌면 제자리로 돌아온다.
private nonisolated struct CardSnap: ScrollTargetBehavior {
    let width: CGFloat
    let count: Int
    let swipe: Swipe

    func properties(context: PropertiesContext) -> Properties {
        var properties = Properties()
        properties.limitsScrolls = true
        return properties
    }

    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        // id로 옮기거나 화면 크기가 바뀔 때도 불린다. id로 옮길 때는 화면이 아니라 카드의 자리와 anchor가 들어온다.
        let anchor = target.anchor?.x ?? 0
        let offset = (target.rect.minX + anchor * (target.rect.width - context.containerSize.width)) / width
        var goal = offset.rounded()
        if swipe.isActive, target.anchor == nil {
            let moved = offset - swipe.start
            goal = swipe.start + (abs(moved) < 0.2 ? 0 : moved.sign == .minus ? -1 : 1)
        }
        swipe.goal = min(Double(max(0, count - 1)), max(0, goal))
        target.rect = CGRect(origin: CGPoint(x: swipe.goal * width, y: 0), size: context.containerSize)
        target.anchor = nil
    }
}

/// 카드 한 장의 자리.
private nonisolated struct Slot: Sendable {
    let index: Double
    let middle: CGFloat
    let stride: CGFloat
    let reach: ClosedRange<Double>?

    /// 가운데에서 몇 장 떨어졌는지. 보여 줄 거리와 실제로 스크롤된 거리.
    func distance(_ proxy: GeometryProxy) -> (shown: Double, scrolled: Double) {
        let scrolled = (proxy.frame(in: .named("flow")).midX - middle) / stride
        return (index - (index - scrolled).held(in: reach), scrolled)
    }
}

private nonisolated extension Double {
    /// 범위를 넘으면 조금만 더 끌려간다.
    func held(in range: ClosedRange<Double>?) -> Double {
        guard let range else { return self }
        let edge = Swift.min(range.upperBound, Swift.max(range.lowerBound, self))
        return edge + (self - edge) * 0.12
    }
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
