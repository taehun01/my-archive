import ArchiveCore
import SwiftUI

/// 앱을 처음 열었을 때 보여 줄 카테고리를 고른다. 고르지 않은 것은 숨겨 두고, 설정에서 다시 보이게 할 수 있다.
struct FirstCategoriesView: View {
    @Environment(Archive.self) private var archive
    @State private var chosen: Set<String> = []
    @State private var isFailed = false
    /// 아이콘마다 높이가 달라도 칸의 크기가 같게 한다.
    @ScaledMetric(relativeTo: .title2) private var iconHeight = 28.0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("무엇을 기록하고 싶으세요?").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                    Text("하나 이상 골라 주세요. 고른 것만 서재에 보이고, 나중에 설정에서 바꿀 수 있어요.").foregroundStyle(.secondary)
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 12)], spacing: 12) {
                    ForEach(archive.allCategories) { tile($0) }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 48)
            .padding(.bottom, 24)
        }
        .safeAreaBar(edge: .bottom) {
            Button(action: start) {
                Text("시작하기").font(.headline).frame(maxWidth: .infinity, minHeight: 36)
            }
            .buttonStyle(.glassProminent)
            .foregroundStyle(.black)
            .disabled(chosen.isEmpty)
            .padding(.horizontal, 20)
            .padding(.bottom, 8)
        }
        .background(Color.room)
        .sensoryFeedback(.selection, trigger: chosen)
        .alert("저장하지 못했어요", isPresented: $isFailed) {} message: { Text("아이폰의 저장 공간을 확인하고 다시 시도해 주세요.") }
    }

    private func tile(_ category: RecordCategory) -> some View {
        let isOn = chosen.contains(category.id)
        return Button {
            if isOn { chosen.remove(category.id) } else { chosen.insert(category.id) }
        } label: {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Image(systemName: category.symbol).font(.title2).foregroundStyle(isOn ? category.tint : .secondary)
                    Spacer()
                    Image(systemName: isOn ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(isOn ? .white : .secondary)
                }
                .frame(height: iconHeight)
                Text(category.label).font(.headline)
            }
            .padding(16)
            .background(.white.opacity(isOn ? 0.14 : 0.05), in: .rect(cornerRadius: 18))
            .overlay { RoundedRectangle(cornerRadius: 18).stroke(.white.opacity(isOn ? 0.5 : 0.12)) }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(category.label)
        .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    }

    private func start() {
        do { try archive.chooseCategories(chosen) } catch { isFailed = true }
    }
}
