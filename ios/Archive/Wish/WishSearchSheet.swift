import ArchiveCore
import SwiftUI

/// 보고 싶은 작품을 찾아 담는 시트. 닫을 때까지 여러 작품을 이어서 담는다.
struct WishSearchSheet: View {
    let draft: RecordDraft
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            WorkSearchView(draft: draft, isWishing: true) {}
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("완료", systemImage: "checkmark") { dismiss() }
                    }
                }
        }
    }
}
