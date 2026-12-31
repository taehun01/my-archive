import ArchiveCore
import SwiftUI

/// 진열장 맨 위의 통계. 값이 없는 칸은 빼고, 한 줄이 화면보다 길면 두 줄로 나눈다.
struct WallSummaryView: View {
    let summary: WallSummary

    var body: some View {
        let facts = facts
        ViewThatFits(in: .horizontal) {
            grid([facts])
            // 마지막 칸은 이름이 길다. 그 너비가 윗줄의 칸을 벌리지 않게, 홀수면 아랫줄에 하나 더 놓는다.
            grid([Array(facts.prefix(facts.count / 2)), Array(facts.dropFirst(facts.count / 2))])
            // 글자를 크게 해 두 줄로도 넘치면 두 칸씩, 그래도 넘치면 한 칸씩.
            grid(stride(from: 0, to: facts.count, by: 2).map { Array(facts[$0..<min($0 + 2, facts.count)]) })
            grid(facts.map { [$0] })
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 20)
    }

    private func grid(_ rows: [[Fact]]) -> some View {
        Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 14) {
            ForEach(rows, id: \.first?.label) { row in
                GridRow {
                    ForEach(row, id: \.label) { fact in
                        HStack(spacing: 16) {
                            if fact.label != row.first?.label { Color.white.opacity(0.2).frame(width: 1, height: 34) }
                            VStack(alignment: .leading, spacing: 3) {
                                Text(fact.value).font(.title3.bold()).monospacedDigit()
                                Text(fact.label).font(.footnote).foregroundStyle(Color.inkOnGlow)
                            }
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(fact.label) \(fact.value)")
                    }
                }
            }
        }
    }

    private typealias Fact = (label: String, value: String)

    private var facts: [Fact] {
        let all: [(String, String?)] = [
            ("이번 달", count(summary.thisMonth)),
            ("올해", count(summary.thisYear)),
            ("별 다섯 개", count(summary.best)),
            ("평균 별점", summary.average.map { "\($0.formatted(.number.precision(.fractionLength(1))))점" }),
            ("다 읽은 쪽수", summary.pages > 0 ? "\(summary.pages.formatted())쪽" : nil),
            // 분은 버리고 시간으로만 적는다.
            ("영화를 본 시간", summary.movieMinutes >= 60 ? "\((summary.movieMinutes / 60).formatted())시간" : nil),
        ]
        return all.compactMap { label, value in value.map { (label, $0) } }
    }

    private func count(_ works: Int) -> String? { works > 0 ? "\(works.formatted())개" : nil }
}
