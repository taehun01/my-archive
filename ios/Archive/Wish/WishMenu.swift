import ArchiveCore
import SwiftUI

extension View {
    /// 담아 둔 작품을 길게 누르면 기록하거나 빼는 메뉴를 연다.
    func wishMenu(_ wish: ArchiveRecord, onDraft: @escaping (RecordDraft) -> Void) -> some View {
        modifier(WishMenu(wish: wish, onDraft: onDraft))
    }
}

private struct WishMenu: ViewModifier {
    let wish: ArchiveRecord
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @Environment(Notices.self) private var notices

    func body(content: Content) -> some View {
        content
            .contentShape(.contextMenuPreview, .rect(cornerRadius: 6))
            .contextMenu {
                Button("기록하기", systemImage: "plus") { onDraft(RecordDraft(wish: wish)) }
                Divider()
                Button("담은 작품에서 빼기", systemImage: "bookmark.slash", role: .destructive) { archive.dropWish(wish, notices: notices) }
            }
    }
}

extension Archive {
    /// 묻지 않고 빼는 대신 되돌릴 수 있게 알린다.
    func dropWish(_ wish: ArchiveRecord, notices: Notices) {
        do {
            try removeWish(wish.id)
            notices.show("담은 작품에서 뺐어요", symbol: "bookmark.slash") { [weak self] in try self?.addWish(wish) }
        } catch {
            notices.show("빼지 못했어요", symbol: "exclamationmark.triangle")
        }
    }
}
