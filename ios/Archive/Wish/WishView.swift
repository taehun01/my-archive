import ArchiveCore
import SwiftUI

/// 담아 둔 작품 하나: 어떤 작품인지 읽어 보고, 봤으면 바로 기록한다.
struct WishView: View {
    let wish: ArchiveRecord
    @Environment(Archive.self) private var archive
    @Environment(Notices.self) private var notices
    @Environment(\.dismiss) private var dismiss
    @Environment(\.today) private var today
    @State private var draft: RecordDraft?

    var body: some View {
        // 작품 정보를 받으면 새로 저장한 것을 보여 준다.
        let wish = archive.wishes.first { $0.id == wish.id } ?? wish
        NavigationStack {
            ScrollView {
                VStack(spacing: 24) {
                    RecordPoster(record: wish, width: 168, radius: 9)
                        .frame(width: 168)
                        .background { PosterShadow() }
                    VStack(spacing: 6) {
                        Text([archive.category(wish.categoryId).label, wish.movie?.releaseYear].compactMap(\.self).joined(separator: " · "))
                            .font(.subheadline)
                            .foregroundStyle(Color.inkOnGlow)
                        Text(wish.title).font(.title2.bold())
                        if let added {
                            Text("\(CalendarDate.formatAgo(added, today: today)) 담았어요").font(.subheadline).foregroundStyle(Color.inkOnGlow)
                        }
                    }
                    .multilineTextAlignment(.center)
                    Button { draft = RecordDraft(wish: wish) } label: {
                        Label("기록하기", systemImage: "plus").font(.headline).frame(maxWidth: .infinity, minHeight: 32)
                    }
                    .buttonStyle(.glassProminent)
                    .foregroundStyle(.black)
                    WorkInfoView(record: wish).frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.horizontal, 24)
                .padding(.top, 8)
                .padding(.bottom, 40)
            }
            .background(Color.room)
            .navigationTitle("보고 싶은 작품")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("담은 작품에서 빼기", systemImage: "bookmark.slash") {
                        archive.dropWish(wish, notices: notices)
                        dismiss()
                    }
                }
            }
        }
        // 기록하고 나면 더 볼 것이 없으므로 함께 닫는다.
        .sheet(item: $draft, onDismiss: { if !archive.wishes.contains(where: { $0.id == wish.id }) { dismiss() } }) { EntrySheet(draft: $0) }
    }

    private var added: String? {
        (try? Date(wish.createdAt, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))).map(CalendarDate.string(from:))
    }
}
