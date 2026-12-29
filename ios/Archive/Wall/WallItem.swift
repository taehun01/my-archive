import ArchiveCore
import SwiftUI

/// 진열장의 기록 하나. 격자에서는 포스터 아래에, 목록에서는 포스터 옆에 제목과 날짜, 별점을 적는다.
struct WallItem: View {
    let record: ArchiveRecord
    let layout: WallLayout
    let sort: RecordOrder
    /// 여러 카테고리를 함께 보는 중이면 목록에 카테고리도 적는다.
    let showsCategory: Bool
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
        HStack(spacing: 14) {
            poster(58).frame(width: 58)
            VStack(alignment: .leading, spacing: 4) {
                Text(record.title).font(.headline).lineLimit(2)
                Group {
                    if let text = line([showsCategory ? archive.category(record.categoryId).label : nil, year, record.notes?.season]) { Text(text) }
                    if let text = line([record.statusNote, date]) { Text(text) }
                }
                .font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                if sort != .rating {
                    Stars(rating: record.rating, size: 12)
                }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
    }

    private func poster(_ width: CGFloat) -> some View {
        RecordPoster(record: record, width: width)
            .posterSpot(.wall, record.id)
            .shadow(color: .black.opacity(0.35), radius: 6, y: 5)
    }

    private var year: String? { record.movie?.releaseYear.map { "\($0)년" } }
    private var date: String? { record.watchedDate.map { CalendarDate.format($0, today: today) } }

    private func line(_ parts: [String?]) -> String? {
        let parts = parts.compactMap(\.self)
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}
