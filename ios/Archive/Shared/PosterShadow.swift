import SwiftUI
import UIKit

/// 큰 포스터 뒤에 지는 그림자. SwiftUI의 shadow는 포스터와 그 위를 덮는 어둠에서 그림자를 따로따로 떠내므로, 모양을 미리 정해 한 번만 그린다.
struct PosterShadow: UIViewRepresentable {
    func makeUIView(context: Context) -> PosterShadowView { PosterShadowView() }

    func updateUIView(_ view: PosterShadowView, context: Context) {}
}

/// 상세로 날아가는 포스터도 같은 그림자를 쓴다.
final class PosterShadowView: UIView {
    init() {
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        layer.shadowOpacity = 0.5
        layer.shadowRadius = 14
        layer.shadowOffset = CGSize(width: 0, height: 14)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    override func layoutSubviews() {
        super.layoutSubviews()
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: 9).cgPath
    }
}
