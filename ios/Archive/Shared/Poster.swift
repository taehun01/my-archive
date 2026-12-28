import ArchiveCore
import SwiftUI

/// 2:3 포스터. 이미지가 없으면 제목과 카테고리 색으로 만든 천 표지를 보여 준다.
struct Poster: View {
    let url: String?
    let title: String
    let category: RecordCategory
    /// 화면에 보이는 폭. 받을 이미지의 크기를 고른다.
    let width: CGFloat
    var radius: CGFloat = 6
    @Environment(\.displayScale) private var displayScale
    @State private var loaded: (url: String, image: UIImage?)?

    var body: some View {
        let image = url.flatMap { PosterStore.shared.cached($0, pixelWidth: width * displayScale) ?? (loaded?.url == $0 ? loaded?.image : nil) }
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay {
                if let image {
                    Image(uiImage: image).resizable().scaledToFill()
                } else if url == nil || loaded?.url == url {
                    Cover(title: title, category: category)
                } else {
                    Color(white: 0.2)
                }
            }
            .clipShape(.rect(cornerRadius: radius))
            .task(id: url) {
                guard let url, image == nil else { return }
                let image = await PosterStore.shared.image(url, pixelWidth: width * displayScale)
                if !Task.isCancelled {
                    loaded = (url, image)
                }
            }
            .accessibilityHidden(true)
    }
}

/// 기록의 포스터. 포스터를 저장하지 않은 예전 기록은 화면에 보일 때 작품 정보에서 찾는다.
struct RecordPoster: View {
    let record: ArchiveRecord
    let width: CGFloat
    var radius: CGFloat = 6
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var found: String?

    var body: some View {
        Poster(url: record.poster.value ?? found, title: record.title, category: archive.category(record.categoryId), width: width, radius: radius)
            .task(id: record.id) {
                if record.poster.isMissing, let movie = record.movie {
                    found = try? await server.details(of: movie)?.reference.posterUrl.value
                }
            }
    }
}

private struct Cover: View {
    let title: String
    let category: RecordCategory

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            VStack(alignment: .leading) {
                Text(title)
                    .font(.system(size: min(48, max(11, width * 0.135)), weight: .bold))
                    .lineLimit(5)
                Spacer(minLength: 0)
                Image(systemName: category.symbol)
                    .font(.system(size: width * 0.14))
                    .opacity(0.6)
            }
            .padding(.leading, width * 0.15)
            .padding([.top, .trailing, .bottom], width * 0.1)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(alignment: .leading) {
                // 책등이 접히는 자리.
                LinearGradient(colors: [.black.opacity(0.32), .white.opacity(0.1), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: width * 0.09)
            }
            .background(Color(hex: 0x1D1D1E).mix(with: category.tint, by: 0.34))
        }
        .foregroundStyle(.white)
    }
}
