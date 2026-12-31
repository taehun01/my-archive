import ArchiveCore
import CryptoKit
import Observation
import UIKit

/// 포스터를 받아 줄이고, 본 것은 기기에 두어 오프라인에서도 보이게 한다. iOS가 공간이 부족해 지우면 다시 받는다.
@Observable
final class PosterStore {
    static let shared = PosterStore()
    private let memory = NSCache<NSString, UIImage>()
    /// 크기와 상관없이 지금까지 받은 가장 큰 이미지.
    private let previews = NSCache<NSString, UIImage>()
    @ObservationIgnored private var loads: [String: Task<Loaded?, Never>] = [:]
    /// 인터넷이 이어질 때마다 바뀐다. 화면에 있는 포스터 가운데 받지 못한 것을 다시 받는다.
    private(set) var attempt = 0

    private nonisolated struct Loaded: Sendable {
        let image: UIImage
        /// 원하던 크기를 받지 못해 기기에 있던 다른 크기를 쓴 것.
        var isSubstitute = false
    }

    private init() {
        memory.totalCostLimit = 150_000_000
        previews.totalCostLimit = 80_000_000
        Task { await Self.trim() }
    }

    func retry() { attempt += 1 }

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
        if let load = loads[key] { return await load.value?.image }
        let load = Task { await Self.load(url, pixelWidth: pixelWidth) }
        loads[key] = load
        let loaded = await load.value
        loads[key] = nil
        guard let loaded else { return nil }
        let image = loaded.image
        let cost = Int(image.size.width * image.size.height * 4)
        // 대신 쓴 이미지는 남기지 않아, 다음에 보일 때 원하던 크기를 다시 받는다.
        if !loaded.isSubstitute {
            memory.setObject(image, forKey: key as NSString, cost: cost)
        }
        if image.size.width > preview(url)?.size.width ?? 0 {
            previews.setObject(image, forKey: url as NSString, cost: cost)
        }
        return image
    }

    private static func key(_ url: String, _ pixelWidth: CGFloat) -> String { "\(Int(pixelWidth)) \(url)" }

    private nonisolated static let folder = URL.cachesDirectory.appending(path: "posters")
    private nonisolated static let limit = 1500
    /// 예스24의 표지는 잠시만 두어도 되므로, 본 때와 상관없이 받은 지 오래되면 지운다.
    private nonisolated static let yes24Prefix = "yes24-"
    private nonisolated static let yes24Lifetime = 30.0 * 86_400

    @concurrent
    private nonisolated static func load(_ url: String, pixelWidth: CGFloat) async -> Loaded? {
        if PosterURL.isData(url) {
            return PosterURL.decodeData(url).flatMap { shrink($0, pixelWidth) }.map { Loaded(image: $0) }
        }
        for candidate in PosterURL.candidates(for: url, pixelWidth: pixelWidth) {
            if let image = saved(candidate, pixelWidth) { return Loaded(image: image) }
            guard let remote = URL(string: candidate), let (data, response) = try? await URLSession.shared.data(from: remote),
                  (response as? HTTPURLResponse)?.statusCode == 200, let image = shrink(data, pixelWidth) else { continue }
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try? data.write(to: file(for: candidate), options: .atomic)
            return Loaded(image: image)
        }
        // 인터넷이 없으면 다른 화면에서 본 크기라도 보여 준다.
        return PosterURL.otherSizes(of: url).lazy.compactMap { saved($0, pixelWidth) }.first.map { Loaded(image: $0, isSubstitute: true) }
    }

    private nonisolated static func file(for url: String) -> URL {
        folder.appending(path: (PosterURL.isYes24(url) ? yes24Prefix : "") + SHA256.hash(data: Data(url.utf8)).map { String(format: "%02x", $0) }.joined())
    }

    /// 기기에 둔 포스터. 본 때를 적어 두어 자주 보는 포스터가 먼저 지워지지 않게 한다.
    private nonisolated static func saved(_ url: String, _ pixelWidth: CGFloat) -> UIImage? {
        let file = file(for: url)
        let isYes24 = PosterURL.isYes24(url)
        guard !isYes24 || !isExpired(file), let data = try? Data(contentsOf: file), let image = shrink(data, pixelWidth) else { return nil }
        if !isYes24 {
            try? FileManager.default.setAttributes([.modificationDate: Date.now], ofItemAtPath: file.path(percentEncoded: false))
        }
        return image
    }

    private nonisolated static func isExpired(_ file: URL) -> Bool {
        let date = try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        return date.map { Date.now.timeIntervalSince($0) > yes24Lifetime } ?? false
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

    /// 본 지 오래된 것부터 지운다.
    @concurrent
    private nonisolated static func trim() async {
        var files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        files.removeAll { file in
            guard file.lastPathComponent.hasPrefix(yes24Prefix), isExpired(file) else { return false }
            return (try? FileManager.default.removeItem(at: file)) != nil
        }
        guard files.count > limit else { return }
        let dated = files.map { ($0, (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }
        for (file, _) in dated.sorted(by: { $0.1 < $1.1 }).prefix(files.count - limit) {
            try? FileManager.default.removeItem(at: file)
        }
    }
}
