import SwiftUI

/// 책 정보의 출처. 예스24는 책 정보를 보여 주는 화면에 출처와 상품 링크를 두게 한다.
struct BookCredit: View {
    /// 책 하나를 보여 줄 때 이을 상품 페이지.
    var url: URL?

    var body: some View {
        Group {
            if let url {
                Link(destination: url) {
                    HStack(spacing: 3) {
                        Text("도서 정보 제공: 예스24")
                        Image(systemName: "arrow.up.right").imageScale(.small)
                    }
                    .frame(minHeight: 44)
                    .contentShape(.rect)
                }
                .accessibilityHint("예스24 상품 페이지를 엽니다")
            } else {
                Text("도서 정보 제공: 예스24")
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
    }
}
