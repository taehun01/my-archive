import ArchiveCore
import SwiftUI

/// 진열장: 한 카테고리나 전체의 기록을 포스터로 하나씩 펼쳐 보고, 찾고, 정렬한다. 가장 최근에 본 작품의 빛이 위에서 번진다.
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
    @State private var flip = Flip()
    @Environment(\.today) private var today
    @Environment(\.dismiss) private var dismiss
    @AppStorage("wallSort") private var sort = RecordOrder.recent
    @AppStorage("wallLayout") private var layout = WallLayout.grid

    /// 격자의 칸. 기록만으로 구분하면, 정렬이나 별점을 바꿔 다른 단으로 옮긴 칸이 예전 모습으로 남는다.
    private struct Cell: Hashable {
        let heading: WallGroup.Heading
        let id: ArchiveRecord.ID
    }

    /// 목록의 맨 위.
    private static let top = "top"
    /// 기록이 이보다 많아야 골라 보기와 해마다 나눈 단을 보여 준다.
    private static let few = 5

    var body: some View {
        let inCategory = archive.records.inCategory(categoryId)
        let records = inCategory.filtered(by: filter).matching(query).sorted(by: sort)
        let ids = records.map(\.id)
        let groups = records.wallGroups(by: sort, splitsYears: query.isEmpty && inCategory.count > Self.few)
        let summary = WallSummary(inCategory, today: today)
        let isPicked = !filter.isEmpty || !query.isEmpty
        let light = Array(inCategory.sorted(by: .recent).prefix(1))
        ScrollViewReader { scroll in
            ScrollView {
                VStack(spacing: 0) {
                    if query.isEmpty, !isSearching, !inCategory.isEmpty {
                        WallSummaryView(summary: summary).padding(.top, 6).padding(.bottom, 14)
                        if !isPicked {
                            WatchingSection(categoryId: categoryId, place: .wallWatching, onOpen: onOpen, onDraft: onDraft).padding(.top, 8).padding(.bottom, 14)
                        }
                    }
                    if inCategory.count > Self.few || !filter.isEmpty {
                        FilterBar(filter: $filter, records: inCategory).padding(.top, 8)
                    }
                    // 단마다 격자를 따로 두면 아직 그리지 않은 단의 작품으로 옮겨 갈 수 없어, 격자 하나를 단으로 나눈다.
                    LazyVGrid(columns: layout.columns, spacing: layout.spacing) {
                        ForEach(groups, id: \.heading) { group in
                            Section {
                                ForEach(group.records.map { (cell: Cell(heading: group.heading, id: $0.id), record: $0) }, id: \.cell) { _, record in
                                    Button { onOpen(.detail(id: record.id, context: ids, origin: .wall)) } label: {
                                        WallItem(record: record, layout: layout, sort: sort, showsCategory: categoryId == nil, omitsYear: group.heading.isYear)
                                    }
                                    .buttonStyle(PosterButtonStyle())
                                    .posterMenu([record], onDraft: onDraft)
                                }
                            } header: {
                                if group.heading != .all {
                                    WallHeading(group: group, showsCount: groups.count > 1).padding(.top, group.records.first?.id == ids.first ? 4 : 18)
                                }
                            }
                        }
                    }
                    // 이어 쓰면 두 목록에 함께 있는 작품의 자리에 머물러, 맨 위로 옮겨 가지 못할 때가 있다.
                    .id([categoryId, sort.rawValue, query])
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    if records.hasYes24Books {
                        WorkCredit(source: .yes24).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20).padding(.vertical, 12)
                    }
                }
                .background(alignment: .top) { PosterGlow(records: light, current: light.first?.id, flip: flip) }
                .id(Self.top)
            }
            // 홈의 '내 서재' 아래와 같은 글. 스크롤해도 제목 바로 아래에 남는다.
            .safeAreaBar(edge: .top, alignment: .leading, spacing: 0) {
                Text(subtitle(works: summary.works, picked: isPicked ? records.uniqueWorks().count : nil))
                    .font(.subheadline)
                    .foregroundStyle(Color.inkOnGlow)
                    .padding(.horizontal, 17)
                    .padding(.bottom, 14)
            }
            .scrollEdgeEffectStyle(.soft, for: .top)
            .onChange(of: [query, sort.rawValue, categoryId]) {
                // 찾거나 순서를 바꾸면 결과의 처음부터 보여 준다.
                scroll.scrollTo(Self.top, anchor: .top)
            }
            .onChange(of: filter) { scroll.scrollTo(Self.top, anchor: .top) }
            .onChange(of: spots.returning) { _, spot in
                // 상세에서 넘겨 본 작품으로 돌아갈 자리가 보이게 옮긴다.
                if let spot, spot.place == .wall, let group = groups.first(where: { $0.records.contains { $0.id == spot.id } }) {
                    scroll.scrollTo(Cell(heading: group.heading, id: spot.id))
                }
            }
        }
        .overlay {
            if records.isEmpty { empty(isBlank: inCategory.isEmpty) }
        }
        .background(Color.room)
        .background { SwipeBack() }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(removing: .title)
        .navigationBarBackButtonHidden()
        .accessibilityAction(.escape) { dismiss() }
        .searchable(text: $query, isPresented: $isSearching, prompt: "제목, 사람, 초성")
        .toolbar {
            // 홈의 '내 서재'처럼 제목을 왼쪽에 크게 놓는다. 누르면 다른 카테고리로 옮겨 간다.
            ToolbarItem(placement: .topBarLeading) {
                Menu {
                    // 뒤로 버튼을 두지 않으므로, 화면 끝을 미는 손짓을 몰라도 나갈 수 있게 한다.
                    Button("홈으로", systemImage: "house") { dismiss() }
                    Picker("카테고리", selection: $categoryId) {
                        Label("모든 작품", systemImage: "square.stack").tag(String?.none)
                        ForEach(archive.categories) { Label($0.label, systemImage: $0.symbol).tag(Optional($0.id)) }
                    }
                } label: {
                    AtMost(width: 280) {
                        HStack(spacing: 6) {
                            Text(title).font(.largeTitle.bold()).lineLimit(1).minimumScaleFactor(0.5)
                            Image(systemName: "chevron.down").font(.footnote.bold()).foregroundStyle(Color.inkOnGlow)
                        }
                    }
                    // 버튼에 붙는 여백을 덜어 홈의 '내 서재'와 같은 자리에서 시작하게 한다.
                    .padding(.horizontal, -10)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(title), 카테고리 바꾸기")
                .accessibilityAddTraits(.isHeader)
            }
            .sharedBackgroundVisibility(.hidden)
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
                Label("첫 작품을 꽂아 보세요", systemImage: "books.vertical")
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

    /// 제목 아래에 적는 말. picked는 찾거나 골라 보는 동안의 작품 수.
    private func subtitle(works: Int, picked: Int?) -> String {
        guard let picked else { return works == 0 ? "아직 비어 있는 칸이에요" : "작품 \(works.formatted())개를 꽂아 두었어요" }
        if let status = filter.status { return RecordFields.statusMessage(status, categoryId, count: picked) }
        return picked == 0 ? "맞는 작품이 없어요" : "작품 \(picked.formatted())개를 골랐어요"
    }

    private var title: String { categoryId.map { archive.category($0).label } ?? "모든 작품" }
}

/// 내용의 원래 크기로 놓되 정한 너비를 넘으면 그 안에 줄인다. 막대는 제목에 좁은 자리를 주므로, 짧은 이름까지 줄지 않게 한다.
private struct AtMost: Layout {
    let width: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let content = subviews.first else { return .zero }
        return content.sizeThatFits(ProposedViewSize(width: min(content.sizeThatFits(.unspecified).width, width), height: nil))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}
