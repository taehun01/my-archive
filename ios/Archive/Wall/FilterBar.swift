import ArchiveCore
import SwiftUI

/// 진열장 맨 위에서 별점, 상태, 본 해로 골라 보는 버튼들. 고를 것이 없는 조건은 보여 주지 않는다.
struct FilterBar: View {
    @Binding var filter: RecordFilter
    /// 고르기 전의 기록. 여기에 있는 값만 고를 수 있게 한다.
    let records: [ArchiveRecord]

    var body: some View {
        let years = records.watchedYears
        let statuses = RecordStatus.allCases.filter { status in status == filter.status || records.contains { $0.filterStatus == status } }
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                if !filter.isEmpty {
                    Button("조건 지우기", systemImage: "xmark") { filter = RecordFilter() }
                        .labelStyle(.iconOnly)
                        .font(.footnote.bold())
                        .frame(width: 38, height: 38)
                        .background(.white.opacity(0.1), in: .circle)
                        .buttonStyle(.plain)
                }
                chip("별점", filter.rating?.label, $filter.rating, ratings.map { ($0, $0.label) })
                if statuses.count > 1 || filter.status != nil {
                    chip("상태", filter.status?.filterLabel, $filter.status, statuses.map { ($0, $0.filterLabel) })
                }
                if years.count > 1 || filter.year != nil {
                    chip("본 해", filter.year.map { "\($0)년" }, $filter.year, years.map { ($0, "\($0)년") })
                }
            }
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollIndicators(.hidden)
    }

    private var ratings: [RatingFilter] {
        let all = (0...5).reversed().map(RatingFilter.stars) + [.unrated]
        return all.filter { rating in rating == filter.rating || !records.filtered(by: RecordFilter(rating: rating)).isEmpty }
    }

    private func chip<Value: Hashable>(_ name: String, _ picked: String?, _ selection: Binding<Value?>, _ options: [(value: Value, label: String)]) -> some View {
        Menu {
            Picker(name, selection: selection) {
                Text("모두").tag(Value?.none)
                ForEach(options, id: \.value) { Text($0.label).tag(Optional($0.value)) }
            }
        } label: {
            HStack(spacing: 5) {
                Text(picked ?? name)
                Image(systemName: "chevron.down").font(.caption2.bold()).opacity(0.6)
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(picked == nil ? .white : .black)
            .padding(.horizontal, 14)
            .frame(minHeight: 38)
            .background(picked == nil ? .white.opacity(0.1) : .white, in: .capsule)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name)
        .accessibilityValue(picked ?? "모두")
    }
}

private extension RatingFilter {
    var label: String {
        switch self {
        case .stars(5): "5점"
        case .stars(0): "0.5점"
        case .stars(let stars): "\(stars)점대"
        case .unrated: "별점 없음"
        }
    }
}

private extension RecordStatus {
    var filterLabel: String {
        switch self {
        case .watching: "보는 중"
        case .done: "완료"
        case .dropped: "중단"
        }
    }
}
