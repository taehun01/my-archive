import ArchiveCore
import SwiftUI

/// 서재 홈: 새로 꽂은 작품을 크게 넘겨 보고, 카테고리마다 한 칸씩 선반이 이어진다. 시즌이나 다시 본 기록은 작품 하나로 묶는다.
struct HomeView: View {
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var path: [Route] = []
    @State private var flight = PosterFlight()
    @State private var draft: RecordDraft?
    @State private var isSettingsOpen = false

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    if archive.unreadableCount > 0 {
                        Label("읽지 못한 기록이 \(archive.unreadableCount)개 있어요. 지우지 않고 그대로 두었어요.", systemImage: "exclamationmark.triangle")
                            .font(.subheadline)
                            .padding(.horizontal, 20)
                    }
                    if archive.records.isEmpty {
                        EmptyLibrary(onAdd: { add() }, onConnect: { isSettingsOpen = true })
                    } else {
                        HeroSection(onOpen: open, onDraft: { draft = $0 })
                    }
                    ForEach(archive.categories) { category in
                        ShelfView(category: category, onOpen: open, onDraft: { draft = $0 }, onAdd: { add(category.id) })
                    }
                }
                .padding(.bottom, 24)
            }
            .background(Color.room)
            .scrollEdgeEffectStyle(.soft, for: .top)
            .navigationTitle("내 서재")
            .navigationSubtitle(subtitle)
            .toolbar {
                if !archive.records.isEmpty {
                    // 번지는 빛 위에서도 읽히게 기본 부제보다 밝게 그린다.
                    ToolbarItem(placement: .largeSubtitle) {
                        Text(subtitle).font(.subheadline).foregroundStyle(Color.inkOnGlow)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("서재에서 찾기", systemImage: "magnifyingglass") { path.append(.wall(categoryId: nil, isSearching: true)) }
                    Button("설정", systemImage: "gearshape") { isSettingsOpen = true }
                }
                ToolbarSpacer(.flexible, placement: .bottomBar)
                ToolbarItem(placement: .bottomBar) {
                    Button("작품 꽂기", systemImage: "plus") { add() }
                }
            }
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .wall(let categoryId, let isSearching):
                    WallView(categoryId: categoryId, isSearching: isSearching, onOpen: open, onDraft: { draft = $0 }, onAdd: { add($0) })
                case .detail(let id, let context, _):
                    DetailView(id: id, context: context)
                }
            }
        }
        .environment(flight.spots)
        .sheet(item: $draft) { EntrySheet(draft: $0) }
        .sheet(isPresented: $isSettingsOpen) { SettingsView() }
    }

    private var subtitle: String {
        archive.records.isEmpty ? "아직 비어 있는 서재예요" : "작품 \(archive.records.uniqueWorks().count.formatted())개를 꽂아 두었어요"
    }

    private func open(_ route: Route) {
        if case .detail(let id, _, let origin) = route {
            flight.poster = { [archive, server] id in
                archive.find(id).map { AnyView(RecordPoster(record: $0, width: 256, radius: 0).environment(archive).environment(server)) }
            }
            flight.prepare(from: PosterSpot(place: origin, id: id))
        }
        path.append(route)
    }

    private func add(_ categoryId: String? = nil) {
        draft = RecordDraft(categoryId: categoryId ?? archive.categories[0].id)
    }
}

private struct EmptyLibrary: View {
    let onAdd: () -> Void
    let onConnect: () -> Void
    @Environment(Sync.self) private var sync

    var body: some View {
        ContentUnavailableView {
            Label("첫 작품을 꽂아 보세요", systemImage: "books.vertical")
        } description: {
            if !sync.isConnected {
                Text("PC에서 쓰던 기록이 있으면 설정에서 기기를 연결해 주세요.")
            }
        } actions: {
            Button("작품 꽂기", action: onAdd).buttonStyle(.glassProminent).foregroundStyle(.black)
            if !sync.isConnected {
                Button("기기 연결", action: onConnect).buttonStyle(.glass)
            }
        }
        .frame(minHeight: 360)
    }
}
