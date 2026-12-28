import ArchiveCore
import CoreImage
import SwiftUI

/// 포스터를 크게 흐려 화면 뒤에 비추는 빛. 넘기는 손을 따라 앞뒤 작품의 빛이 이어서 섞인다. 홈과 상세 화면이 함께 쓴다.
struct PosterGlow: View {
    let records: [ArchiveRecord]
    let current: String?
    let flip: Flip

    /// 화면 위로 넘치는 높이. 제목 막대와 상태 막대 뒤, 끌어내린 자리까지 빛이 이어진다.
    private static let spill: CGFloat = 390
    private static let height: CGFloat = 860

    var body: some View {
        let index = records.firstIndex { $0.id == current } ?? 0
        let position = flip.position(near: index, count: records.count)
        let lower = Int(position)
        ZStack {
            // 앞 작품의 빛 위로 다음 작품의 빛이 넘긴 만큼 덮인다.
            ZStack {
                ForEach(Array(records.enumerated().dropFirst(lower).prefix(2)), id: \.element.id) { index, record in
                    PosterLight(record: record).opacity(index == lower ? 1 : position - Double(lower)).zIndex(Double(index))
                }
            }
            // 다른 작품들로 바뀌면 손의 움직임과 이어지지 않으므로 서서히 바꾼다.
            .id(records.map(\.id))
            .transition(.asymmetric(insertion: .opacity.animation(.easeOut(duration: 0.3)),
                                    removal: .opacity.animation(.easeOut(duration: 0.3).delay(0.2))))
        }
        .frame(maxWidth: .infinity)
        .frame(height: Self.spill + Self.height)
        .mask {
            LinearGradient(stops: [.init(color: .black, location: (Self.spill + Self.height * 0.58) / (Self.spill + Self.height)), .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .offset(y: -Self.spill)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task(id: current) {
            // 이웃의 빛을 미리 만들어 넘기자마자 비춘다.
            for neighbor in [index + 1, index - 1, index + 2, index - 2] where records.indices.contains(neighbor) {
                guard !Task.isCancelled else { return }
                if let url = records[neighbor].poster.value { _ = await PosterLight.image(for: url) }
            }
        }
    }
}

/// 넘기는 포스터의 지금 자리. 움직이는 동안 계속 바뀌므로 빛만 읽는다.
@Observable
final class Flip {
    var offset: Double?

    /// 목록이 바뀐 직후처럼 자리가 가운데 작품과 맞지 않으면 가운데 작품을 따른다.
    func position(near index: Int, count: Int) -> Double {
        guard let offset, abs(offset - Double(index)) <= 1 else { return Double(index) }
        return min(Double(max(0, count - 1)), max(0, offset))
    }
}

/// 작품 하나의 빛. 작은 이미지를 한 번만 흐려 두고 늘려 쓴다. 포스터가 없으면 카테고리 색을 비춘다.
private struct PosterLight: View {
    let record: ArchiveRecord
    @Environment(Archive.self) private var archive
    @State private var loaded: (url: String, image: UIImage?)?

    var body: some View {
        let url = record.poster.value
        let image = url.flatMap { Self.cache.object(forKey: $0 as NSString) ?? (loaded?.url == $0 ? loaded?.image : nil) }
        ZStack {
            if let image {
                Image(uiImage: image).resizable().interpolation(.high).transition(.opacity)
            } else if url == nil || loaded?.url == url {
                // 겹친 빛이 비치지 않게 바탕색 위에 깐다.
                archive.category(record.categoryId).tint.opacity(0.35).background(Color.room)
            }
        }
        .task(id: url) {
            guard let url, image == nil else { return }
            let image = await Self.image(for: url)
            if !Task.isCancelled {
                withAnimation(.easeOut(duration: 0.3)) { loaded = (url, image) }
            }
        }
    }

    private static let cache = NSCache<NSString, UIImage>()

    static func image(for url: String) async -> UIImage? {
        if let image = cache.object(forKey: url as NSString) { return image }
        guard let poster = await PosterStore.shared.image(url, pixelWidth: 154), let image = await blur(poster) else { return nil }
        cache.setObject(image, forKey: url as NSString)
        return image
    }

    private nonisolated static let context = CIContext(options: [.workingColorSpace: NSNull()])

    /// 대비를 줄이고 채도를 올려 어두운 포스터도 빛나고, 밝은 포스터에서도 글자가 읽히게 한다.
    /// 결과 = 0.44 × (1.2 × 색 + 0.25 - 0.7 × 명도)
    @concurrent
    private nonisolated static func blur(_ poster: UIImage) async -> UIImage? {
        guard let source = poster.cgImage else { return nil }
        let image = CIImage(cgImage: source)
        let small = image.transformed(by: .init(scaleX: 60 / image.extent.width, y: 90 / image.extent.height))
        // 포스터의 가운데를 화면 폭에 맞추고, 화면 위로 넘치는 자리는 포스터 윗단의 색으로 채운다.
        let extent = CGRect(x: 11, y: 5, width: 38, height: 116)
        let (light, gray) = (0.44, (0.299, 0.587, 0.114))
        func row(_ red: Double, _ green: Double, _ blue: Double) -> CIVector {
            CIVector(x: light * (red * 1.2 - 0.7 * gray.0), y: light * (green * 1.2 - 0.7 * gray.1), z: light * (blue * 1.2 - 0.7 * gray.2), w: 0)
        }
        let result = small.clampedToExtent()
            .applyingGaussianBlur(sigma: 6)
            .applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": row(1, 0, 0), "inputGVector": row(0, 1, 0), "inputBVector": row(0, 0, 1),
                "inputBiasVector": CIVector(x: light * 0.25, y: light * 0.25, z: light * 0.25, w: 0),
            ])
            .cropped(to: extent)
        // 크게 늘려도 어두운 색에 띠가 지지 않게 색을 더 잘게 나눠 담는다.
        return context.createCGImage(result, from: extent, format: .RGBAh, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)).map { UIImage(cgImage: $0) }
    }
}
