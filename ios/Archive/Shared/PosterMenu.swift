import ArchiveCore
import SwiftUI

extension View {
    /// 포스터를 길게 누르면 다시 기록, 수정, 삭제를 고르는 메뉴를 연다.
    /// records에는 이 포스터가 대신하는 기록을 넣는다. 여러 개면 고치거나 지울 기록을 한 번 더 고른다.
    func posterMenu(_ records: [ArchiveRecord], radius: CGFloat = 6, onDraft: @escaping (RecordDraft) -> Void) -> some View {
        modifier(PosterMenu(records: records, radius: radius, onDraft: onDraft))
    }
}

private struct PosterMenu: ViewModifier {
    let records: [ArchiveRecord]
    let radius: CGFloat
    let onDraft: (RecordDraft) -> Void
    /// 삭제 확인이 누른 포스터에서 나오도록 포스터마다 둔다.
    @State private var removing: ArchiveRecord?

    func body(content: Content) -> some View {
        content
            .contentShape(.contextMenuPreview, .rect(cornerRadius: radius))
            .contextMenu {
                if let first = records.first {
                    if let watching = records.first(where: { $0.status == .watching }), RecordFields.dateMode(watching.categoryId) != .single {
                        Button(RecordFields.finishLabel(watching.categoryId), systemImage: "checkmark") { onDraft(RecordDraft(finishing: watching)) }
                    }
                    Button("다시 기록", systemImage: "plus.square.on.square") { onDraft(RecordDraft(again: first)) }
                    RecordChoice(title: "수정", symbol: "pencil", records: records) { onDraft(RecordDraft(editing: $0)) }
                    Divider()
                    RecordChoice(title: "삭제", symbol: "trash", role: .destructive, records: records) { removing = $0 }
                }
            }
            .confirmsRemoval(of: $removing)
    }
}

/// 기록이 하나면 바로 실행하고, 여러 개면 시즌이나 날짜로 고르는 하위 메뉴를 연다.
private struct RecordChoice: View {
    let title: String
    let symbol: String
    var role: ButtonRole?
    let records: [ArchiveRecord]
    let action: (ArchiveRecord) -> Void

    var body: some View {
        if records.count == 1 {
            Button(title, systemImage: symbol, role: role) { action(records[0]) }
        } else {
            Menu(title, systemImage: symbol) {
                ForEach(records) { record in
                    Button(record.entryName, role: role) { action(record) }
                }
            }
        }
    }
}
