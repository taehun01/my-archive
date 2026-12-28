import ArchiveCore
import CoreImage
import SwiftUI

/// 포스터를 크게 흐려 화면 뒤에 비추는 빛. 작은 이미지를 한 번만 흐려 두고 늘려 쓴다. 포스터가 없으면 카테고리 색을 비춘다.
struct PosterGlow: View {
    let record: ArchiveRecord?
    @Environment(Archive.self) private var archive
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var light: Light?

    /// 화면 위로 넘치는 높이. 제목 막대와 상태 막대 뒤, 끌어내린 자리까지 빛이 이어진다.
    private static let spill: CGFloat = 400

    var body: some View {
        ZStack {
            if let light {
                Group {
                    switch light {
                    case .image(_, let image): Image(uiImage: image).resizable().interpolation(.high)
                    case .color(let color): color.opacity(0.35)
                    }
                }
                .id(light)
                .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: Self.spill + 760)
        .mask {
            LinearGradient(stops: [.init(color: .black, location: 0.62), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom)
        }
        .offset(y: -Self.spill)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task(id: record) { await show() }
    }

    private func show() async {
        guard let record else {
            light = nil
            return
        }
        // 빠르게 넘기는 동안에는 바꾸지 않는다.
        if light != nil {
            try? await Task.sleep(for: .milliseconds(120))
        }
        var next = Light.color(archive.category(record.categoryId).tint)
        if let url = record.poster.value, let image = await Self.image(for: url) {
            next = .image(url, image)
        }
        if !Task.isCancelled, next != light {
            withAnimation(reduceMotion ? nil : .easeOut(duration: 0.3)) { light = next }
        }
    }

    private enum Light: Hashable {
        case image(String, UIImage)
        case color(Color)
    }

    private static let cache = NSCache<NSString, UIImage>()

    private static func image(for url: String) async -> UIImage? {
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
        let extent = CGRect(x: 0, y: 0, width: 60, height: 90)
        let (light, gray) = (0.44, (0.299, 0.587, 0.114))
        func row(_ red: Double, _ green: Double, _ blue: Double) -> CIVector {
            CIVector(x: light * (red * 1.2 - 0.7 * gray.0), y: light * (green * 1.2 - 0.7 * gray.1), z: light * (blue * 1.2 - 0.7 * gray.2), w: 0)
        }
        let result = small.clampedToExtent()
            .applyingGaussianBlur(sigma: 9)
            .applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": row(1, 0, 0), "inputGVector": row(0, 1, 0), "inputBVector": row(0, 0, 1),
                "inputBiasVector": CIVector(x: light * 0.25, y: light * 0.25, z: light * 0.25, w: 0),
            ])
            .cropped(to: extent)
        return context.createCGImage(result, from: extent).map { UIImage(cgImage: $0) }
    }
}
