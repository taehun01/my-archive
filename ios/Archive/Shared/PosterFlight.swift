import ArchiveCore
import SwiftUI
import UIKit

/// 상세를 열고 닫을 때 누른 포스터가 그대로 커지며 큰 포스터 자리로 날아가게 한다. 나머지 화면은 그 둘레에서 서서히 바뀐다.
/// 닫을 때는 뒤로 버튼을 누르거나, 포스터를 손가락으로 끌어 놓는다(`BackPan`).
final class PosterFlight: NSObject, UINavigationControllerDelegate {
    let spots = PosterSpots()
    /// 날아가는 포스터를 그린다.
    var poster: (String) -> AnyView? = { _ in nil }
    /// 이제 열려는 포스터.
    private var opening: PosterSpot?
    /// 상세로 들어올 때 누른 자리.
    private var origin = PosterSpot.Place.hero
    private weak var navigation: UINavigationController?
    /// 손가락으로 닫는 중인지와, 그 움직임.
    private var isDragging = false
    private var dragged: PosterFlightAnimator?
    /// SwiftUI가 쓰던 delegate. 화면 바꾸기 말고는 모두 그대로 넘긴다.
    nonisolated(unsafe) private weak var base: (any UINavigationControllerDelegate)?

    /// 상세로 옮기기 바로 전에 부른다. 상세가 닫힐 때까지 delegate로 남아, iOS가 페이지를 통째로 미는 것도 막는다.
    func prepare(from spot: PosterSpot) {
        guard let navigation = spots[spot]?.navigationController else { return }
        opening = spot
        guard navigation.delegate !== self else { return }
        self.navigation = navigation
        base = navigation.delegate
        navigation.delegate = self
    }

    /// 상세가 닫히면 다른 화면에서는 iOS의 기본 움직임을 쓰도록 되돌린다.
    fileprivate func finish(isClosed: Bool) {
        isDragging = false
        dragged = nil
        spots.returning = nil
        if isClosed, navigation?.delegate === self { navigation?.delegate = base }
    }

    func navigationController(_ navigation: UINavigationController, animationControllerFor operation: UINavigationController.Operation,
                              from: UIViewController, to: UIViewController) -> (any UIViewControllerAnimatedTransitioning)? {
        if operation == .push, let spot = opening {
            opening = nil
            origin = spot.place
            to.view.addGestureRecognizer(BackPan(target: self, action: #selector(drag)))
            return PosterFlightAnimator(flight: self, list: spot, isOpening: true)
        }
        guard operation == .pop else { return nil }
        let list = spots.opened.map { PosterSpot(place: origin, id: $0.id) }
        spots.returning = list
        let animator = PosterFlightAnimator(flight: self, list: list, isOpening: false)
        if isDragging { dragged = animator }
        return animator
    }

    func navigationController(_ navigation: UINavigationController,
                              interactionControllerFor animator: any UIViewControllerAnimatedTransitioning) -> (any UIViewControllerInteractiveTransitioning)? {
        dragged
    }

    @objc private func drag(_ pan: BackPan) {
        switch pan.state {
        case .began:
            guard let navigation, navigation.transitionCoordinator == nil else { return }
            pan.setTranslation(.zero, in: nil)
            isDragging = true
            navigation.popViewController(animated: true)
        case .changed:
            let offset = pan.translation(in: nil)
            dragged?.drag(by: offset, distance: pan.along(offset))
        case .ended, .cancelled, .failed:
            let velocity = pan.velocity(in: nil)
            let (distance, speed) = (pan.along(pan.translation(in: nil)), pan.along(velocity))
            dragged?.release(velocity, isClosing: pan.state == .ended && (speed > 500 || distance > 70 && speed > -100))
        default:
            break
        }
    }

    nonisolated override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || base?.responds(to: selector) == true
    }

    nonisolated override func forwardingTarget(for selector: Selector!) -> Any? { base }
}

private final class PosterFlightAnimator: NSObject, UIViewControllerAnimatedTransitioning, UIViewControllerInteractiveTransitioning {
    let flight: PosterFlight
    /// 홈이나 진열장에 있는 포스터. 지워진 작품이면 nil이고 화면만 서서히 바꾼다.
    let list: PosterSpot?
    let isOpening: Bool
    private var context: (any UIViewControllerContextTransitioning)?
    /// 상세 화면.
    private var page: UIView?
    private var card: FlyingPoster?
    private var offset = CGPoint.zero
    private var distance: CGFloat = 0
    /// 화면이 준비되기 전에 손을 뗐을 때의 빠르기와 결과.
    private var released: (velocity: CGPoint, isClosing: Bool)?

    init(flight: PosterFlight, list: PosterSpot?, isOpening: Bool) {
        self.flight = flight
        self.list = list
        self.isOpening = isOpening
    }

    func transitionDuration(using context: (any UIViewControllerContextTransitioning)?) -> TimeInterval { isOpening ? 0.5 : 0.44 }

    func animateTransition(using context: any UIViewControllerContextTransitioning) {
        guard setUp(context) else { return context.completeTransition(false) }
        page?.alpha = isOpening ? 0 : 1
        if isOpening { card?.place(inDetail: false) }
        fly(toDetail: isOpening)
    }

    func startInteractiveTransition(_ context: any UIViewControllerContextTransitioning) {
        guard setUp(context) else {
            context.cancelInteractiveTransition()
            return context.completeTransition(false)
        }
        drag(by: offset, distance: distance)
        // 시작하는 도중에 끝내면 iOS가 막대의 버튼을 되돌리지 못한다.
        if let released { DispatchQueue.main.async { self.release(released.velocity, isClosing: released.isClosing) } }
    }

    private func setUp(_ context: any UIViewControllerContextTransitioning) -> Bool {
        guard let from = context.view(forKey: .from), let to = context.view(forKey: .to), let screen = context.viewController(forKey: .to) else { return false }
        let container = context.containerView
        to.frame = context.finalFrame(for: screen)
        if isOpening { container.addSubview(to) } else { container.insertSubview(to, belowSubview: from) }
        container.layoutIfNeeded()
        self.context = context
        page = isOpening ? to : from
        if let list, let card = FlyingPoster(flight: flight, list: list, in: container) {
            self.card = card
            flight.spots.hidden = [list, PosterSpot(place: .detail, id: list.id)]
        }
        return true
    }

    /// 손가락을 따라 포스터가 조금씩 작아지고 상세 화면이 걷힌다.
    func drag(by offset: CGPoint, distance: CGFloat) {
        (self.offset, self.distance) = (offset, distance)
        guard let context, released == nil else { return }
        let progress = min(1, max(0, distance) / 260)
        page?.alpha = 1 - progress
        card?.lift(by: offset, progress: progress)
        context.updateInteractiveTransition(progress)
    }

    func release(_ velocity: CGPoint, isClosing: Bool) {
        released = (velocity, isClosing)
        guard let context else { return }
        if isClosing { context.finishInteractiveTransition() } else { context.cancelInteractiveTransition() }
        fly(toDetail: !isClosing, velocity: velocity)
    }

    private func fly(toDetail: Bool, velocity: CGPoint = .zero) {
        let fade = UIViewPropertyAnimator(duration: 0.3, curve: .easeOut) { self.page?.alpha = toDetail ? 1 : 0 }
        if !toDetail { card?.findList() }
        guard let card else {
            fade.addCompletion { _ in self.complete() }
            return fade.startAnimation()
        }
        let spring = UISpringTimingParameters(dampingRatio: 0.88, initialVelocity: card.springVelocity(velocity, toDetail: toDetail))
        let move = UIViewPropertyAnimator(duration: transitionDuration(using: context), timingParameters: spring)
        move.addAnimations { card.place(inDetail: toDetail) }
        move.addCompletion { _ in
            // 제자리의 포스터가 다시 그려진 다음에 날아온 포스터를 치워 깜빡이지 않게 한다.
            self.flight.spots.hidden = []
            // 그림자는 겹치면 그동안 더 어두워지므로 바로 넘겨준다.
            card.view.layer.shadowOpacity = 0
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                card.view.removeFromSuperview()
                self.complete()
            }
        }
        fade.startAnimation()
        move.startAnimation()
    }

    private func complete() {
        guard let context else { return }
        let isDone = !context.transitionWasCancelled
        context.completeTransition(isDone)
        flight.finish(isClosed: !isOpening && isDone)
    }
}

/// 두 화면 사이를 나는 포스터. 큰 포스터의 크기로 그려 두고 줄여서 쓴다.
private final class FlyingPoster {
    let view = PosterShadowView()
    private let host: UIHostingController<AnyView>
    private let shade = UIView()
    private let radius: CGFloat
    /// 목록의 자리. 화면에 보이지 않으면 nil이고, 그때는 떠 있던 데서 작아지며 사라진다.
    private var small: CGRect?
    private let large: CGRect
    private let spots: PosterSpots
    private let list: PosterSpot

    /// 상세의 큰 포스터가 화면에 보이지 않으면 nil.
    init?(flight: PosterFlight, list: PosterSpot, in container: UIView) {
        guard !UIAccessibility.isReduceMotionEnabled,
              let stage = flight.spots[PosterSpot(place: .detail, id: list.id)],
              let poster = flight.poster(list.id) else { return nil }
        let size = CGSize(width: 256, height: 384)
        let frame = stage.convert(stage.bounds, to: container)
        large = CGRect(x: frame.midX - size.width / 2, y: frame.midY - size.height / 2, width: size.width, height: size.height)
        guard container.bounds.intersects(large) else { return nil }
        small = flight.spots[list].map { $0.convert($0.bounds, to: container) }
        spots = flight.spots
        self.list = list
        radius = list.place.radius

        host = UIHostingController(rootView: poster)
        host.safeAreaRegions = []
        view.bounds.size = size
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
        place(inDetail: true)
    }

    /// 돌아갈 자리를 다시 잰다. 막대에 가렸거나 가장자리에 조금만 걸친 자리로는 가지 않는다.
    func findList() {
        guard let container = view.superview else { return }
        container.layoutIfNeeded()
        small = spots[list].flatMap { anchor in
            let rect = anchor.convert(anchor.bounds, to: container)
            let screen = container.bounds.inset(by: anchor.navigationController?.topViewController?.view.safeAreaInsets ?? .zero)
            let seen = rect.intersection(screen)
            return rect.width > 1 && seen.width * seen.height > rect.width * rect.height / 3 ? rect : nil
        }
    }

    func place(inDetail: Bool) {
        guard inDetail || small != nil else {
            view.transform = view.transform.scaledBy(x: 0.6, y: 0.6)
            view.alpha = 0
            return
        }
        let rect = inDetail ? large : small ?? large
        view.alpha = 1
        let (x, y) = (rect.width / large.width, rect.height / large.height)
        view.center = CGPoint(x: rect.midX, y: rect.midY)
        view.transform = CGAffineTransform(scaleX: x, y: y)
        host.view.layer.cornerRadius = inDetail ? 9 : radius / y
        // 비스듬히 선 옆 포스터는 좁고 어둡게 보인다.
        shade.alpha = x / y < 0.95 ? 0.45 : 0
    }

    /// 손가락에 들려 따라간다.
    func lift(by offset: CGPoint, progress: CGFloat) {
        let scale = 1 - progress * 0.3
        view.center = CGPoint(x: large.midX + offset.x, y: large.midY + offset.y)
        view.transform = CGAffineTransform(scaleX: scale, y: scale)
    }

    /// 손가락의 빠르기를 남은 거리에 견준 값. 스프링이 그 빠르기로 이어서 움직인다.
    func springVelocity(_ velocity: CGPoint, toDetail: Bool) -> CGVector {
        guard let rect = toDetail ? large : small else { return .zero }
        func ratio(_ speed: CGFloat, _ rest: CGFloat) -> CGFloat { abs(rest) < 1 ? 0 : min(12, max(-12, speed / rest)) }
        return CGVector(dx: ratio(velocity.x, rect.midX - view.center.x), dy: ratio(velocity.y, rect.midY - view.center.y))
    }
}

private extension UIView {
    var navigationController: UINavigationController? {
        sequence(first: self as UIResponder, next: \.next).lazy.compactMap { ($0 as? UIViewController)?.navigationController }.first
    }
}
