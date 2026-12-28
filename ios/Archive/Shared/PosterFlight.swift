import ArchiveCore
import SwiftUI
import UIKit

/// 상세를 열고 닫을 때 누른 포스터가 그대로 커지며 큰 포스터 자리로 날아가게 한다. 나머지 화면은 그 둘레에서 서서히 바뀐다.
/// 옆으로 밀어서 돌아갈 때는 iOS의 기본 움직임을 쓴다.
final class PosterFlight: NSObject, UINavigationControllerDelegate {
    let spots = PosterSpots()
    /// 날아가는 포스터를 그린다.
    var poster: (String) -> AnyView? = { _ in nil }
    /// 이제 열려는 포스터.
    private var opening: PosterSpot?
    /// 상세로 들어올 때 누른 자리.
    private var origin = PosterSpot.Place.hero
    /// SwiftUI가 쓰던 delegate. 화면 바꾸기 말고는 모두 그대로 넘긴다.
    nonisolated(unsafe) private weak var base: (any UINavigationControllerDelegate)?

    /// 상세로 옮기기 바로 전에 부른다.
    func prepare(from spot: PosterSpot) {
        guard let navigation = spots[spot]?.navigationController else { return }
        opening = spot
        takeOver(navigation)
    }

    /// 이 delegate가 계속 있으면 iOS가 옆으로 밀어서 돌아가기를 막으므로, 화면을 바꾸는 동안에만 끼운다.
    private func takeOver(_ navigation: UINavigationController) {
        guard navigation.delegate !== self else { return }
        base = navigation.delegate
        navigation.delegate = self
    }

    func finish(_ navigation: UINavigationController?) {
        if navigation?.delegate === self { navigation?.delegate = base }
    }

    func navigationController(_ navigation: UINavigationController, animationControllerFor operation: UINavigationController.Operation,
                              from: UIViewController, to: UIViewController) -> (any UIViewControllerAnimatedTransitioning)? {
        if operation == .push, let spot = opening {
            opening = nil
            origin = spot.place
            to.navigationItem.backAction = UIAction { [weak self, weak navigation] _ in
                guard let self, let navigation else { return }
                takeOver(navigation)
                navigation.popViewController(animated: true)
            }
            return PosterFlightAnimator(flight: self, list: spot, isOpening: true)
        }
        if operation == .pop {
            return PosterFlightAnimator(flight: self, list: spots.opened.map { PosterSpot(place: origin, id: $0.id) }, isOpening: false)
        }
        return nil
    }

    nonisolated override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || base?.responds(to: selector) == true
    }

    nonisolated override func forwardingTarget(for selector: Selector!) -> Any? { base }
}

private final class PosterFlightAnimator: NSObject, UIViewControllerAnimatedTransitioning {
    let flight: PosterFlight
    /// 홈이나 진열장에 있는 포스터. 없으면 화면만 서서히 바꾼다.
    let list: PosterSpot?
    let isOpening: Bool
    private static let size = CGSize(width: 256, height: 384)

    init(flight: PosterFlight, list: PosterSpot?, isOpening: Bool) {
        self.flight = flight
        self.list = list
        self.isOpening = isOpening
    }

    func transitionDuration(using context: (any UIViewControllerContextTransitioning)?) -> TimeInterval { isOpening ? 0.5 : 0.44 }

    func animateTransition(using context: any UIViewControllerContextTransitioning) {
        guard let from = context.view(forKey: .from), let to = context.view(forKey: .to), let screen = context.viewController(forKey: .to) else {
            return context.completeTransition(false)
        }
        let navigation = screen.navigationController
        let container = context.containerView
        to.frame = context.finalFrame(for: screen)
        if isOpening { container.addSubview(to) } else { container.insertSubview(to, belowSubview: from) }
        container.layoutIfNeeded()

        let page = isOpening ? to : from
        page.alpha = isOpening ? 0 : 1
        let fade = UIViewPropertyAnimator(duration: 0.3, curve: .easeOut) { page.alpha = self.isOpening ? 1 : 0 }
        guard let list, let card = FlyingPoster(flight: flight, list: list, size: Self.size, in: container) else {
            fade.addCompletion { _ in
                context.completeTransition(!context.transitionWasCancelled)
                self.flight.finish(navigation)
            }
            return fade.startAnimation()
        }

        flight.spots.hidden = [list, PosterSpot(place: .detail, id: list.id)]
        card.place(inDetail: !isOpening)
        let move = UIViewPropertyAnimator(duration: transitionDuration(using: context), dampingRatio: 0.88) { card.place(inDetail: self.isOpening) }
        move.addCompletion { _ in
            // 제자리의 포스터가 다시 그려진 다음에 날아온 포스터를 치워 깜빡이지 않게 한다.
            self.flight.spots.hidden = []
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                card.view.removeFromSuperview()
                context.completeTransition(!context.transitionWasCancelled)
                self.flight.finish(navigation)
            }
        }
        fade.startAnimation()
        move.startAnimation()
    }
}

/// 두 화면 사이를 나는 포스터. 큰 포스터의 크기로 그려 두고 줄여서 쓴다.
private final class FlyingPoster {
    let view = UIView()
    private let host: UIHostingController<AnyView>
    private let shade = UIView()
    private let radius: CGFloat
    private let small: CGRect
    private let large: CGRect

    /// 두 자리 가운데 하나라도 화면에 보이지 않으면 nil.
    init?(flight: PosterFlight, list: PosterSpot, size: CGSize, in container: UIView) {
        guard !UIAccessibility.isReduceMotionEnabled,
              let source = flight.spots[list], let stage = flight.spots[PosterSpot(place: .detail, id: list.id)],
              let poster = flight.poster(list.id) else { return nil }
        small = source.convert(source.bounds, to: container)
        let frame = stage.convert(stage.bounds, to: container)
        large = CGRect(x: frame.midX - size.width / 2, y: frame.midY - size.height / 2, width: size.width, height: size.height)
        guard small.width > 1, container.bounds.intersects(small), container.bounds.intersects(large) else { return nil }
        radius = list.place.radius

        host = UIHostingController(rootView: poster)
        host.safeAreaRegions = []
        view.bounds.size = size
        view.isUserInteractionEnabled = false
        view.layer.shadowOpacity = 0.5
        view.layer.shadowRadius = 14
        view.layer.shadowOffset = CGSize(width: 0, height: 14)
        view.layer.shadowPath = UIBezierPath(roundedRect: view.bounds, cornerRadius: 9).cgPath
        host.view.frame = view.bounds
        host.view.backgroundColor = .clear
        host.view.clipsToBounds = true
        host.view.layer.cornerCurve = .continuous
        shade.frame = view.bounds
        shade.backgroundColor = UIColor(Color(hex: 0x0D0D0E))
        host.view.addSubview(shade)
        view.addSubview(host.view)
        container.addSubview(view)
        view.layoutIfNeeded()
    }

    func place(inDetail: Bool) {
        let rect = inDetail ? large : small
        let (x, y) = (rect.width / large.width, rect.height / large.height)
        view.center = CGPoint(x: rect.midX, y: rect.midY)
        view.transform = CGAffineTransform(scaleX: x, y: y)
        host.view.layer.cornerRadius = inDetail ? 9 : radius / y
        // 비스듬히 선 옆 포스터는 좁고 어둡게 보인다.
        shade.alpha = x / y < 0.95 ? 0.45 : 0
    }
}

private extension UIView {
    var navigationController: UINavigationController? {
        sequence(first: self as UIResponder, next: \.next).lazy.compactMap { ($0 as? UIViewController)?.navigationController }.first
    }
}
