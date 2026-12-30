import SwiftUI

/// 이름이 늘 보이는 입력 한 줄. 긴 글은 이름 아래에 넓게 적는다.
/// 적는 동안에는 글자를 그대로 두고 바뀔 때마다 알리며, 다 적으면 저장된 값으로 다듬어 보여 준다.
struct EntryField: View {
    let label: String
    let value: String
    var prompt = "비어 있음"
    var unit: String?
    var isNumber = false
    var isLong = false
    /// 적지 않고 고를 수 있는 값과, 골랐을 때 할 일.
    var choices: [(name: String, pick: () -> Void)] = []
    let onEdit: (String) -> Void
    @State private var text = ""
    @FocusState private var isFocused: Bool
    @ScaledMetric(relativeTo: .body) private var labelWidth: CGFloat = 86
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let isStacked = isLong || typeSize.isAccessibilitySize
        let layout = isStacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
        layout {
            Text(label)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .frame(width: isStacked ? nil : labelWidth, alignment: .leading)
            HStack(alignment: .firstTextBaseline) {
                TextField(label, text: $text, prompt: Text(prompt), axis: isNumber ? .horizontal : .vertical)
                    .lineLimit((isLong ? 3 : 1)...)
                    .keyboardType(isNumber ? .numberPad : .default)
                    .focused($isFocused)
                    // 비어 있으면 첫 줄의 자리를 잘못 알려 이름과 어긋난다.
                    .alignmentGuide(.firstTextBaseline) { _ in UIFont.preferredFont(forTextStyle: .body).ascender }
                if let unit, !text.isEmpty {
                    Text(unit).foregroundStyle(.secondary)
                }
                if !choices.isEmpty {
                    Menu("고르기") {
                        ForEach(choices, id: \.name) { choice in
                            Button(choice.name) {
                                isFocused = false
                                choice.pick()
                            }
                        }
                    }
                }
            }
        }
        // 이름을 눌러도 바로 적는다.
        .contentShape(.rect)
        .onTapGesture { isFocused = true }
        .onChange(of: value, initial: true) {
            if !isFocused { text = value }
        }
        .onChange(of: isFocused) {
            if !isFocused { text = value }
        }
        .onChange(of: text) {
            guard isFocused else { return }
            if !isLong, text.contains(where: \.isNewline) {
                // 한 줄에 적는 칸에서 줄바꿈은 다 적었다는 뜻이다.
                text.removeAll(where: \.isNewline)
                isFocused = false
            } else if text != value {
                onEdit(text)
            }
        }
    }
}
