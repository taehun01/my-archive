import ArchiveCore
import SwiftUI

extension View {
    /// record가 정해지면 지울지 묻고, 그러겠다고 하면 지운다.
    func confirmsRemoval(of record: Binding<ArchiveRecord?>) -> some View {
        modifier(RemoveRecord(removing: record))
    }
}

private struct RemoveRecord: ViewModifier {
    @Binding var removing: ArchiveRecord?
    @Environment(Archive.self) private var archive
    @Environment(Notices.self) private var notices
    @State private var isFailed = false

    func body(content: Content) -> some View {
        content
            .confirmationDialog(title, isPresented: Binding { removing != nil } set: { if !$0 { removing = nil } }, titleVisibility: .visible, presenting: removing) { record in
                Button("삭제", role: .destructive) { remove(record) }
            } message: { record in
                Text(message(record))
            }
            .alert("기록을 지우지 못했어요", isPresented: $isFailed) {}
    }

    private var title: String {
        guard let removing else { return "" }
        guard archive.sameWork(as: removing).count > 1 else { return "‘\(removing.title)’ 작품을 서재에서 뺄까요?" }
        return "‘\(removing.title)’의 \(removing.notes?.season ?? "이") 기록을 지울까요?"
    }

    /// 시즌 없는 기록이 여러 개면 어느 기록인지 날짜로 알린다.
    private func message(_ record: ArchiveRecord) -> String {
        let warning = "지운 뒤 잠깐 동안만 되돌릴 수 있어요."
        let isAmbiguous = record.notes?.season == nil && archive.sameWork(as: record).count > 1
        return isAmbiguous ? "\(record.periodSummary)\n\(warning)" : warning
    }

    private func remove(_ record: ArchiveRecord) {
        do {
            try archive.remove(record.id)
            notices.show("기록을 지웠어요", symbol: "trash") { [archive] in try archive.save(record) }
        } catch {
            isFailed = true
        }
    }
}
