import ArchiveCore
import SwiftUI

/// 상세 화면의 포스터 아래: 제목, 별점, 감상한 때. 기록이 여러 개면 평균과 개수를 보여 준다.
struct WorkSummary: View {
    let record: ArchiveRecord
    /// 같은 작품의 기록. 최근 것부터.
    let same: [ArchiveRecord]
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today

    var body: some View {
        let isMany = same.count > 1
        let rating = isMany ? same.averageRating : record.rating
        VStack(spacing: 8) {
            Text([archive.category(record.categoryId).label, record.movie?.releaseYear].compactMap(\.self).joined(separator: " · "))
                .font(.subheadline)
                .foregroundStyle(Color.inkOnGlow)
            Text(record.title).font(.title.bold())
            HStack(spacing: 10) {
                Stars(rating: rating, size: 22)
                Text(isMany && rating > 0 ? "평균 \(rating.ratingText)" : rating.ratingText).fontWeight(.semibold)
            }
            Text(isMany ? manyText : singleText)
                .font(.subheadline)
                .foregroundStyle(Color.inkOnGlow)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }

    private var manyText: String {
        ["기록 \(same.count)개", same[0].watchedDate.map { "최근 \(CalendarDate.formatAgo($0, today: today))" }].compactMap(\.self).joined(separator: " · ")
    }

    private var singleText: String {
        let last = [record.statusNote, record.watchedDate.map { CalendarDate.formatAgo($0, today: today) }].compactMap(\.self).joined(separator: " · ")
        return [record.notes?.season, last.isEmpty ? nil : last, record.periodText].compactMap(\.self).joined(separator: "\n")
    }
}
