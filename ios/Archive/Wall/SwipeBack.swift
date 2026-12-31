import SwiftUI
import UIKit

/// 뒤로 버튼을 감춘 화면에서도 옆으로 밀어 돌아가게 한다. 버튼을 감추면 iOS가 이 손짓까지 끄므로,
/// 화면이 보이는 동안에만 손짓을 시작할지를 대신 정하고 떠날 때 돌려놓는다. 상세에서는 `BackPan`이 맡는다.
struct SwipeBack: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Controller { Controller() }
    func updateUIViewController(_ controller: Controller, context: Context) {}

    final class Controller: UIViewController {
        private var starters: [SwipeStarter] = []

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            guard starters.isEmpty, let navigation = navigationController else { return }
            // 화면 끝에서 미는 손짓과 화면 가운데에서 미는 손짓.
            starters = [navigation.interactivePopGestureRecognizer, navigation.interactiveContentPopGestureRecognizer]
                .compactMap(\.self).map { SwipeStarter($0, navigation) }
        }

        override func viewDidDisappear(_ animated: Bool) {
            super.viewDidDisappear(animated)
            starters.forEach { $0.giveBack() }
            starters = []
        }
    }
}

/// 손짓 하나의 delegate. 시작할지와 스크롤보다 먼저 가릴지를 정한다.
private final class SwipeStarter: NSObject, UIGestureRecognizerDelegate {
    private let gesture: UIGestureRecognizer
    private weak var navigation: UINavigationController?
    private weak var base: (any UIGestureRecognizerDelegate)?

    init(_ gesture: UIGestureRecognizer, _ navigation: UINavigationController) {
        self.gesture = gesture
        self.navigation = navigation
        base = gesture.delegate
        super.init()
        gesture.delegate = self
    }

    func giveBack() {
        if gesture.delegate === self { gesture.delegate = base }
    }

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
        // 홈에서 시작하거나 화면이 바뀌는 중에 시작하면 화면이 멈춘다.
        guard let navigation, navigation.viewControllers.count > 1, navigation.transitionCoordinator == nil else { return false }
        return gesture !== navigation.interactiveContentPopGestureRecognizer || !startsInRow(gesture)
    }

    /// 가운데에서 미는 손짓인지 가려질 때까지 스크롤을 기다리게 한다.
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        gesture === navigation?.interactiveContentPopGestureRecognizer && other is UIPanGestureRecognizer && other.view is UIScrollView
    }

    /// 옆으로 넘기는 줄(보는 중, 골라 보기) 위에서 시작했는지.
    private func startsInRow(_ pan: UIGestureRecognizer) -> Bool {
        var view = pan.view?.hitTest(pan.location(in: pan.view), with: nil)
        while let current = view {
            if let scroll = current as? UIScrollView {
                let margins = scroll.adjustedContentInset
                if scroll.contentSize.width + margins.left + margins.right > scroll.bounds.width + 1 { return true }
            }
            view = current.superview
        }
        return false
    }
}
