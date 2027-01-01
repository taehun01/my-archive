import ArchiveCore
import SwiftUI

/// 카테고리의 아이콘과 색. 웹에서 저장한 이모지와 색 id를 화면의 모습으로 바꾼다.
extension RecordCategory {
    var symbol: String { Self.styles[icon]?.symbol ?? "star" }

    var tint: Color {
        Self.colors[color ?? ""] ?? Self.colors[Self.styles[icon]?.color ?? ""] ?? Self.colors["rose"]!
    }

    private static let styles: [String: (symbol: String, color: String)] = [
        "🎬": ("movieclapper", "rose"), "📺": ("tv", "lavender"), "🎨": ("paintpalette", "apricot"),
        "📚": ("books.vertical", "sage"), "🎮": ("gamecontroller", "mist"), "📡": ("antenna.radiowaves.left.and.right", "plum"),
        "🎵": ("music.note", "teal"), "🎭": ("theatermasks", "terracotta"), "🏆": ("trophy", "amber"),
        "📷": ("camera", "olive"), "✈️": ("airplane", "teal"), "⭐": ("star", "amber"),
    ]

    private static let colors: [String: Color] = [
        "rose": Color(hex: 0xFF6B81), "terracotta": Color(hex: 0xFF8552), "apricot": Color(hex: 0xFFB454), "amber": Color(hex: 0xFFE066),
        "olive": Color(hex: 0xB9F05A), "sage": Color(hex: 0x4BE3A3), "teal": Color(hex: 0x45E6E6), "mist": Color(hex: 0x5CC4FF),
        "lavender": Color(hex: 0xB193FF), "plum": Color(hex: 0xFF7ED1),
    ]
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }

    /// 서재의 바탕색. 웹의 --bg와 같다.
    static let room = Color(hex: 0x141416)
    /// 비스듬히 선 포스터를 덮는 어둠.
    static let shade = Color(hex: 0x0D0D0E)
    /// 번지는 빛 위에 놓이는 흐린 글자. 밝은 포스터에서도 읽히게 조금 더 밝다.
    static let inkOnGlow = Color.white.opacity(0.82)
    /// 별점에만 쓰는 황동색.
    static let brass = Color(hex: 0xE2B866)
}
