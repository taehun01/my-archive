import ArchiveCore
import SwiftUI

/// 보고 싶은 작품을 모두 펼쳐 보고, 카테고리로 골라 본다.
struct WishListView: View {
    let onOpen: (ArchiveRecord) -> Void
    let onDraft: (RecordDraft) -> Void
    let onAdd: (String?) -> Void
    @Environment(Archive.self) private var archive
    @State private var categoryId: String?

    var body: some View {
        let wishes = archive.wishes.inCategory(categoryId)
        ScrollView {
            LazyVGrid(columns: WallLayout.grid.columns, spacing: WallLayout.grid.spacing) {
                ForEach(wishes) { wish in
                    Button { onOpen(wish) } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            RecordPoster(record: wish, width: 120).padding(.bottom, 3)
                            Text(wish.title).font(.footnote.bold()).lineLimit(1)
                            Text([categoryId == nil ? archive.category(wish.categoryId).label : nil, wish.movie?.releaseYear].compactMap(\.self).joined(separator: " · "))
                                .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(PosterButtonStyle())
                    .wishMenu(wish, onDraft: onDraft)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            if wishes.hasYes24Books {
                WorkCredit(source: .yes24).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20).padding(.vertical, 12)
            }
        }
        .overlay {
            if wishes.isEmpty {
                ContentUnavailableView {
                    Label("담아 둔 작품이 없어요", systemImage: "bookmark")
                } actions: {
                    Button("작품 담기") { onAdd(categoryId) }.buttonStyle(.glass)
                }
            }
        }
        .background(Color.room)
        .navigationTitle("보고 싶은 작품")
        .navigationSubtitle(categoryId.map { "\(archive.category($0).label) \(wishes.count)개" } ?? "\(wishes.count)개")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu("카테고리", systemImage: "line.3.horizontal.decrease") {
                    Picker("카테고리", selection: $categoryId) {
                        Text("모든 작품").tag(String?.none)
                        ForEach(archive.categories) { Label($0.label, systemImage: $0.symbol).tag(Optional($0.id)) }
                    }
                }
            }
            ToolbarSpacer(.flexible, placement: .bottomBar)
            ToolbarItem(placement: .bottomBar) {
                Button("작품 담기", systemImage: "plus") { onAdd(categoryId) }
            }
        }
    }
}
