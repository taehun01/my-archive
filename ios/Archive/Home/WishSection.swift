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
                HStack(spacing: 8) {
                    Image(systemName: "bookmark").foregroundStyle(.secondary)
                    Text("보고 싶은 작품").font(.title3.bold())
                    if !wishes.isEmpty {
                        Text(wishes.count.formatted()).foregroundStyle(Color.inkOnGlow).monospacedDigit()
                        Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(.secondary)
                    }
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 20)

            if wishes.isEmpty {
                Button(action: onAdd) {
                    Label("나중에 볼 작품을 담아 두세요", systemImage: "plus")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 64)
                        .background { RoundedRectangle(cornerRadius: 12).stroke(.white.opacity(0.17), style: .init(lineWidth: 1.5, dash: [5])) }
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
                                .background { RoundedRectangle(cornerRadius: 6).stroke(.white.opacity(0.17), style: .init(lineWidth: 1.5, dash: [5])) }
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
