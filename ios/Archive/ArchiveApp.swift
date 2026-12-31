import ArchiveCore
import Network
import SwiftUI

@main
struct ArchiveApp: App {
    private let services = Result { try Services() }
    private let notices = Notices()

    var body: some Scene {
        WindowGroup {
            Group {
                switch services {
                case .success(let services):
                    RootView(details: services.details, books: services.books)
                        .environment(services.archive)
                        .environment(services.server)
                        .environment(services.serverRecords)
                        .environment(notices)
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
    let serverRecords: ServerRecords
    let details: WorkDetails
    let books: Books

    init() throws {
        archive = try Self.openArchive()
        server = Server(baseURL: URL(string: "https://my-archive.taehun01.workers.dev")!, tokens: KeychainTokenStore())
        serverRecords = ServerRecords(archive: archive, server: server)
        details = WorkDetails(archive: archive, server: server)
        books = Books(archive: archive, server: server)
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

/// 앱을 열거나 돌아올 때, 인터넷이 이어질 때 받다가 끊긴 서버의 기록과 빠진 작품 정보, 오래된 책 정보를 받는다.
private struct RootView: View {
    let details: WorkDetails
    let books: Books
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @Environment(ServerRecords.self) private var serverRecords
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ZStack { screen }
            .animation(.default, value: archive.needsCategoryChoice)
            .tracksToday()
            .onChange(of: scenePhase, initial: true) {
                if scenePhase == .active {
                    Task { await catchUp() }
                }
            }
            .task {
                var wasOnline = true
                for await path in NWPathMonitor() {
                    let isOnline = path.status == .satisfied
                    if isOnline, !wasOnline {
                        PosterStore.shared.retry()
                        await catchUp()
                    }
                    wasOnline = isOnline
                }
            }
            // 설정에서 기록을 다 받았거나 서버에 연결하면 이어서 채운다.
            .onChange(of: serverRecords.receivedCount) { Task { await fill() } }
            .onChange(of: server.isConnected) { Task { await fill() } }
    }

    @ViewBuilder
    private var screen: some View {
        if archive.needsCategoryChoice {
            FirstCategoriesView().transition(.opacity)
        } else {
            HomeView().transition(.opacity)
        }
    }

    private func catchUp() async {
        await serverRecords.resume()
        await fill()
    }

    private func fill() async {
        await details.fillMissing()
        await books.refresh()
    }
}
