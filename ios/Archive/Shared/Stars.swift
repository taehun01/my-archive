import ArchiveCore
import SwiftUI

/// 별점 표시.
struct Stars: View {
    let rating: Double
    var size: CGFloat = 13

    var body: some View {
        HStack(spacing: size * 0.12) {
            ForEach(1...5, id: \.self) { StarShape(rating: rating, position: $0) }
        }
        .font(.system(size: size))
        .accessibilityElement()
        .accessibilityLabel(rating == 0 ? rating.ratingText : "별점 5점 만점에 \(rating.ratingText)")
    }
}

/// 별점 입력. 누르거나 좌우로 밀어서 0.5점 단위로 고르고, 같은 자리를 다시 누르면 0점이 된다.
struct StarInput: View {
    @Binding var rating: Double
    @State private var width: CGFloat = 1

    var body: some View {
        HStack(spacing: 0) {
            ForEach(1...5, id: \.self) { StarShape(rating: rating, position: $0).padding(.horizontal, 5) }
        }
        .font(.system(size: 32))
        .contentShape(.rect)
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
        .onTapGesture { location in
            let picked = max(0.5, read(location.x))
            rating = picked == rating ? 0 : picked
        }
        .gesture(DragGesture(minimumDistance: 10).onChanged { rating = read($0.location.x) })
        .sensoryFeedback(.selection, trigger: rating)
        .accessibilityElement()
        .accessibilityLabel("별점")
        .accessibilityValue(rating.ratingText)
        .accessibilityAdjustableAction { direction in
            rating = min(5, max(0, rating + (direction == .increment ? 0.5 : -0.5)))
        }
    }

    private func read(_ x: CGFloat) -> Double {
        min(5, max(0, (x / width * 10).rounded(.up) / 2))
    }
}

private struct StarShape: View {
    let rating: Double
    let position: Int

    var body: some View {
        let fill = rating - Double(position - 1)
        Image(systemName: fill >= 1 ? "star.fill" : fill >= 0.5 ? "star.leadinghalf.filled" : "star")
            .foregroundStyle(fill >= 0.5 ? Color.brass : .white.opacity(0.26))
    }
}
