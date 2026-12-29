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
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var loaded: (url: String, image: UIImage?)?

    var body: some View {
        let image = url.flatMap { PosterStore.shared.cached($0, pixelWidth: width * displayScale) ?? (loaded?.url == $0 ? loaded?.image : nil) }
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay {
                if let image {
                    Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
                } else if let preview = url.flatMap({ PosterStore.shared.preview($0) }) {
                    Image(uiImage: preview).resizable().scaledToFill()
                } else if url == nil || loaded?.url == url {
                    Cover(title: title, category: category)
                } else {
                    // 받는 동안 은은하게 밝아졌다 어두워진다.
                    Color(white: 0.2).phaseAnimator([0, 0.09]) { $0.overlay(.white.opacity($1)) } animation: { _ in
                        reduceMotion ? nil : .easeInOut(duration: 1.4)
                    }
                }
            }
            .clipShape(.rect(cornerRadius: radius))
            .task(id: PosterRequest(url: url, attempt: PosterStore.shared.attempt)) {
                guard let url, image == nil else { return }
                let isBlank = PosterStore.shared.preview(url) == nil
                let image = await PosterStore.shared.image(url, pixelWidth: width * displayScale)
                if !Task.isCancelled {
                    withAnimation(isBlank ? .easeOut(duration: 0.3) : nil) { loaded = (url, image) }
                }
            }
            .accessibilityHidden(true)
    }
}

/// 주소가 바뀌거나 인터넷이 다시 이어지면 포스터를 새로 받는다.
struct PosterRequest: Equatable {
    let url: String?
    let attempt: Int
}

/// 포스터를 누르면 살짝 눌렸다가 튕겨 돌아온다.
struct PosterButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.95 : 1)
            .animation(.spring(duration: 0.4, bounce: 0.35), value: configuration.isPressed)
    }
}

/// 기록의 포스터. 포스터를 저장하지 않은 예전 기록은 화면에 보일 때 작품 정보에서 찾는다.
struct RecordPoster: View {
    let record: ArchiveRecord
    let width: CGFloat
    var radius: CGFloat = 6
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    /// 찾은 주소. 다른 화면에서 다시 찾지 않게 함께 쓴다.
    private static var foundURLs: [String: String] = [:]
    @State private var found: String?

    var body: some View {
        Poster(url: record.poster.value ?? found ?? Self.foundURLs[record.id], title: record.title, category: archive.category(record.categoryId), width: width, radius: radius)
            .task(id: record.id) {
                if record.poster.isMissing, Self.foundURLs[record.id] == nil, let movie = record.movie {
                    found = try? await server.details(of: movie)?.reference.posterUrl.value
                    Self.foundURLs[record.id] = found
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
