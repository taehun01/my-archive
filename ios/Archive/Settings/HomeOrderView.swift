import ArchiveCore
import SwiftUI

/// 홈에 놓는 선반과 리캡의 순서를 끌어서 바꾼다.
struct HomeOrderView: View {
    @Environment(Archive.self) private var archive
    @AppStorage(SettingKey.homeOrder) private var order = ""

    var body: some View {
        let sections = archive.categories.homeSections(order: order)
        List {
            Section {
                ForEach(sections) { section in
                    switch section {
                    case .shelf(let category): Label(category.label, systemImage: category.symbol)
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
                Text("큰 포스터는 늘 맨 위에 있어요. 보는 중인 작품이 없으면 그 칸은 홈에 보이지 않아요.")
            }
        }
        // 손잡이가 늘 보여 바로 끌 수 있게 한다.
        .environment(\.editMode, .constant(.active))
        .navigationTitle("홈 순서")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("처음 순서로") { withAnimation { order = "" } }.disabled(order.isEmpty)
            }
        }
    }
}
