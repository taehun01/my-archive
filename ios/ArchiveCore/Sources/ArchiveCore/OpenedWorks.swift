/// 상세 화면에서 넘겨 보는 기록들과 지금 보고 있는 자리.
public struct OpenedWorks: Equatable, Sendable {
    /// 좌우로 넘길 순서.
    public private(set) var ids: [String]
    /// 보고 있는 기록.
    public var current: String?
    /// 보고 있는 작품의 기록. 하나를 지웠을 때 남은 기록으로 옮긴다.
    private var workIds: [String] = []

    public init(ids: [String], current: String) {
        self.ids = ids
        self.current = current
    }

    /// 보고 있는 작품의 기록을 기억한다. 다른 작품으로 넘길 때마다 부른다.
    @MainActor
    public mutating func rememberWork(in archive: Archive) {
        if let record = current.flatMap({ archive.find($0) }) {
            workIds = archive.sameWork(as: record).map(\.id)
        }
    }

    /// 보던 기록이 여기나 다른 기기에서 지워졌으면 같은 작품의 남은 기록으로 옮긴다. 남은 기록이 없으면 false.
    @MainActor
    public mutating func keepRecord(in archive: Archive) -> Bool {
        if let gone = current, archive.find(gone) == nil {
            guard let next = workIds.first(where: { archive.find($0) != nil }) else { return false }
            if !ids.contains(next) {
                ids = ids.map { $0 == gone ? next : $0 }
            }
            current = next
        }
        rememberWork(in: archive)
        return true
    }
}
