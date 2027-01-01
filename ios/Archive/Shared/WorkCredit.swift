import ArchiveCore
import SwiftUI

/// 작품 정보의 출처 한 줄. 작품 하나를 보여 줄 때는 그 작품의 페이지로 잇는다.
struct WorkCredit: View {
    enum Source {
        /// 예스24는 책 정보를 보여 주는 화면에 출처와 상품 링크를 두게 한다.
        case yes24
        /// 공연예술통합전산망의 공연과 콘서트.
        case kopis
    }

    let source: Source
    var url: URL?

    var body: some View {
        Group {
            if let url {
                Link(destination: url) {
                    HStack(spacing: 3) {
                        Text(text)
                        Image(systemName: "arrow.up.right").imageScale(.small)
                    }
                    .frame(minHeight: 44)
                    .contentShape(.rect)
                }
                .accessibilityHint(source == .yes24 ? "예스24 상품 페이지를 엽니다" : "공연예술통합전산망의 공연 페이지를 엽니다")
            } else {
                Text(text)
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
    }

    private var text: String {
        switch source {
        case .yes24: "도서 정보 제공: 예스24"
        case .kopis: "공연 정보 제공: 공연예술통합전산망(KOPIS)"
        }
    }
}

/// 목록의 끝에 적는 책 정보의 출처. 예스24에서 찾은 책이 없으면 보여 주지 않는다.
struct BookListCredit: View {
    let records: [ArchiveRecord]

    var body: some View {
        if records.hasYes24Books {
            WorkCredit(source: .yes24).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20).padding(.vertical, 12)
        }
    }
}
