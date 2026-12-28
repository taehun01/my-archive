import ArchiveCore
import CryptoKit
import UIKit

/// 포스터를 받아 줄이고, 본 것은 기기에 두어 오프라인에서도 보이게 한다. iOS가 공간이 부족해 지우면 다시 받는다.
final class PosterStore {
    static let shared = PosterStore()
    private let memory = NSCache<NSString, UIImage>()
    /// 크기와 상관없이 마지막으로 받은 이미지.
    private let previews = NSCache<NSString, UIImage>()
    private var loads: [String: Task<UIImage?, Never>] = [:]

    private init() {
        memory.totalCostLimit = 150_000_000
        previews.countLimit = 200
        Task { await Self.trim() }
    }

    func cached(_ url: String, pixelWidth: CGFloat) -> UIImage? {
        memory.object(forKey: Self.key(url, pixelWidth) as NSString)
    }

    /// 맞는 크기를 받는 동안 대신 보여 줄 다른 크기의 이미지.
    func preview(_ url: String) -> UIImage? {
        previews.object(forKey: url as NSString)
    }

    /// 받지 못하면 nil. 다음에 보일 때 다시 시도한다.
    func image(_ url: String, pixelWidth: CGFloat) async -> UIImage? {
        if let image = cached(url, pixelWidth: pixelWidth) { return image }
        let key = Self.key(url, pixelWidth)
        if let load = loads[key] { return await load.value }
        let load = Task { await Self.load(url, pixelWidth: pixelWidth) }
        loads[key] = load
        let image = await load.value
        loads[key] = nil
        if let image {
            memory.setObject(image, forKey: key as NSString, cost: Int(image.size.width * image.size.height * 4))
            previews.setObject(image, forKey: url as NSString)
        }
        return image
    }

    private static func key(_ url: String, _ pixelWidth: CGFloat) -> String { "\(Int(pixelWidth)) \(url)" }

    private nonisolated static let folder = URL.cachesDirectory.appending(path: "posters")
    private nonisolated static let limit = 600

    @concurrent
    private nonisolated static func load(_ url: String, pixelWidth: CGFloat) async -> UIImage? {
        if PosterURL.isData(url) {
            return PosterURL.decodeData(url).flatMap { shrink($0, pixelWidth) }
        }
        for candidate in PosterURL.candidates(for: url, pixelWidth: pixelWidth) {
            let name = SHA256.hash(data: Data(candidate.utf8)).map { String(format: "%02x", $0) }.joined()
            let file = folder.appending(path: name)
            if let data = try? Data(contentsOf: file), let image = shrink(data, pixelWidth) {
                return image
            }
            guard let remote = URL(string: candidate), let (data, response) = try? await URLSession.shared.data(from: remote),
                  (response as? HTTPURLResponse)?.statusCode == 200, let image = shrink(data, pixelWidth) else { continue }
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try? data.write(to: file, options: .atomic)
            return image
        }
        return nil
    }

    /// 보여 줄 크기로 미리 풀어 두어 넘길 때 끊기지 않게 한다.
    private nonisolated static func shrink(_ data: Data, _ pixelWidth: CGFloat) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                  kCGImageSourceCreateThumbnailFromImageAlways: true,
                  kCGImageSourceCreateThumbnailWithTransform: true,
                  kCGImageSourceShouldCacheImmediately: true,
                  kCGImageSourceThumbnailMaxPixelSize: pixelWidth * 1.6,
              ] as CFDictionary) else { return nil }
        return UIImage(cgImage: image)
    }

    /// 오래된 것부터 지운다.
    @concurrent
    private nonisolated static func trim() async {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        guard files.count > limit else { return }
        let dated = files.map { ($0, (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }
        for (file, _) in dated.sorted(by: { $0.1 < $1.1 }).prefix(files.count - limit) {
            try? FileManager.default.removeItem(at: file)
        }
    }
}
