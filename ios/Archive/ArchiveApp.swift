import ArchiveCore
import Network
import SwiftUI

@main
struct ArchiveApp: App {
    private let services = Result { try Services() }

    var body: some Scene {
        WindowGroup {
            Group {
                switch services {
                case .success(let services):
                    RootView()
                        .environment(services.archive)
                        .environment(services.server)
                        .environment(services.sync)
                case .failure:
                    ContentUnavailableView("기록을 열지 못했어요", systemImage: "exclamationmark.triangle",
                                           description: Text("아이폰의 저장 공간을 확인하고 앱을 다시 열어 주세요."))
                }
            }
            .preferredColorScheme(.dark)
            .tint(.white)
        }
    }
}

/// 앱이 켜져 있는 동안 하나씩만 두는 것들.
private struct Services {
    let archive: Archive
    let server: Server
    let sync: Sync

    init() throws {
        archive = try Self.openArchive()
        server = Server(baseURL: URL(string: "https://my-archive.taehun01.workers.dev")!, tokens: KeychainTokenStore())
        sync = Sync(archive: archive, server: server)
    }

    private static func openArchive() throws -> Archive {
        #if DEBUG
        // 시뮬레이터에서 화면을 볼 때 '-samples'를 붙여 실행하면 저장하지 않는 예시 기록으로 연다.
        if ProcessInfo.processInfo.arguments.contains("-samples") {
            return try SampleRecords.makeArchive()
        }
        #endif
        try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        return try Archive(path: URL.applicationSupportDirectory.appending(path: "archive.sqlite").path(percentEncoded: false))
    }
}

/// 앱을 열거나 돌아올 때, 인터넷이 이어질 때 기록을 맞춘다.
private struct RootView: View {
    @Environment(Sync.self) private var sync
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        HomeView()
            .onChange(of: scenePhase, initial: true) {
                if scenePhase == .active {
                    Task { await sync.run() }
                }
            }
            .task {
                var wasOnline = true
                for await path in NWPathMonitor() {
                    let isOnline = path.status == .satisfied
                    if isOnline, !wasOnline {
                        await sync.run()
                    }
                    wasOnline = isOnline
                }
            }
    }
}
