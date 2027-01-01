import ArchiveCore
import SwiftUI
import UIKit

/// 상세를 열고 닫을 때 누른 포스터가 그대로 커지며 큰 포스터 자리로 날아가게 한다. 나머지 화면은 그 둘레에서 서서히 바뀐다.
/// 닫을 때는 뒤로 버튼을 누르거나, 포스터를 손가락으로 끌어 놓는다(`BackPan`). 날아가는 것들은 `FlyingCard`에 있다.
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
    /// 날아가는 것. 없으면 화면만 서서히 바꾼다.
    private var card: (any FlyingCard)?
    private var strips: PosterStrips?
    /// 목록의 자리를 가리고 앞에 선 포스터. 날아가는 포스터가 그 뒤에서 나오고 뒤로 들어가게 위에 겹쳐 둔다.
    private var front: FlyingPoster?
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
        strips?.place(inDetail: !isOpening)
        // 진열장이 보던 작품으로 스크롤을 옮긴 뒤에 돌아갈 자리를 잰다.
        if isOpening { fly(toDetail: true) } else { DispatchQueue.main.async { self.fly(toDetail: false) } }
    }

    func startInteractiveTransition(_ context: any UIViewControllerContextTransitioning) {
        guard setUp(context) else {
            context.cancelInteractiveTransition()
            return context.completeTransition(false)
        }
        strips?.place(inDetail: true)
        drag(by: offset, distance: distance)
        DispatchQueue.main.async { self.freeList() }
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
        // 화면을 한 장으로 묶어 비친다. 묶지 않으면 바탕과 그 위의 것들이 따로 비쳐, 도중에 더 어둡게 보인다.
        page?.layer.allowsGroupOpacity = true
        guard let list, !UIAccessibility.isReduceMotionEnabled, let poster = flight.poster(list.id) else { return true }
        let large = flight.spots[PosterSpot(place: .detail, id: list.id)].map { stage in
            let (frame, size) = (stage.convert(stage.bounds, to: container), FlyingPoster.size)
            return CGRect(origin: CGPoint(x: frame.midX - size.width / 2, y: frame.midY - size.height / 2), size: size)
        }
        let seen = container.bounds.inset(by: isOpening ? .zero : from.safeAreaInsets)
        if let large, isOpening || seen.intersection(large).height > large.height * 2 / 3 {
            card = FlyingPoster(poster, spots: flight.spots, list: list, large: large, in: container)
            if list.place == .hero, let page { strips = PosterStrips(hero: flight.spots[list], page: page, in: container) }
            flight.spots.hidden = [list, PosterSpot(place: .detail, id: list.id)]
        } else if !isOpening {
            // 아래로 내려 읽던 중이면 포스터가 거의 보이지 않으므로 화면을 통째로 들어 옮긴다.
            card = FlyingPage(from, poster: poster, spots: flight.spots, list: list, in: container)
            flight.spots.hidden = [list]
        }
        if card != nil, let spot = flight.spots.front(of: list), let poster = flight.poster(spot.id) {
            front = FlyingPoster(poster, spots: flight.spots, list: spot, large: .zero, in: container)
            front?.place(inDetail: false)
            front?.view.alpha = isOpening ? 1 : 0
        }
        return true
    }

    /// 손가락을 따라 포스터가 조금씩 작아지고 상세 화면이 걷힌다. 화면을 통째로 들었으면 화면이 작아진다.
    func drag(by offset: CGPoint, distance: CGFloat) {
        (self.offset, self.distance) = (offset, distance)
        guard let context, released == nil else { return }
        let progress = min(1, max(0, distance) / 260)
        if card?.isPage != true { page?.alpha = 1 - progress }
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
        if !toDetail {
            // 돌아갈 자리는 옮겨 두지 않은 채로 잰다.
            strips?.reset()
            card?.findList()
            strips?.place(inDetail: true)
            front?.findList()
            front?.place(inDetail: false)
            front?.view.alpha = 0
        }
        guard let card else {
            fade.addCompletion { _ in self.complete() }
            return fade.startAnimation()
        }
        let spring = UISpringTimingParameters(dampingRatio: 0.88, initialVelocity: card.springVelocity(velocity, toDetail: toDetail))
        let move = UIViewPropertyAnimator(duration: transitionDuration(using: context), timingParameters: spring)
        move.addAnimations {
            card.place(inDetail: toDetail)
            self.strips?.place(inDetail: toDetail)
        }
        move.addCompletion { _ in
            // 제자리의 포스터가 다시 그려진 다음에 날아온 포스터를 치워 깜빡이지 않게 한다.
            self.flight.spots.hidden = []
            card.handOver()
            self.front?.handOver()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                card.remove(inDetail: toDetail)
                self.front?.remove(inDetail: toDetail)
                self.complete()
            }
        }
        if !card.isPage { fade.startAnimation() }
        if let front, front.small != nil {
            // 날아가는 포스터가 크게 겹쳐 있는 동안에는 그 위로 비치지 않게, 열 때는 바로 걷고 닫을 때는 거의 다 비켜난 뒤에 드러낸다.
            UIViewPropertyAnimator(duration: 0.12, curve: .easeOut) { front.view.alpha = toDetail ? 0 : 1 }.startAnimation(afterDelay: toDetail ? 0 : 0.16)
        }
        move.startAnimation()
    }

    /// 손가락으로 닫는 동안 목록이 보던 작품으로 옮겨 가면, 목록 위쪽을 어둡게 하는 iOS의 애니메이션이 손가락의 움직임에 묶여
    /// 다 닫힌 뒤에도 멈춰 있다. 그러면 제목이 포스터와 겹쳐 보이므로 바로 끝난 모습이 되게 한다.
    /// 어두워짐은 스크롤 뷰 바로 아래에 있어, 그 안의 포스터와 글자는 건드리지 않는다.
    private func freeList() {
        guard !isOpening, let scroll = context?.view(forKey: .to)?.firstScrollView else { return }
        for view in scroll.subviews + scroll.subviews.flatMap(\.subviews) { view.layer.removeAnimation(forKey: "opacity") }
    }

    private func complete() {
        guard let context else { return }
        let isDone = !context.transitionWasCancelled
        freeList()
        context.completeTransition(isDone)
        strips?.reset()
        flight.finish(isClosed: !isOpening && isDone)
    }
}
