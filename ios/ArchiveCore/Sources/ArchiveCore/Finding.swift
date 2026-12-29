/// 진열장에서 찾는 말과 기록을 견주는 기준. 띄어쓰기, 대소문자, 문장 부호는 무시하고, 첫소리(ㄱㅅㅊ)나 다 적지 않은 글자(기새)로도 찾는다.
import Foundation

extension [ArchiveRecord] {
    /// 제목과 시즌, 만든 사람과 출연진의 이름에서 찾는다. 찾는 말이 비어 있으면 모두 남긴다.
    public func matching(_ query: String) -> [ArchiveRecord] {
        guard !query.isBlank else { return self }
        let key = FindKey(query)
        // 부호만 적었으면 적은 그대로 찾는다.
        guard !key.letters.isEmpty else { return filter { $0.title.contains(query.trimmed) } }
        return filter { record in
            if FindKey(record.title + (record.notes?.season ?? "")).contains(key) { return true }
            // 한 글자로 이름까지 찾으면 거의 모든 작품이 나온다.
            return key.letters.count > 1 && record.people.contains { FindKey($0).contains(key) }
        }
    }
}

private extension ArchiveRecord {
    var people: [String] {
        guard let movieMetadata else { return [] }
        return [movieMetadata.directors, movieMetadata.cast, movieMetadata.authors, movieMetadata.developers].compactMap(\.self).flatMap(\.self)
    }
}

private struct FindKey {
    let letters: [UInt32]

    init(_ text: String) {
        letters = text.lowercased().precomposedStringWithCanonicalMapping.unicodeScalars
            .filter { $0.properties.isAlphabetic || $0.properties.numericType != nil }.map(\.value)
    }

    func contains(_ query: FindKey) -> Bool {
        let count = query.letters.count
        guard letters.count >= count else { return false }
        return (0...letters.count - count).contains { start in
            (0..<count).allSatisfy { Self.matches(query.letters[$0], letters[start + $0], isLast: $0 == count - 1) }
        }
    }

    private static let syllables: ClosedRange<UInt32> = 0xAC00...0xD7A3
    private static let initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ".unicodeScalars.map(\.value)

    private static func matches(_ typed: UInt32, _ letter: UInt32, isLast: Bool) -> Bool {
        if typed == letter { return true }
        guard syllables.contains(letter) else { return false }
        let index = letter - syllables.lowerBound
        guard syllables.contains(typed) else { return typed == initials[Int(index / 588)] }
        // 마지막 글자는 아직 받침을 적지 않았을 수 있다.
        let typedIndex = typed - syllables.lowerBound
        return isLast && typedIndex % 28 == 0 && typedIndex / 28 == index / 28
    }
}
