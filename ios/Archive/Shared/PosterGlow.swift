import ArchiveCore
import SwiftUI

/// 포스터를 크게 흐려 화면 뒤에 비추는 빛. 넘기는 손을 따라 앞뒤 작품의 빛이 이어서 섞인다. 홈과 상세 화면이 함께 쓴다.
struct PosterGlow: View {
    let records: [ArchiveRecord]
    let current: String?
    let flip: Flip
    /// 빛을 어둡게 하는 정도. 상세에서는 가운데 포스터가 도드라지게 한다.
    var dim = 0.0

    /// 화면 위로 넘치는 높이. 제목 막대와 상태 막대 뒤, 끌어내린 자리까지 빛이 이어진다.
    private static let spill: CGFloat = 390
    private static let height: CGFloat = 860

    var body: some View {
        let index = records.firstIndex { $0.id == current } ?? 0
        let position = flip.position(near: index, count: records.count)
        let lower = Int(position)
        ZStack {
            // 앞 작품의 빛 위로 다음 작품의 빛이 넘긴 만큼 덮인다.
            ZStack {
                ForEach(Array(records.enumerated().dropFirst(lower).prefix(2)), id: \.element.id) { index, record in
                    PosterLight(record: record).opacity(index == lower ? 1 : position - Double(lower)).zIndex(Double(index))
                }
            }
            // 다른 작품들로 바뀌면 손의 움직임과 이어지지 않으므로 서서히 바꾼다.
            .id(records.map(\.id))
            .transition(.asymmetric(insertion: .opacity.animation(.easeOut(duration: 0.3)),
                                    removal: .opacity.animation(.easeOut(duration: 0.3).delay(0.2))))
        }
        .frame(maxWidth: .infinity)
        .frame(height: Self.spill + Self.height)
        .overlay { Color.room.opacity(dim) }
        .mask {
            LinearGradient(stops: [.init(color: .black, location: (Self.spill + Self.height * 0.58) / (Self.spill + Self.height)), .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .offset(y: -Self.spill)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task(id: current) {
            // 이웃의 빛을 미리 만들어 넘기자마자 비춘다.
            for neighbor in [index + 1, index - 1, index + 2, index - 2] where records.indices.contains(neighbor) {
                guard !Task.isCancelled else { return }
                if let url = records[neighbor].poster.value { _ = await PosterLight.image(for: url) }
            }
        }
    }
}
