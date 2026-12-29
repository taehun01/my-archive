import ArchiveCore
import SwiftUI

extension EnvironmentValues {
    /// 오늘 날짜(YYYY-MM-DD). '3일 전'처럼 오늘에 따라 달라지는 글자는 이 값을 읽어, 앱을 켜 둔 채 날이 바뀌어도 맞게 한다.
    @Entry var today = CalendarDate.today()
}

extension View {
    /// 날이나 시간대가 바뀌면 안쪽 화면의 today를 고친다.
    func tracksToday() -> some View { modifier(TodayTracker()) }
}

private struct TodayTracker: ViewModifier {
    @State private var today = CalendarDate.today()
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .environment(\.today, today)
            .onChange(of: scenePhase) { today = CalendarDate.today() }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in today = CalendarDate.today() }
    }
}
