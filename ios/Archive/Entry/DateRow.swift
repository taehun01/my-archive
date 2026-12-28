import ArchiveCore
import SwiftUI

/// 비워 둘 수 있는 날짜 한 줄.
struct DateRow: View {
    let label: String
    @Binding var date: String?

    var body: some View {
        if let day = date.flatMap(CalendarDate.date) {
            HStack {
                DatePicker(label, selection: Binding { day } set: { date = CalendarDate.string(from: $0) }, displayedComponents: .date)
                Button("\(label) 지우기", systemImage: "xmark.circle.fill") { date = nil }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.borderless)
                    .foregroundStyle(.secondary)
            }
        } else {
            LabeledContent(label) {
                Button("날짜 넣기") { date = CalendarDate.today() }
            }
        }
    }
}
