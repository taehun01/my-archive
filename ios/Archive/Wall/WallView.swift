import ArchiveCore
import SwiftUI

/// 진열장: 한 카테고리나 전체의 기록을 포스터로 하나씩 펼쳐 보고, 찾고, 정렬한다.
struct WallView: View {
    @State var categoryId: String?
    @State var isSearching: Bool
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    let onAdd: (String?) -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots
    @State private var query = ""
    @State private var filter = RecordFilter()
    @AppStorage("wallSort") private var sort = RecordOrder.recent
    @AppStorage("wallLayout") private var layout = WallLayout.grid

    /// 목록의 맨 위.
    private static let top = "top"

    var body: some View {
        let inCategory = archive.records.inCategory(categoryId)
        let records = inCategory.filtered(by: filter).matching(query).sorted(by: sort)
        let ids = records.map(\.id)
        ScrollViewReader { scroll in
            ScrollView {
                VStack(spacing: 0) {
                    if inCategory.count > 5 || !filter.isEmpty {
                        FilterBar(filter: $filter, records: inCategory).padding(.top, 8)
                    }
                    LazyVStack(spacing: 34) {
                        // 평점순은 점수마다 묶어 한 단으로 보여 준다.
                        ForEach(records.wallGroups(by: sort), id: \.rating) { group in
                            VStack(spacing: 14) {
                                if let rating = group.rating {
                                    HStack {
                                        if rating > 0 {
                                            Stars(rating: rating, size: 17)
                                        } else {
                                            Text(rating.ratingText).font(.subheadline.weight(.semibold))
                                        }
                                        Spacer()
                                        Text("\(group.records.count)개").font(.subheadline).foregroundStyle(.secondary)
                                    }
                                    Divider()
                                }
                                LazyVGrid(columns: layout.columns, spacing: layout.spacing) {
                                    ForEach(group.records) { record in
                                        Button { onOpen(.detail(id: record.id, context: ids, origin: .wall)) } label: {
                                            WallItem(record: record, layout: layout, sort: sort, showsCategory: categoryId == nil)
                                        }
                                        .buttonStyle(PosterButtonStyle())
                                        .posterMenu([record], onDraft: onDraft)
                                    }
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                }
                .id(Self.top)
            }
            // 정해 두지 않으면, 손가락으로 상세를 닫는 동안 목록이 옮겨 갔을 때 위쪽 막대의 바탕이 빠진다.
            .scrollEdgeEffectStyle(.hard, for: .top)
            .onChange(of: [query, sort.rawValue, categoryId]) {
                // 찾거나 순서를 바꾸면 결과의 처음부터 보여 준다.
                scroll.scrollTo(Self.top, anchor: .top)
            }
            .onChange(of: filter) { scroll.scrollTo(Self.top, anchor: .top) }
            .onChange(of: spots.returning) { _, spot in
                // 상세에서 넘겨 본 작품으로 돌아갈 자리가 보이게 옮긴다.
                if let spot, spot.place == .wall { scroll.scrollTo(spot.id) }
            }
        }
        .overlay {
            if records.isEmpty { empty(isBlank: inCategory.isEmpty) }
        }
        .background(Color.room)
        .navigationTitle(categoryId.map { archive.category($0).label } ?? "모든 작품")
        .navigationSubtitle(count(records))
        .navigationBarTitleDisplayMode(.inline)
        .toolbarTitleMenu {
            Picker("카테고리", selection: $categoryId) {
                Text("모든 작품").tag(String?.none)
                ForEach(archive.categories) { Label($0.label, systemImage: $0.symbol).tag(Optional($0.id)) }
            }
        }
        .searchable(text: $query, isPresented: $isSearching, prompt: "제목, 사람, 초성")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu("보기", systemImage: "line.3.horizontal.decrease") {
                    Picker("모양", selection: $layout) {
                        ForEach(WallLayout.allCases, id: \.self) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    Picker("정렬", selection: $sort) {
                        ForEach(RecordOrder.allCases, id: \.self) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                }
            }
            DefaultToolbarItem(kind: .search, placement: .bottomBar)
            ToolbarSpacer(.fixed, placement: .bottomBar)
            ToolbarItem(placement: .bottomBar) {
                Button("작품 꽂기", systemImage: "plus") { onAdd(categoryId) }
            }
        }
    }

    @ViewBuilder
    private func empty(isBlank: Bool) -> some View {
        if isBlank {
            ContentUnavailableView {
                Label("아직 비어 있는 칸이에요", systemImage: "books.vertical")
            } actions: {
                Button("작품 꽂기") { onAdd(categoryId) }.buttonStyle(.glass)
            }
        } else if !filter.isEmpty {
            ContentUnavailableView {
                Label("고른 조건에 맞는 작품이 없어요", systemImage: "line.3.horizontal.decrease")
            } actions: {
                Button("조건 지우기") { filter = RecordFilter() }.buttonStyle(.glass)
            }
        } else {
            ContentUnavailableView("‘\(query)’ 작품은 서재에 없어요", systemImage: "magnifyingglass")
        }
    }

    private func count(_ records: [ArchiveRecord]) -> String {
        let works = records.uniqueWorks().count
        return works == records.count ? "\(works)개" : "작품 \(works) · 기록 \(records.count)"
    }
}
