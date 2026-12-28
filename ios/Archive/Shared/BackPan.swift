import UIKit

/// 상세에서 뒤로 가는 손짓: 왼쪽 가장자리에서 옆으로 밀거나, 맨 위에서 아래로 당긴다.
final class BackPan: UIPanGestureRecognizer, UIGestureRecognizerDelegate {
    /// 가장자리에서 옆으로 미는 중인지. 아니면 아래로 당기는 중이다.
    private(set) var isSideways = false
    /// 손가락이 닿을 때 가장자리였는지, 맨 위였는지. 끌다가 맨 위에 닿은 것은 당긴 것으로 치지 않는다.
    private var startsAtEdge = false
    private var startsAtTop = false

    override init(target: Any?, action: Selector?) {
        super.init(target: target, action: action)
        maximumNumberOfTouches = 1
        delegate = self
    }

    /// 뒤로 가는 쪽으로 움직인 거리나 빠르기.
    func along(_ point: CGPoint) -> CGFloat { isSideways ? point.x : point.y }

    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        guard numberOfTouches == 0 else { return false }
        startsAtEdge = touch.location(in: nil).x < 28
        startsAtTop = view?.firstScrollView.map { $0.contentOffset.y <= 1 - $0.adjustedContentInset.top } ?? false
        return startsAtEdge || startsAtTop
    }

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
        let velocity = velocity(in: nil)
        isSideways = startsAtEdge && velocity.x > abs(velocity.y)
        return isSideways || startsAtTop && velocity.y > abs(velocity.x)
    }

    /// 뒤로 가는 손짓인지 가려질 때까지 스크롤과 포스터 넘기기를 기다리게 한다.
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        other is UIPanGestureRecognizer && other.view is UIScrollView
    }
}

private extension UIView {
    /// 가장 바깥의 스크롤 뷰.
    var firstScrollView: UIScrollView? {
        var views = [self]
        while !views.isEmpty {
            if let scroll = views.lazy.compactMap({ $0 as? UIScrollView }).first { return scroll }
            views = views.flatMap(\.subviews)
        }
        return nil
    }
}
