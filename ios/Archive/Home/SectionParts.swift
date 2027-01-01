import SwiftUI

/// 홈의 선반과 보고 싶은 작품의 제목 줄. 수가 있으면 적고, 펼쳐 볼 것이 있으면 화살표를 붙인다.
struct SectionTitle: View {
    let title: String
    let symbol: String
    var count: Int?

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).foregroundStyle(.secondary)
            Text(title).font(.title3.bold())
            if let count {
                Text(count.formatted()).foregroundStyle(Color.inkOnGlow).monospacedDigit()
                Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(.secondary)
            }
        }
        .frame(minHeight: 44)
        .contentShape(.rect)
    }
}

/// 작품을 꽂거나 담을 빈 자리의 점선 테두리.
struct EmptySlotBorder: View {
    var radius: CGFloat = 6

    var body: some View {
        RoundedRectangle(cornerRadius: radius).stroke(.white.opacity(0.17), style: .init(lineWidth: 1.5, dash: [5]))
    }
}
