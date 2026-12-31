import SwiftUI
import UIKit

/// 포스터가 놓인 자리. 화면이 바뀔 때 어디서 어디로 날아갈지 찾는다.
struct PosterSpot: Hashable {
    enum Place {
        case hero, watching, shelf, wall, wallWatching, detail
        /// 리캡의 표지, 달력, 별점이 높은 작품, 남긴 말, 모든 작품. 같은 작품이 여러 곳에 놓여 따로 둔다.
        case recapCover, recapSlot, recapBest, recapWords, recapAll

        var radius: CGFloat {
            switch self {
            case .hero, .detail, .recapCover: 9
            case .recapSlot: 4
            default: 6
            }
        }

        var isInRecap: Bool {
            switch self {
            case .recapCover, .recapSlot, .recapBest, .recapWords, .recapAll: true
            default: false
            }
        }
    }

    let place: Place
    let id: String
}

/// 지금 화면에 있는 포스터의 자리와, 날아가는 동안 숨길 자리.
@Observable
final class PosterSpots {
    var hidden: Set<PosterSpot> = []
    /// 상세를 닫는 동안 돌아갈 자리. 상세에서 다른 작품으로 넘겼어도 돌아갈 곳이 있게, 목록이 이 작품이 보이도록 옮겨 간다.
    var returning: PosterSpot?
    @ObservationIgnored private var views: [PosterSpot: Weak] = [:]

    private struct Weak {
        weak var view: UIView?
    }

    subscript(spot: PosterSpot) -> UIView? { views[spot]?.view }

    /// 상세에서 지금 가운데에 있는 작품.
    var opened: PosterSpot? {
        views.first { $0.key.place == .detail && $0.value.view?.window != nil }?.key
    }

    /// 리캡 표지에서 이 자리를 일부 가리고 앞에 선 작품의 자리. 가운데 작품이 가장 넓게 보인다.
    func front(of spot: PosterSpot) -> PosterSpot? {
        guard spot.place == .recapCover else { return nil }
        let covers = views.compactMap { key, value -> (spot: PosterSpot, width: CGFloat)? in
            guard key.place == .recapCover, let view = value.view, view.window != nil else { return nil }
            return (key, view.convert(view.bounds, to: nil).width)
        }
        let front = covers.max { $0.width < $1.width }?.spot
        return front == spot ? nil : front
    }

    fileprivate func move(_ view: UIView, from old: PosterSpot?, to new: PosterSpot?) {
        if let old, views[old]?.view == nil || views[old]?.view === view { views[old] = nil }
        if let new { views[new] = Weak(view: view) }
    }
}

extension View {
    /// 이 포스터의 자리를 알리고, 날아가는 동안 숨긴다.
    func posterSpot(_ place: PosterSpot.Place, _ id: String) -> some View {
        modifier(PosterSpotModifier(spot: PosterSpot(place: place, id: id)))
    }
}

private struct PosterSpotModifier: ViewModifier {
    let spot: PosterSpot
    @Environment(PosterSpots.self) private var spots

    func body(content: Content) -> some View {
        content
            .opacity(spots.hidden.contains(spot) ? 0 : 1)
            .background {
                // 상세의 포스터는 처음 열릴 때 아직 놓이지 않았을 수 있어 바깥 틀이 자리를 알린다.
                if spot.place != .detail { PosterAnchor(spot: spot) }
            }
    }
}

/// 자리를 재는 투명한 뷰.
struct PosterAnchor: UIViewRepresentable {
    let spot: PosterSpot
    @Environment(PosterSpots.self) private var spots

    final class Coordinator {
        var spot: PosterSpot?
        var spots: PosterSpots?
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        return view
    }

    func updateUIView(_ view: UIView, context: Context) {
        guard context.coordinator.spot != spot else { return }
        spots.move(view, from: context.coordinator.spot, to: spot)
        context.coordinator.spot = spot
        context.coordinator.spots = spots
    }

    static func dismantleUIView(_ view: UIView, coordinator: Coordinator) {
        coordinator.spots?.move(view, from: coordinator.spot, to: nil)
    }
}
