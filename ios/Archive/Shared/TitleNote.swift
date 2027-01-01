import SwiftUI

extension View {
    /// 홈과 진열장의 제목 아래에 적는 한 줄. 기본 부제는 번지는 빛 위에서 흐려서 직접 그린다. 스크롤해도 제목 바로 아래에 남는다.
    func titleNote(_ text: String) -> some View {
        safeAreaBar(edge: .top, alignment: .leading, spacing: 0) {
            Text(text)
                .font(.subheadline)
                .foregroundStyle(Color.inkOnGlow)
                .padding(.horizontal, 17)
                .padding(.bottom, 14)
        }
    }
}
