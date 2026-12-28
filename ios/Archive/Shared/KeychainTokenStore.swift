import ArchiveCore
import Foundation
import Security

/// 서버가 준 연결 증표를 이 기기의 키체인에만 둔다.
final class KeychainTokenStore: TokenStore {
    private let query: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: "my-archive",
        kSecAttrAccount: "access",
    ]

    var token: String? {
        get {
            var result: CFTypeRef?
            let status = SecItemCopyMatching(query.merging([kSecReturnData: true]) { $1 } as CFDictionary, &result)
            return status == errSecSuccess ? (result as? Data).map { String(decoding: $0, as: UTF8.self) } : nil
        }
        set {
            SecItemDelete(query as CFDictionary)
            if let newValue {
                SecItemAdd(query.merging([
                    kSecValueData: Data(newValue.utf8),
                    kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
                ]) { $1 } as CFDictionary, nil)
            }
        }
    }
}
