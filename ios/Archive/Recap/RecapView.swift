import ArchiveCore
import SwiftUI

/// 리캡: 한 달이나 한 해 동안 꽂은 작품을 모아 돌아본다. 위에서 달과 해를 오가고 앞뒤 기간으로 넘긴다. 기간의 이름은 내려 읽는 동안에도 작아져 위에 남는다.
struct RecapView: View {
    @State var period: RecapPeriod
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots
    @Environment(\.today) private var today
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var flip = Flip()
    @State private var shrink = TitleShrink()

    var body: some View {
        let recap = Recap(period, from: archive.records, today: today)
        ScrollViewReader { scroll in
            ScrollView {
                VStack(spacing: 40) {
                    if recap.records.isEmpty {
                        ContentUnavailableView(recap.isOngoing ? "아직 꽂은 작품이 없어요" : "꽂은 작품이 없어요", systemImage: "books.vertical",
                                               description: Text("이 기간의 날짜로 기록을 남기면 여기에 모여요."))
                    } else {
                        RecapCount(recap: recap)
                        sections(recap)
                            .id(period)
                            .transition(.opacity)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 6)
                .padding(.bottom, 40)
                .background(alignment: .top) {
                    PosterGlow(records: Array(recap.covers.prefix(1)), current: recap.covers.first?.id, flip: flip)
                }
            }
            .onScrollGeometryChange(for: Double.self) { geometry in
                TitleShrink.progress(geometry.contentOffset.y + geometry.contentInsets.top)
            } action: { _, progress in
                shrink.progress = progress
            }
            .safeAreaBar(edge: .top, spacing: 0) {
                RecapTitle(period: period, periods: archive.records.recapPeriods(period.span, today: today), shrink: shrink, onMove: move)
            }
            .onChange(of: spots.returning) { _, spot in
                // 상세에서 넘겨 본 작품으로 돌아갈 자리가 보이게 옮긴다.
                if let spot, spot.place.isInRecap { scroll.scrollTo(spot) }
            }
        }
        .background(Color.room)
        .scrollEdgeEffectStyle(.soft, for: .top)
        .navigationTitle("리캡")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Picker("기간", selection: span) {
                    Text("월간").tag(RecapSpan.month)
                    Text("연간").tag(RecapSpan.year)
                }
                .pickerStyle(.segmented)
                .frame(width: 180)
            }
        }
        .sensoryFeedback(.selection, trigger: period)
    }

    @ViewBuilder
    private func sections(_ recap: Recap) -> some View {
        VStack(alignment: .leading, spacing: 40) {
            RecapCovers(recap: recap, onOpen: onOpen, onDraft: onDraft)
            RecapFacts(recap: recap)
            if recap.period.span == .month {
                RecapCalendar(recap: recap, onOpen: onOpen, onDraft: onDraft)
            } else {
                RecapMonths(recap: recap, onOpen: onOpen)
            }
            // 표지에 세운 작품보다 더 있을 때만 따로 늘어놓는다.
            if recap.rated.count > 3 {
                RecapBest(recap: recap, onOpen: onOpen, onDraft: onDraft)
            }
            if recap.categories.count > 1 {
                RecapCategories(recap: recap)
            }
            if recap.rated.count > 2 {
                RecapRatings(recap: recap)
            }
            RecapTaste(recap: recap)
            if !recap.words.isEmpty {
                RecapWords(recap: recap, onOpen: onOpen)
            }
            RecapAll(recap: recap, onOpen: onOpen, onDraft: onDraft)
            let undated = archive.records.count { $0.watchedDate == nil }
            if undated > 0 {
                Text("날짜를 남기지 않은 기록 \(undated.formatted())개는 리캡에 들어가지 않아요.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func move(_ next: RecapPeriod) {
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) { period = next }
    }

    /// 해로 바꾸면 보던 달이 든 해를, 달로 바꾸면 보던 해에서 기록이 있는 마지막 달을 연다.
    private var span: Binding<RecapSpan> {
        Binding { period.span } set: { span in
            guard span != period.span else { return }
            if span == .year {
                move(RecapPeriod(.year, containing: period.id))
            } else {
                let months = archive.records.recapPeriods(.month, today: today).filter { $0.year == period.year }
                let filled = months.last { month in archive.records.contains { $0.watchedDate.map(month.contains) ?? false } }
                move(filled ?? months.last ?? period.months[0])
            }
        }
    }
}

/// 내린 만큼 기간의 이름이 작아진 정도. 스크롤하는 동안 계속 바뀌므로 이름만 읽는다.
@Observable
private final class TitleShrink {
    /// 0이면 큰 제목, 1이면 다 작아진 제목.
    var progress = 0.0

    /// 이만큼 내리면 다 작아진다.
    private nonisolated static let distance = 70.0

    nonisolated static func progress(_ offset: Double) -> Double { min(1, max(0, offset / distance)) }
}

/// 기간의 이름과 앞뒤로 넘기는 버튼. 줄의 높이는 그대로 두고 이름만 줄여, 아래 내용이 밀리지 않는다.
private struct RecapTitle: View {
    let period: RecapPeriod
    /// 고를 수 있는 기간. 이른 것부터.
    let periods: [RecapPeriod]
    let shrink: TitleShrink
    let onMove: (RecapPeriod) -> Void

    var body: some View {
        HStack {
            arrow("이전", "chevron.left", periods.last { $0 < period })
            Spacer(minLength: 0)
            Menu {
                Picker("기간", selection: Binding { period } set: { onMove($0) }) {
                    ForEach(periods.reversed()) { Text($0.title).tag($0) }
                }
            } label: {
                HStack(spacing: 6) {
                    Text(period.title).font(.largeTitle.bold()).lineLimit(1).minimumScaleFactor(0.6)
                    Image(systemName: "chevron.down").font(.footnote.bold()).foregroundStyle(Color.inkOnGlow)
                }
                .scaleEffect(1 - shrink.progress * 0.42)
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(period.title), 기간 고르기")
            Spacer(minLength: 0)
            arrow("다음", "chevron.right", periods.first { $0 > period })
        }
        .padding(.horizontal, 20)
        .background {
            // 버튼 사이의 빈 곳을 눌러도 밑으로 지나간 포스터가 열리지 않게 막는다.
            Color.clear.contentShape(.rect).onTapGesture {}.accessibilityHidden(true)
        }
        .background {
            // 기본 효과만으로는 밝은 포스터 위에서 이름이 흐려, 내린 만큼 화면 위쪽을 더 어둡게 한다.
            VStack(spacing: 0) {
                Color.room.opacity(0.62)
                LinearGradient(colors: [.room.opacity(0.62), .room.opacity(0)], startPoint: .top, endPoint: .bottom).frame(height: 32)
            }
            .padding(.bottom, -20)
            .ignoresSafeArea(edges: .top)
            .opacity(shrink.progress)
            .allowsHitTesting(false)
        }
    }

    private func arrow(_ title: String, _ symbol: String, _ goal: RecapPeriod?) -> some View {
        Button(goal.map { "\(title), \($0.title)" } ?? title, systemImage: symbol) {
            if let goal { onMove(goal) }
        }
        .labelStyle(.iconOnly)
        .font(.body.bold())
        .frame(width: 44, height: 44)
        .contentShape(.rect)
        .buttonStyle(.plain)
        .opacity(goal == nil ? 0.25 : 1)
        .disabled(goal == nil)
    }
}

/// 만난 작품 수와 앞 기간과의 차이.
private struct RecapCount: View {
    let recap: Recap

    var body: some View {
        VStack(spacing: 4) {
            Text("작품 \(recap.works.count.formatted())개를 만났어요").font(.title3.weight(.semibold))
            if let comparison {
                Text(comparison).font(.subheadline).foregroundStyle(Color.inkOnGlow)
            }
        }
        .multilineTextAlignment(.center)
    }

    private var comparison: String? {
        guard let change = recap.change else { return nil }
        let isMonth = recap.period.span == .month
        // 지난 기간을 볼 때는 '지난달'이 다른 달로 읽히므로 이름을 적는다.
        let before = recap.isOngoing ? (isMonth ? "지난달 이맘때" : "작년 이맘때") : recap.period.previous.shortTitle
        if change == 0 { return "\(before)\(recap.isOngoing ? "와" : "과") 같아요" }
        return "\(before)보다 \(abs(change).formatted())개 \(change > 0 ? "많아요" : "적어요")"
    }
}
