/// 저장된 JSON의 값. 웹 앱은 '없음'(아직 모름)과 null(없다고 확인했거나 일부러 뺌)을 구분하므로 그대로 지킨다.
public enum Stored<Value> {
    case missing
    case null
    case value(Value)

    /// nil이면 null로 본다.
    public init(_ value: Value?) {
        self = value.map(Stored.value) ?? .null
    }

    public var value: Value? {
        if case .value(let value) = self { value } else { nil }
    }

    public var isMissing: Bool {
        if case .missing = self { true } else { false }
    }
}

extension Stored: Equatable where Value: Equatable {}
extension Stored: Sendable where Value: Sendable {}

extension KeyedDecodingContainer {
    /// 형식이 다르거나 조건에 맞지 않는 값은 없는 것으로 본다.
    func lenient<Value: Decodable>(_ type: Value.Type, _ key: Key, where isValid: (Value) -> Bool = { _ in true }) -> Value? {
        guard let value = try? decodeIfPresent(type, forKey: key), isValid(value) else { return nil }
        return value
    }

    func stored<Value: Decodable>(_ type: Value.Type, _ key: Key, where isValid: (Value) -> Bool) -> Stored<Value> {
        guard contains(key) else { return .missing }
        if (try? decodeNil(forKey: key)) == true { return .null }
        return lenient(type, key, where: isValid).map(Stored.value) ?? .missing
    }
}

extension KeyedEncodingContainer {
    mutating func encode<Value: Encodable>(_ stored: Stored<Value>, forKey key: Key) throws {
        switch stored {
        case .missing: break
        case .null: try encodeNil(forKey: key)
        case .value(let value): try encode(value, forKey: key)
        }
    }
}
