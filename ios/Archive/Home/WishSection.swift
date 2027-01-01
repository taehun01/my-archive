import ArchiveCore
import SwiftUI

/// 홈의 보고 싶은 작품: 담아 둔 작품을 나중에 담은 것부터 늘어놓는다. 비어 있으면 담는 자리를 보여 준다.
struct WishSection: View {
    let onOpenAll: () -> Void
    let onOpen: (ArchiveRecord) -> Void
    let onDraft: (RecordDraft) -> Void
    let onAdd: () -> Void
    @Environment(Archive.self) private var archive

    private static let width: CGFloat = 84
    private static let count = 16

    var body: some View {
        let wishes = archive.wishes
        VStack(alignment: .leading, spacing: 4) {
            Button(action: wishes.isEmpty ? onAdd : onOpenAll) {
                SectionTitle(title: "보고 싶은 작품", symbol: "bookmark", count: wishes.isEmpty ? nil : wishes.count)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 20)

            if wishes.isEmpty {
                Button(action: onAdd) {
                    Label("나중에 볼 작품을 담아 두세요", systemImage: "plus")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 64)
                        .background { EmptySlotBorder(radius: 12) }
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 20)
            } else {
                ScrollView(.horizontal) {
                    LazyHStack(spacing: 10) {
                        ForEach(wishes.prefix(Self.count)) { wish in
                            Button { onOpen(wish) } label: { RecordPoster(record: wish, width: Self.width).frame(width: Self.width) }
                                .buttonStyle(PosterButtonStyle())
                                .wishMenu(wish, onDraft: onDraft)
                                .accessibilityLabel(wish.title)
                        }
                        Button(action: onAdd) {
                            Image(systemName: "plus")
                                .foregroundStyle(.secondary)
                                .frame(width: Self.width, height: Self.width * 1.5)
                                .background { EmptySlotBorder() }
                                .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("보고 싶은 작품 담기")
                    }
                }
                .frame(height: Self.width * 1.5)
                .contentMargins(.horizontal, 20, for: .scrollContent)
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
            }
        }
    }
}
