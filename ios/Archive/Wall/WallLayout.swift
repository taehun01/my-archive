import ArchiveCore
import SwiftUI

/// 진열장에 기록을 놓는 모양.
enum WallLayout: String, CaseIterable {
    case grid, large, list

    var label: String {
        switch self {
        case .grid: "격자"
        case .large: "크게"
        case .list: "목록"
        }
    }

    var symbol: String {
        switch self {
        case .grid: "square.grid.3x3"
        case .large: "square.grid.2x2"
        case .list: "list.bullet"
        }
    }

    var columns: [GridItem] {
        switch self {
        case .grid: [GridItem(.adaptive(minimum: 100), spacing: 12, alignment: .top)]
        case .large: [GridItem(.adaptive(minimum: 150), spacing: 18, alignment: .top)]
        case .list: [GridItem(.flexible())]
        }
    }

    var spacing: CGFloat {
        switch self {
        case .grid: 20
        case .large: 26
        case .list: 14
        }
    }
}

extension RecordOrder {
    var label: String {
        switch self {
        case .recent: "최근 본 순"
        case .oldest: "오래전에 본 순"
        case .added: "추가한 순"
        case .title: "제목순"
        case .release: "출시 연도순"
        case .rating: "평점순"
        }
    }

    var symbol: String {
        switch self {
        case .recent: "calendar"
        case .oldest: "clock.arrow.circlepath"
        case .added: "tray.and.arrow.down"
        case .title: "textformat"
        case .release: "sparkles"
        case .rating: "star"
        }
    }
}
