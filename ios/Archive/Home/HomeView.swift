import ArchiveCore
import SwiftUI

/// 서재 홈: 큰 포스터를 넘겨 보고, 보는 중인 작품, 카테고리마다 한 칸씩 이어진 선반, 보고 싶은 작품을 지나 이달과 올해의 리캡에 닿는다. 이 칸들의 순서는 설정에서 바꾼다. 시즌이나 다시 본 기록은 작품 하나로 묶는다.
struct HomeView: View {
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var path: [Route] = []
    @State private var flight = PosterFlight()
    @State private var draft: RecordDraft?
    @State private var isSettingsOpen = false
    /// 펼쳐 보는 보고 싶은 작품과, 보고 싶은 작품을 찾는 시트.
    @State private var wish: ArchiveRecord?
    @State private var wishSearch: RecordDraft?
    @AppStorage(SettingKey.lastCategory) private var lastCategory = ""
    @AppStorage(SettingKey.homeOrder) private var order = ""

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
                        EmptyLibrary(onAdd: { add() }, onImport: { isSettingsOpen = true })
                    } else {
                        HeroSection(isFront: path.isEmpty, onOpen: open, onDraft: { draft = $0 })
                    }
                    ForEach(archive.categories.homeSections(order: order)) { section in
                        switch section {
                        case .watching:
                            WatchingSection(onOpen: open, onDraft: { draft = $0 })
                        case .wishes:
                            WishSection(onOpenAll: { path.append(.wishes) }, onOpen: { wish = $0 }, onDraft: { draft = $0 }, onAdd: { addWish() })
                        case .shelf(let category):
                            ShelfView(category: category, onOpen: open, onDraft: { draft = $0 }, onAdd: { add(category.id) })
                        case .recap:
                            RecapCards(onOpen: open)
                        }
                    }
                }
                .padding(.bottom, 24)
            }
            // 기본 부제는 번지는 빛 위에서 흐려서 직접 그린다. 스크롤해도 제목 바로 아래에 남는다.
            .safeAreaBar(edge: .top, alignment: .leading, spacing: 0) {
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(Color.inkOnGlow)
                    .padding(.horizontal, 17)
                    .padding(.bottom, 14)
            }
            .background(Color.room)
            .scrollEdgeEffectStyle(.soft, for: .top)
            .navigationTitle("내 서재")
            .toolbarTitleDisplayMode(.inline)
            .toolbar(removing: .title)
            .toolbar {
                // 기본 큰 제목은 버튼 아래 줄로 내려가고, 상세에서 끌어 돌아올 때 뒤로 버튼과 겹쳐서 직접 놓는다.
                ToolbarItem(placement: .topBarLeading) {
                    Text("내 서재").font(.largeTitle.bold()).fixedSize().accessibilityAddTraits(.isHeader)
                }
                .sharedBackgroundVisibility(.hidden)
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
                case .wishes:
                    WishListView(onOpen: { wish = $0 }, onDraft: { draft = $0 }, onAdd: addWish)
                case .recap(let period):
                    RecapView(period: period, onOpen: open, onDraft: { draft = $0 })
                }
            }
        }
        .showsNotices()
        .environment(flight.spots)
        .sheet(item: $wish) { WishView(wish: $0) }
        .sheet(item: $wishSearch) { WishSearchSheet(draft: $0) }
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
        draft = RecordDraft(categoryId: categoryId ?? defaultCategory)
    }

    private func addWish(_ categoryId: String? = nil) {
        wishSearch = RecordDraft(categoryId: categoryId ?? defaultCategory)
    }

    /// 마지막에 꽂은 카테고리. 지워졌거나 꽂은 적이 없으면 첫 카테고리.
    private var defaultCategory: String {
        (archive.categories.first { $0.id == lastCategory } ?? archive.categories[0]).id
    }
}

private struct EmptyLibrary: View {
    let onAdd: () -> Void
    let onImport: () -> Void
    @Environment(ServerRecords.self) private var serverRecords

    var body: some View {
        ContentUnavailableView {
            Label("첫 작품을 꽂아 보세요", systemImage: "books.vertical")
        } description: {
            if serverRecords.status == .receiving {
                Text("서버에서 기록을 받고 있어요.")
            } else {
                Text("쓰던 기록이 있으면 설정에서 파일이나 서버로 가져올 수 있어요.")
            }
        } actions: {
            Button("작품 꽂기", action: onAdd).buttonStyle(.glassProminent).foregroundStyle(.black)
            Button("기록 가져오기", action: onImport).buttonStyle(.glass)
        }
        .frame(minHeight: 360)
    }
}
