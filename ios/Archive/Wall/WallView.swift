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
    @Environment(\.today) private var today
    @State private var query = ""
    @AppStorage("wallSort") private var sort = RecordOrder.recent
    @AppStorage("isWallLarge") private var isLarge = false

    var body: some View {
        let inCategory = archive.records.inCategory(categoryId)
        let records = inCategory.matching(query).sorted(by: sort)
        let ids = records.map(\.id)
        ScrollViewReader { scroll in
            ScrollView {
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
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: isLarge ? 150 : 100), spacing: isLarge ? 18 : 12, alignment: .top)], spacing: isLarge ? 26 : 16) {
                                ForEach(group.records) { record in
                                    Button { onOpen(.detail(id: record.id, context: ids, origin: .wall)) } label: { item(record) }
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
            // 정해 두지 않으면, 손가락으로 상세를 닫는 동안 목록이 옮겨 갔을 때 위쪽 막대의 바탕이 빠진다.
            .scrollEdgeEffectStyle(.hard, for: .top)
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
                    Picker("정렬", selection: $sort) {
                        Label("최근순", systemImage: "calendar").tag(RecordOrder.recent)
                        Label("평점순", systemImage: "star").tag(RecordOrder.rating)
                    }
                    Toggle("크게 보기", systemImage: "square.grid.2x2", isOn: $isLarge)
                }
            }
            DefaultToolbarItem(kind: .search, placement: .bottomBar)
            ToolbarSpacer(.fixed, placement: .bottomBar)
            ToolbarItem(placement: .bottomBar) {
                Button("작품 꽂기", systemImage: "plus") { onAdd(categoryId) }
            }
        }
    }

    private func item(_ record: ArchiveRecord) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            RecordPoster(record: record, width: isLarge ? 180 : 120)
                .posterSpot(.wall, record.id)
                .shadow(color: .black.opacity(0.35), radius: 6, y: 5)
                .padding(.bottom, 3)
            if isLarge {
                Text(record.title).font(.subheadline.bold()).lineLimit(2)
            }
            if let season = record.notes?.season {
                Text(season).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            }
            if isLarge, let date = record.watchedDate {
                Text([record.statusNote, CalendarDate.format(date, today: today)].compactMap(\.self).joined(separator: " · "))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if sort == .recent {
                Stars(rating: record.rating, size: 11)
            }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([record.title, record.notes?.season, record.rating.ratingText].compactMap(\.self).joined(separator: ", "))
    }

    @ViewBuilder
    private func empty(isBlank: Bool) -> some View {
        if isBlank {
            ContentUnavailableView {
                Label("아직 비어 있는 칸이에요", systemImage: "books.vertical")
            } actions: {
                Button("작품 꽂기") { onAdd(categoryId) }.buttonStyle(.glass)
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
