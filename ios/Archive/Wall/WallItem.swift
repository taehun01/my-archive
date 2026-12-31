import ArchiveCore
import SwiftUI

/// 진열장의 기록 하나. 격자에서는 포스터 아래에, 목록에서는 포스터 옆에 제목과 날짜, 별점을 적는다.
struct WallItem: View {
    let record: ArchiveRecord
    let layout: WallLayout
    let sort: RecordOrder
    /// 여러 카테고리를 함께 보는 중이면 목록에 카테고리도 적는다.
    let showsCategory: Bool
    /// 해마다 나눈 단에서는 단의 이름에 해가 있어 날짜에 적지 않는다.
    var omitsYear = false
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today

    var body: some View {
        content
            .contentShape(.rect)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([record.title, record.notes?.season, sort == .release ? year : nil, line([record.statusNote, date]), record.rating.ratingText]
                .compactMap(\.self).joined(separator: ", "))
    }

    @ViewBuilder
    private var content: some View {
        switch layout {
        case .grid: card(posterWidth: 120, title: .footnote.bold(), detail: .caption, titleLines: 1)
        case .large: card(posterWidth: 180, title: .subheadline.bold(), detail: .footnote, titleLines: 2)
        case .list: row
        }
    }

    private func card(posterWidth: CGFloat, title: Font, detail: Font, titleLines: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            poster(posterWidth).padding(.bottom, 3)
            Text(record.title).font(title).lineLimit(titleLines)
            Group {
                if let season = record.notes?.season { Text(season) }
                // 출시 연도순에서는 순서를 알 수 있게 날짜 대신 연도를 적는다.
                if sort == .release {
                    if let year { Text(year) }
                } else if let text = line([record.statusNote, date]) {
                    // 좁은 칸에서 한 줄에 다 들어가지 않으면 상태와 날짜를 두 줄로 나눈다.
                    ViewThatFits(in: .horizontal) {
                        Text(text)
                        VStack(alignment: .leading, spacing: 4) {
                            if let status = record.statusNote { Text(status) }
                            if let date { Text(date) }
                        }
                    }
                }
            }
            .font(detail).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            // 평점순은 단마다 별점을 적어 둔다.
            if sort != .rating {
                Stars(rating: record.rating, size: 11)
            }
        }
    }

    private var row: some View {
        HStack(alignment: .top, spacing: 14) {
            poster(76).frame(width: 76)
            VStack(alignment: .leading, spacing: 4) {
                Text(record.title).font(.headline).lineLimit(2)
                if let text = line([showsCategory ? archive.category(record.categoryId).label : nil, record.notes?.season, year, record.creator]) {
                    Text(text).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
                }
                if let excerpt = record.excerpt {
                    Text(excerpt).font(.footnote).foregroundStyle(.white.opacity(0.78)).lineLimit(2)
                }
                Spacer(minLength: 4)
                HStack {
                    if sort != .rating {
                        Stars(rating: record.rating, size: 12)
                    }
                    Spacer(minLength: 8)
                    if let text = line([record.statusNote, date]) {
                        Text(text).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        // 별점과 날짜를 포스터의 아랫단에 맞춘다.
        .fixedSize(horizontal: false, vertical: true)
        // 행 사이를 가르는 선. 글이 시작하는 자리부터 긋는다.
        .padding(.bottom, 14)
        .overlay(alignment: .bottom) { Divider().padding(.leading, 90) }
    }

    private func poster(_ width: CGFloat) -> some View {
        RecordPoster(record: record, width: width)
            .posterSpot(.wall, record.id)
            .shadow(color: .black.opacity(0.35), radius: 6, y: 5)
    }

    private var year: String? { record.movie?.releaseYear.map { "\($0)년" } }
    private var date: String? { record.watchedDate.map { CalendarDate.format($0, today: omitsYear ? $0 : today) } }

    private func line(_ parts: [String?]) -> String? {
        let parts = parts.compactMap(\.self)
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}
