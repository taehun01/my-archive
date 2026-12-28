import ArchiveCore
import SwiftUI

/// 진열장: 한 카테고리나 전체의 기록을 포스터로 하나씩 펼쳐 보고, 찾고, 정렬한다.
struct WallView: View {
    @State var categoryId: String?
    @State var isSearching: Bool
    let namespace: Namespace.ID
    let onOpen: (Route) -> Void
    let onAdd: (String?) -> Void
    @Environment(Archive.self) private var archive
    @State private var query = ""
    @AppStorage("wallSort") private var sort = RecordOrder.recent
    @AppStorage("isWallLarge") private var isLarge = false

    var body: some View {
        let inCategory = archive.records.filter { categoryId == nil || $0.categoryId == categoryId }
        let key = query.searchKey
        let records = inCategory.filter { key.isEmpty || ($0.title + ($0.notes?.season ?? "")).searchKey.contains(key) }.sorted(by: sort)
        let ids = records.map(\.id)
        ScrollView {
            LazyVStack(spacing: 34) {
                // 평점순은 점수마다 묶어 한 단으로 보여 준다.
                ForEach(groups(records), id: \.rating) { group in
                    VStack(spacing: 14) {
                        if sort == .rating {
                            HStack {
                                Stars(rating: group.rating, size: 17)
                                Spacer()
                                Text("\(group.records.count)개").font(.subheadline).foregroundStyle(.secondary)
                            }
                            Divider()
                        }
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: isLarge ? 150 : 100), spacing: isLarge ? 18 : 12, alignment: .top)], spacing: isLarge ? 26 : 16) {
                            ForEach(group.records) { record in
                                Button { onOpen(.detail(id: record.id, context: ids, origin: .wall)) } label: { item(record) }
                                    .buttonStyle(PosterButtonStyle())
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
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
        .searchable(text: $query, isPresented: $isSearching, prompt: "서재에서 찾기")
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
                .matchedTransitionSource(id: Route.Origin.wall.source(record.id), in: namespace) { $0.clipShape(.rect(cornerRadius: 6)) }
                .shadow(color: .black.opacity(0.35), radius: 6, y: 5)
                .padding(.bottom, 3)
            if isLarge {
                Text(record.title).font(.subheadline.bold()).lineLimit(2)
            }
            if let season = record.notes?.season {
                Text(season).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            }
            if isLarge, let date = record.watchedDate {
                Text([record.statusNote, CalendarDate.format(date)].compactMap(\.self).joined(separator: " · "))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if sort == .recent {
                Stars(rating: record.rating, size: 11)
            }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([record.title, record.notes?.season, "\(record.rating.formatted())점"].compactMap(\.self).joined(separator: ", "))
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

    private func groups(_ records: [ArchiveRecord]) -> [(rating: Double, records: [ArchiveRecord])] {
        guard sort == .rating else { return records.isEmpty ? [] : [(-1, records)] }
        return Dictionary(grouping: records, by: \.rating).sorted { $0.key > $1.key }.map { ($0.key, $0.value) }
    }

    private func count(_ records: [ArchiveRecord]) -> String {
        let works = records.uniqueWorks().count
        return works == records.count ? "\(works)개" : "작품 \(works) · 기록 \(records.count)"
    }
}
