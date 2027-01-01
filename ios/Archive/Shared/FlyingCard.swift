import SwiftUI
import UIKit

/// 상세를 열고 닫는 동안 두 화면 사이를 나는 것: 포스터(`FlyingPoster`)나 상세 화면 전체(`FlyingPage`).
protocol FlyingCard: AnyObject {
    /// 상세 화면을 통째로 옮기는지. 아니면 화면은 따로 서서히 바꾼다.
    var isPage: Bool { get }
    /// 목록에서 돌아갈 자리를 다시 잰다.
    func findList()
    /// 상세나 목록의 자리에 놓는다.
    func place(inDetail: Bool)
    /// 손가락에 들려 따라간다.
    func lift(by offset: CGPoint, progress: CGFloat)
    func springVelocity(_ velocity: CGPoint, toDetail: Bool) -> CGVector
    /// 다 날아와, 제자리의 포스터가 다시 보이기 시작한다.
    func handOver()
    func remove(inDetail: Bool)
}

/// 포스터 하나. 큰 포스터의 크기로 그려 두고 줄여서 쓴다.
final class FlyingPoster: FlyingCard {
    let isPage = false
    let view = PosterShadowView()
    /// 목록의 자리. 화면에 보이지 않으면 nil이고, 그때는 떠 있던 데서 작아지며 사라진다.
    private(set) var small: CGRect?
    /// 목록의 자리가 비스듬히 서 있을 때 그 모양.
    private(set) var slant: Slant?
    /// 상세의 큰 포스터의 크기. 상세의 포스터 줄도 이 높이로 찾는다.
    static let size = CGSize(width: 256, height: 384)
    private let host: UIHostingController<AnyView>
    private let shade = UIView()
    private let radius: CGFloat
    private let large: CGRect
    private let spots: PosterSpots
    private let list: PosterSpot

    init(_ poster: AnyView, spots: PosterSpots, list: PosterSpot, large: CGRect, in container: UIView) {
        self.large = large
        self.spots = spots
        self.list = list
        small = spots[list].map { $0.convert($0.bounds, to: container) }
        slant = spots[list].flatMap { Slant(of: $0, size: Self.size, in: container) }
        radius = list.place.radius

        host = UIHostingController(rootView: poster)
        host.safeAreaRegions = []
        view.bounds.size = Self.size
        host.view.frame = view.bounds
        host.view.backgroundColor = .clear
        host.view.clipsToBounds = true
        host.view.layer.cornerCurve = .continuous
        shade.frame = view.bounds
        shade.backgroundColor = UIColor(.shade)
        host.view.addSubview(shade)
        view.addSubview(host.view)
        container.addSubview(view)
        view.layoutIfNeeded()
        place(inDetail: true)
    }

    /// 막대에 가렸거나 가장자리에 조금만 걸친 자리로는 가지 않는다.
    func findList() {
        guard let container = view.superview else { return }
        container.layoutIfNeeded()
        slant = spots[list].flatMap { Slant(of: $0, size: Self.size, in: container) }
        small = spots[list].flatMap { anchor in
            let rect = anchor.convert(anchor.bounds, to: container)
            let screen = container.bounds.inset(by: anchor.navigationController?.topViewController?.view.safeAreaInsets ?? .zero)
            let seen = rect.intersection(screen)
            return rect.width > 1 && seen.width * seen.height > rect.width * rect.height / 3 ? rect : nil
        }
    }

    func place(inDetail: Bool) {
        guard let rect = inDetail ? large : small else {
            view.transform = view.transform.scaledBy(x: 0.6, y: 0.6)
            view.alpha = 0
            return
        }
        view.alpha = 1
        let (x, y) = (rect.width / Self.size.width, rect.height / Self.size.height)
        // 움직이는 동안 두 번 정하면 처음 값에서 튀므로 한 번에 놓는다.
        if !inDetail, let slant {
            view.center = slant.center
            view.transform3D = slant.transform
        } else {
            view.center = CGPoint(x: rect.midX, y: rect.midY)
            view.transform = CGAffineTransform(scaleX: x, y: y)
        }
        host.view.layer.cornerRadius = inDetail ? 9 : radius / y
        // 비스듬히 선 옆 포스터는 좁고 어둡게 보인다.
        shade.alpha = x / y < 0.95 ? 0.45 : 0
    }

    func lift(by offset: CGPoint, progress: CGFloat) {
        let scale = (1 - progress * 0.3) * large.width / Self.size.width
        view.center = CGPoint(x: large.midX + offset.x, y: large.midY + offset.y)
        view.transform = CGAffineTransform(scaleX: scale, y: scale)
    }

    /// 손가락의 빠르기를 남은 거리에 견준 값. 스프링이 그 빠르기로 이어서 움직인다.
    func springVelocity(_ velocity: CGPoint, toDetail: Bool) -> CGVector {
        guard let rect = toDetail ? large : small else { return .zero }
        func ratio(_ speed: CGFloat, _ rest: CGFloat) -> CGFloat { abs(rest) < 1 ? 0 : min(12, max(-12, speed / rest)) }
        return CGVector(dx: ratio(velocity.x, rect.midX - view.center.x), dy: ratio(velocity.y, rect.midY - view.center.y))
    }

    /// 그림자는 겹치면 그동안 더 어두워지므로 바로 넘겨준다.
    func handOver() { view.layer.shadowOpacity = 0 }

    func remove(inDetail: Bool) { view.removeFromSuperview() }
}

/// 비스듬히 서서 사다리꼴로 보이는 자리에 꼭 맞게 포스터를 놓는 값.
struct Slant {
    let center: CGPoint
    let transform: CATransform3D

    /// 반듯이 서 있으면 nil.
    init?(of anchor: UIView, size: CGSize, in container: UIView) {
        let bounds = anchor.bounds
        func corner(_ x: CGFloat, _ y: CGFloat) -> CGPoint { anchor.convert(CGPoint(x: x, y: y), to: container) }
        let p = [corner(bounds.minX, bounds.minY), corner(bounds.maxX, bounds.minY), corner(bounds.maxX, bounds.maxY), corner(bounds.minX, bounds.maxY)]
        guard abs(p[0].y - p[1].y) > 1 else { return nil }
        // 네 모서리가 이 네 점에 놓이는 원근 변환을 구한다.
        let (x1, y1, x2, y2) = (p[1].x - p[2].x, p[1].y - p[2].y, p[3].x - p[2].x, p[3].y - p[2].y)
        let (sx, sy) = (p[0].x - p[1].x + p[2].x - p[3].x, p[0].y - p[1].y + p[2].y - p[3].y)
        let area = x1 * y2 - x2 * y1
        guard abs(area) > 1 else { return nil }
        let (g, h) = ((sx * y2 - x2 * sy) / area, (x1 * sy - sx * y1) / area)
        let middle = (g + h) / 2 + 1
        let across = CGPoint(x: p[1].x * (1 + g) - p[0].x, y: p[1].y * (1 + g) - p[0].y)
        let down = CGPoint(x: p[3].x * (1 + h) - p[0].x, y: p[3].y * (1 + h) - p[0].y)
        let center = CGPoint(x: ((across.x + down.x) / 2 + p[0].x) / middle, y: ((across.y + down.y) / 2 + p[0].y) / middle)
        var transform = CATransform3DIdentity
        transform.m11 = (across.x - center.x * g) / size.width / middle
        transform.m12 = (across.y - center.y * g) / size.width / middle
        transform.m14 = g / size.width / middle
        transform.m21 = (down.x - center.x * h) / size.height / middle
        transform.m22 = (down.y - center.y * h) / size.height / middle
        transform.m24 = h / size.height / middle
        self.center = center
        self.transform = transform
    }
}

/// 아래로 내려 읽던 상세 화면. 카드처럼 들려 작아지다가, 놓으면 목록의 포스터 자리로 들어가며 포스터로 바뀐다.
final class FlyingPage: FlyingCard {
    let isPage = true
    private let page: UIView
    private let home: CGPoint
    /// 화면 위에 겹쳐 두었다가 목록에 다가갈수록 드러낸다.
    private let poster: FlyingPoster
    private let radius: CGFloat
    private let mask = UIView()
    /// 뒤에 있는 목록을 덮는 어둠.
    private let dim = UIView()

    init(_ page: UIView, poster: AnyView, spots: PosterSpots, list: PosterSpot, in container: UIView) {
        self.page = page
        home = page.center
        radius = list.place.radius
        let width = page.bounds.width
        self.poster = FlyingPoster(poster, spots: spots, list: list,
                                   large: CGRect(x: page.center.x - width / 2, y: page.center.y - width * 0.75, width: width, height: width * 1.5), in: container)
        dim.frame = container.bounds
        dim.backgroundColor = .black
        container.insertSubview(dim, belowSubview: page)
        mask.backgroundColor = .black
        mask.layer.cornerCurve = .continuous
        page.mask = mask
        place(inDetail: true)
    }

    func findList() { poster.findList() }

    func place(inDetail: Bool) {
        poster.place(inDetail: inDetail)
        dim.alpha = inDetail ? 0.5 : 0
        if inDetail {
            poster.view.alpha = 0
            page.center = home
            page.transform = .identity
            mask.frame = page.bounds
            mask.layer.cornerRadius = 0
        } else if let small = poster.small {
            // 화면의 가운데를 포스터 모양으로 남긴다.
            let scale = small.width / page.bounds.width
            let height: CGFloat
            if let slant = poster.slant {
                // 기울어진 포스터 뒤로 네모난 화면이 삐져나오지 않게 함께 기울인다.
                let shrink = FlyingPoster.size.width / page.bounds.width
                height = FlyingPoster.size.height / shrink
                page.center = slant.center
                page.transform3D = CATransform3DConcat(CATransform3DMakeScale(shrink, shrink, 1), slant.transform)
            } else {
                height = small.height / scale
                move(to: CGPoint(x: small.midX, y: small.midY), scale: scale)
            }
            // 포스터 위아래로 화면이 삐져나와 보이지 않게, 작아지는 것보다 먼저 포스터 모양으로 자른다.
            UIViewPropertyAnimator(duration: 0.2, curve: .easeOut) { [self] in
                mask.frame = CGRect(x: 0, y: page.bounds.midY - height / 2, width: page.bounds.width, height: height)
                mask.layer.cornerRadius = radius / scale
            }.startAnimation()
        } else {
            page.transform = page.transform.scaledBy(x: 0.6, y: 0.6)
            page.alpha = 0
        }
    }

    func lift(by offset: CGPoint, progress: CGFloat) {
        // 시작한 데보다 왼쪽으로 되돌리면 화면은 제자리에 멈춘다.
        let offset = CGPoint(x: max(0, offset.x), y: offset.y)
        poster.lift(by: offset, progress: progress)
        move(to: CGPoint(x: home.x + offset.x, y: home.y + offset.y), scale: 1 - progress * 0.3)
        mask.layer.cornerRadius = min(1, progress * 5) * 44
        dim.alpha = 0.5 * (1 - progress)
    }

    /// 제자리로 돌아올 때 빠르기를 이어받으면 화면이 지나쳐 가장자리에 뒤 화면이 드러난다.
    func springVelocity(_ velocity: CGPoint, toDetail: Bool) -> CGVector { toDetail ? .zero : poster.springVelocity(velocity, toDetail: false) }

    func handOver() { poster.handOver() }

    func remove(inDetail: Bool) {
        poster.remove(inDetail: inDetail)
        dim.removeFromSuperview()
        // 닫힌 화면은 치워질 때까지 다시 보이지 않게 한다.
        if !inDetail { page.alpha = 0 }
        page.mask = nil
        page.center = home
        page.transform = .identity
    }

    private func move(to center: CGPoint, scale: CGFloat) {
        page.transform = CGAffineTransform(translationX: center.x - home.x, y: center.y - home.y).scaledBy(x: scale, y: scale)
    }
}

/// 홈과 상세의 넘기는 포스터 줄. 두 줄을 늘 겹쳐 옮겨, 홈의 양옆 포스터가 날아가는 가운데 포스터와 나란히 움직이며 사라지고 나타나게 한다.
final class PosterStrips {
    private let hero: UIView
    private let detail: UIView
    private let container: UIView

    init?(hero anchor: UIView?, page: UIView, in container: UIView) {
        guard let anchor, let hero = sequence(first: anchor, next: \.superview).lazy.compactMap({ $0 as? UIScrollView }).first,
              let detail = page.strip(height: FlyingPoster.size.height) else { return nil }
        self.hero = hero
        self.detail = detail
        self.container = container
    }

    /// 두 줄을 모두 상세나 홈의 줄이 놓인 자리로 옮긴다.
    func place(inDetail: Bool) {
        let goal = center(inDetail ? detail : hero)
        for strip in [hero, detail] {
            let now = center(strip)
            strip.transform = CGAffineTransform(translationX: goal.x - now.x, y: goal.y - now.y)
        }
    }

    func reset() {
        hero.transform = .identity
        detail.transform = .identity
    }

    /// center는 옮겨도 바뀌지 않는다.
    private func center(_ strip: UIView) -> CGPoint { strip.superview?.convert(strip.center, to: container) ?? .zero }
}

extension UIView {
    /// 안쪽에서 높이가 height인 스크롤 뷰.
    func strip(height: CGFloat) -> UIScrollView? {
        for view in subviews {
            if let scroll = view as? UIScrollView, abs(scroll.bounds.height - height) < 1 { return scroll }
            if let scroll = view.strip(height: height) { return scroll }
        }
        return nil
    }

    var navigationController: UINavigationController? {
        sequence(first: self as UIResponder, next: \.next).lazy.compactMap { ($0 as? UIViewController)?.navigationController }.first
    }
}
