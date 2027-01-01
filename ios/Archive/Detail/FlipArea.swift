import SwiftUI
import UIKit

/// 상세에서 좌우로 넘길 수 있는 넓은 자리. 이 뷰가 덮는 높이 안에서는 어디를 쓸어도 포스터를 쓴 것처럼 넘어간다.
struct FlipArea: UIViewRepresentable {
    func makeUIView(context: Context) -> FlipAreaView { FlipAreaView() }

    func updateUIView(_ view: FlipAreaView, context: Context) {}
}

final class FlipAreaView: UIView {
    private let below = BelowArea()

    init() {
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        below.area = self
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    override func layoutSubviews() {
        super.layoutSubviews()
        connect()
    }

    /// 포스터 줄의 넘기는 손짓을 화면 전체의 스크롤로 옮겨 단다. 멈추는 자리와 빠르기는 포스터를 직접 쓸 때와 같다.
    private func connect() {
        guard let page = sequence(first: superview, next: { $0?.superview }).lazy.compactMap({ $0 as? UIScrollView }).first else { return }
        guard let strip = page.strip(height: FlyingPoster.size.height) else {
            // 포스터 줄이 아직 놓이지 않았으면 다음에 다시 찾는다.
            if window != nil { DispatchQueue.main.async { [weak self] in self?.setNeedsLayout() } }
            return
        }
        let pan = strip.panGestureRecognizer
        guard pan.view !== page else { return }
        page.addGestureRecognizer(below)
        page.addGestureRecognizer(pan)
        pan.require(toFail: below)
    }
}

/// 자리 아래에 닿은 손가락을 바로 알아채, 그 손가락으로는 넘기지 못하게 한다. 다른 손짓은 막지 않는다.
private final class BelowArea: UIGestureRecognizer {
    weak var area: UIView?

    init() {
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesEnded = false
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        guard let area, let touch = touches.first else { return state = .failed }
        state = touch.location(in: area).y > area.bounds.maxY ? .recognized : .failed
    }

    override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }

    override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }
}
