import ArchiveCore
import SwiftUI

/// 홈에 놓는 칸의 순서를 끌어서 바꾸고, 쓰지 않는 카테고리를 앱 전체에서 숨긴다. 기록은 지우지 않는다.
struct CategoriesView: View {
    @Environment(Archive.self) private var archive
    @AppStorage(SettingKey.homeOrder) private var order = ""
    @State private var isFailed = false

    var body: some View {
        // 숨긴 카테고리도 제자리에 두어, 다시 보이게 하면 그 자리로 돌아온다.
        let sections = archive.allCategories.homeSections(order: order)
        List {
            Section {
                ForEach(sections) { section in
                    switch section {
                    case .shelf(let category): row(category)
                    case .watching: Label("보는 중", systemImage: "play.circle")
                    case .wishes: Label("보고 싶은 작품", systemImage: "bookmark")
                    case .recap: Label("리캡", systemImage: "calendar")
                    }
                }
                .onMove { from, to in
                    var moved = sections
                    moved.move(fromOffsets: from, toOffset: to)
                    order = moved.homeOrder
                }
            } footer: {
                Text("끌어서 옮기면 홈에 놓이는 순서가 바뀌어요. 큰 포스터는 늘 맨 위에 있고, 보는 중인 작품이 없으면 그 칸은 홈에 보이지 않아요.\n\n스위치를 끄면 그 카테고리를 홈과 검색, 리캡, 작품 꽂기에서 숨겨요. 기록은 지워지지 않고, 다시 켜면 그대로 돌아와요. 모두 숨길 수는 없어요.")
            }
        }
        // 손잡이가 늘 보여 바로 끌 수 있게 한다.
        .environment(\.editMode, .constant(.active))
        .navigationTitle("카테고리와 순서")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("처음 순서로") { withAnimation { order = "" } }.disabled(order.isEmpty)
            }
        }
        .alert("바꾸지 못했어요", isPresented: $isFailed) {} message: { Text("아이폰의 저장 공간을 확인하고 다시 시도해 주세요.") }
    }

    private func row(_ category: RecordCategory) -> some View {
        let count = archive.allRecords.inCategory(category.id).uniqueWorks().count
        let isShown = archive.isShown(category)
        return Toggle(isOn: Binding { isShown } set: { set(category, $0) }) {
            Label {
                VStack(alignment: .leading, spacing: 2) {
                    Text(category.label).foregroundStyle(isShown ? .primary : .secondary)
                    if count > 0 {
                        Text("작품 \(count.formatted())개").font(.footnote).foregroundStyle(.secondary)
                    }
                }
            } icon: {
                Image(systemName: category.symbol)
            }
        }
        .tint(.green)
        .disabled(isShown && !archive.canHide(category))
    }

    private func set(_ category: RecordCategory, _ isShown: Bool) {
        do { try archive.setShown(category, isShown) } catch { isFailed = true }
    }
}
