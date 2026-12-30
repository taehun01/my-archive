import ArchiveCore
import SwiftUI

/// 작품 꽂기·고치기 시트. 새 기록은 작품부터 고르고, 고칠 때는 바로 별점과 날짜를 연다.
struct EntrySheet: View {
    let draft: RecordDraft
    @Environment(Archive.self) private var archive
    @Environment(Notices.self) private var notices
    @Environment(\.dismiss) private var dismiss
    @AppStorage(SettingKey.lastCategory) private var lastCategory = ""
    @State private var path: [Step] = []
    /// 작품을 고른 채로 열었는지.
    @State private var startsWithForm: Bool
    @State private var isDiscarding = false
    @State private var error: String?
    @State private var savedCount = 0

    private enum Step { case search, form }

    init(draft: RecordDraft) {
        self.draft = draft
        _startsWithForm = State(initialValue: !draft.title.isEmpty)
    }

    var body: some View {
        NavigationStack(path: $path) {
            screen(startsWithForm ? .form : .search)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("닫기", systemImage: "xmark") {
                            if draft.isDirty { isDiscarding = true } else { dismiss() }
                        }
                        .confirmationDialog("입력한 내용을 버릴까요?", isPresented: $isDiscarding, titleVisibility: .visible) {
                            Button("버리기", role: .destructive) { dismiss() }
                        } message: {
                            Text("저장하지 않은 내용은 사라져요.")
                        }
                    }
                }
                .navigationDestination(for: Step.self) { screen($0) }
        }
        .interactiveDismissDisabled(draft.isDirty)
        .sensoryFeedback(.success, trigger: savedCount)
        .alert("저장하지 못했어요", isPresented: Binding { error != nil } set: { if !$0 { error = nil } }) {} message: { Text(error ?? "") }
    }

    @ViewBuilder
    private func screen(_ step: Step) -> some View {
        switch step {
        case .search:
            WorkSearchView(draft: draft) {
                if startsWithForm { path = [] } else { path = [.form] }
            }
        case .form:
            EntryForm(draft: draft, onChangeWork: { if startsWithForm { path = [.search] } else { path = [] } })
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("저장", systemImage: "checkmark", action: save)
                            .disabled(!draft.canSave)
                    }
                }
        }
    }

    private func save() {
        do {
            try archive.save(draft.build(), from: draft.wish)
            if draft.editing == nil { lastCategory = draft.categoryId }
            notices.show(draft.editing == nil ? "서재에 꽂았어요" : "기록을 고쳤어요")
            savedCount += 1
            dismiss()
        } catch let problem as RecordDraft.Problem {
            error = problem.message
        } catch {
            self.error = "아이폰의 저장 공간을 확인한 뒤 다시 시도해 주세요."
        }
    }
}
