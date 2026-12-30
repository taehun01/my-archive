import SwiftUI

/// 저장하거나 지운 뒤 화면 아래에 잠깐 뜨는 알림. 지운 것은 여기에서 바로 되돌린다.
@Observable
final class Notices {
    struct Notice: Identifiable {
        let id = UUID()
        let text: String
        let symbol: String
        let undo: (() throws -> Void)?
    }

    fileprivate(set) var current: Notice?

    /// 앞의 알림이 떠 있으면 바꾼다.
    func show(_ text: String, symbol: String = "checkmark", undo: (() throws -> Void)? = nil) {
        current = Notice(text: text, symbol: symbol, undo: undo)
    }
}

extension View {
    /// 알림을 이 화면 위에 띄운다.
    func showsNotices() -> some View { modifier(NoticeOverlay()) }
}

private struct NoticeOverlay: ViewModifier {
    @Environment(Notices.self) private var notices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) {
                if let notice = notices.current {
                    banner(notice)
                        .id(notice.id)
                        .padding(.horizontal, 20)
                        // 아래쪽 막대의 버튼을 가리지 않는다.
                        .padding(.bottom, 64)
                        .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.spring(duration: 0.4, bounce: 0.2), value: notices.current?.id)
            .task(id: notices.current?.id) {
                guard let notice = notices.current else { return }
                AccessibilityNotification.Announcement(notice.text).post()
                // VoiceOver로는 되돌리기 버튼까지 가는 데 시간이 더 걸린다.
                try? await Task.sleep(for: .seconds(notice.undo == nil ? 2.5 : UIAccessibility.isVoiceOverRunning ? 20 : 6))
                if !Task.isCancelled { notices.current = nil }
            }
    }

    private func banner(_ notice: Notices.Notice) -> some View {
        HStack(spacing: 14) {
            Label(notice.text, systemImage: notice.symbol)
                .labelIconToTitleSpacing(8)
                .lineLimit(2)
            if let undo = notice.undo {
                Button("되돌리기") {
                    do {
                        try undo()
                        notices.current = nil
                    } catch {
                        notices.show("되돌리지 못했어요", symbol: "exclamationmark.triangle")
                    }
                }
                .fontWeight(.bold)
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
        }
        .font(.subheadline.weight(.semibold))
        .buttonStyle(.plain)
        .padding(.horizontal, 20)
        .frame(minHeight: 48)
        .glassEffect(.regular, in: .capsule)
    }
}
