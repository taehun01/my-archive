import ArchiveCore
import SwiftUI

/// 카테고리 한 칸: 벽에서 튀어나온 유리 선반에 포스터가 서 있다.
struct ShelfView: View {
    let category: RecordCategory
    let onOpen: (Route) -> Void
    let onDraft: (RecordDraft) -> Void
    let onAdd: () -> Void
    @Environment(Archive.self) private var archive
    @Environment(PosterSpots.self) private var spots

    private static let count = 16
    private static let more = "more"
    private static let width: CGFloat = 104
    /// 포스터 발 앞으로 보이는 윗면의 폭과 선반 앞면의 두께.
    private static let foot: CGFloat = 12
    private static let edge: CGFloat = 9

    var body: some View {
        let records = archive.records.shelfWorks(in: category.id)
        VStack(alignment: .leading, spacing: 4) {
            Button { onOpen(.wall(categoryId: category.id)) } label: {
                HStack(spacing: 8) {
                    Image(systemName: category.symbol).foregroundStyle(.secondary)
                    Text(category.label).font(.title3.bold())
                    Text(records.count.formatted()).foregroundStyle(Color.inkOnGlow).monospacedDigit()
                    Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(.secondary)
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 20)

            ScrollViewReader { scroll in
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .bottom, spacing: 9) {
                        ForEach(records.prefix(Self.count)) { record in
                            Button { onOpen(.detail(id: record.id, context: records.map(\.id), origin: .shelf)) } label: {
                                book(record)
                            }
                            .buttonStyle(BookButtonStyle())
                            .posterMenu(archive.sameWork(as: record), onDraft: onDraft)
                            .accessibilityLabel("\(record.title), \(archive.sameWork(as: record).averageRating.formatted())점")
                        }
                        if records.isEmpty {
                            Button("\(category.label)에 첫 작품 꽂기", systemImage: "plus", action: onAdd)
                                .labelStyle(.iconOnly)
                                .foregroundStyle(.secondary)
                                .frame(width: Self.width, height: Self.width * 1.5)
                                .background { RoundedRectangle(cornerRadius: 6).stroke(.white.opacity(0.17), style: .init(lineWidth: 1.5, dash: [5])) }
                        } else if records.count > Self.count {
                            Button { onOpen(.wall(categoryId: category.id)) } label: {
                                VStack(spacing: 4) {
                                    Text("+\(records.count - Self.count)").font(.title3)
                                    Text("모두 보기").font(.subheadline)
                                }
                                .foregroundStyle(.secondary)
                                .frame(width: Self.width, height: Self.width * 1.5)
                            }
                            .buttonStyle(.plain)
                            .id(Self.more)
                        }
                    }
                    .padding(.top, 10)
                    .padding(.bottom, Self.foot)
                }
                .frame(height: Self.width * 1.5 + 10 + Self.foot)
                .contentMargins(.horizontal, 20, for: .scrollContent)
                .scrollIndicators(.hidden)
                .background(alignment: .bottom) { ledge }
                .padding(.bottom, Self.edge)
                .overlay(alignment: .bottom) { front }
                .onChange(of: spots.returning) { _, spot in
                    // 상세에서 넘겨 본 작품으로 돌아갈 자리가 보이게 옮긴다. 선반에 없는 작품이면 끝을 보여 준다.
                    guard let spot, spot.place == .shelf, let index = records.firstIndex(where: { $0.id == spot.id }) else { return }
                    scroll.scrollTo(index < Self.count ? spot.id : Self.more)
                }
            }
        }
    }

    private func book(_ record: ArchiveRecord) -> some View {
        RecordPoster(record: record, width: Self.width)
            .posterSpot(.shelf, record.id)
            .shadow(color: .black.opacity(0.55), radius: 5, x: 3, y: 4)
            .frame(width: Self.width)
            .overlay(alignment: .bottom) {
                // 포스터의 아랫단이 유리 윗면에 비친다.
                RecordPoster(record: record, width: Self.width)
                    .frame(width: Self.width, height: Self.width * 1.5)
                    .scaleEffect(y: -1)
                    .frame(height: Self.foot - 1, alignment: .top)
                    .clipped()
                    // 유리에 닿는 발에서 가장 또렷하고 앞으로 올수록 옅어진다.
                    .mask { LinearGradient(colors: [.black.opacity(0.4), .black.opacity(0.14)], startPoint: .top, endPoint: .bottom) }
                    .offset(y: Self.foot)
                    .allowsHitTesting(false)
            }
    }

    private var ledge: some View {
        LedgeShape()
            .fill(LinearGradient(colors: [.white.opacity(0.02), .white.opacity(0.13)], startPoint: .top, endPoint: .bottom))
            .frame(height: Self.foot + 13)
            .padding(.horizontal, 12)
    }

    private var front: some View {
        UnevenRoundedRectangle(bottomLeadingRadius: 2, bottomTrailingRadius: 2)
            .fill(LinearGradient(colors: [.white.opacity(0.17), .white.opacity(0.07)], startPoint: .top, endPoint: .bottom))
            .overlay(alignment: .top) { Color.white.opacity(0.3).frame(height: 1) }
            .frame(height: Self.edge)
            .shadow(color: .black.opacity(0.3), radius: 11, y: 14)
            .padding(.horizontal, 12)
            .allowsHitTesting(false)
    }
}

private nonisolated struct LedgeShape: Shape {
    func path(in rect: CGRect) -> Path {
        Path { path in
            path.addLines([
                CGPoint(x: rect.minX + 14, y: rect.minY), CGPoint(x: rect.maxX - 14, y: rect.minY),
                CGPoint(x: rect.maxX, y: rect.maxY), CGPoint(x: rect.minX, y: rect.maxY),
            ])
            path.closeSubpath()
        }
    }
}

/// 누르면 책을 꺼내듯 살짝 올라온다.
private struct BookButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .offset(y: configuration.isPressed ? -7 : 0)
            .animation(.spring(duration: 0.4, bounce: 0.35), value: configuration.isPressed)
    }
}
