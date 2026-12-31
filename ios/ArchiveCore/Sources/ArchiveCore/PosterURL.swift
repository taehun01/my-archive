import Foundation

/// 포스터 주소. 직접 고른 사진은 data URL로 기록 안에 저장한다.
public enum PosterURL {
    /// 웹 앱과 서버가 받아들이는 data URL의 길이.
    public static let maxDataLength = 350_000
    private static let tmdbWidths = [154, 185, 342, 500, 780]

    public static func isValid(_ url: String) -> Bool {
        if isData(url) {
            return url.utf8.count <= maxDataLength && url.prefix(40).firstMatch(of: /^data:image\/(?:jpeg|png|webp|gif);base64,/) != nil
        }
        guard let parsed = URL(string: url) else { return false }
        return parsed.scheme?.lowercased() == "https" && parsed.host()?.isEmpty == false
    }

    public static func isData(_ url: String) -> Bool { url.hasPrefix("data:") }

    public static func decodeData(_ url: String) -> Data? {
        guard isData(url), let comma = url.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(url[url.index(after: comma)...]))
    }

    /// 큰 이미지, 저장된 이미지, Steam 가로 이미지 순서로 시도한다. 저장된 주소는 작은 이미지라 크게 보여 줄 때만 바꾼다.
    public static func candidates(for url: String, pixelWidth: Double) -> [String] {
        var urls = [sized(url, pixelWidth: pixelWidth), url]
        if url.hasSuffix("/library_600x900.jpg") {
            urls.append(url.replacing("/library_600x900.jpg", with: "/header.jpg"))
        }
        return urls.enumerated().filter { index, item in !urls[..<index].contains(item) }.map(\.element)
    }

    /// 같은 이미지의 다른 크기. 큰 것부터. 인터넷이 없을 때 받아 둔 것이 있는지 찾는다.
    public static func otherSizes(of url: String) -> [String] {
        if let match = url.wholeMatch(of: yes24Sizes) { return ["\(match.1)XL", "\(match.1)L"] }
        guard let match = url.wholeMatch(of: tmdb) else { return [] }
        return tmdbWidths.reversed().map { "\(match.1)w\($0)\(match.2)" }
    }

    private static var tmdb: Regex<(Substring, Substring, Substring)> { /(https:\/\/image\.tmdb\.org\/t\/p\/)w[0-9]+(\/.+)/ }

    /// 예스24의 책 표지. 주소를 저장하지 않고 상품번호로 만든다.
    public static func yes24(_ id: Int) -> String { "https://image.yes24.com/goods/\(id)/L" }

    public static func isYes24(_ url: String) -> Bool { url.hasPrefix("https://image.yes24.com/") }

    private static var yes24Sizes: Regex<(Substring, Substring)> { /(https:\/\/image\.yes24\.com\/goods\/[0-9]+\/)X?L/ }

    private static func sized(_ url: String, pixelWidth: Double) -> String {
        if let match = url.wholeMatch(of: tmdb) {
            let width = tmdbWidths.first { Double($0) >= pixelWidth * 0.8 } ?? 780
            return "\(match.1)w\(width)\(match.2)"
        }
        if pixelWidth > 320, let match = url.wholeMatch(of: yes24Sizes) {
            return "\(match.1)XL"
        }
        return url
    }
}
