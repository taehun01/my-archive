/// 기록이 이 아이폰에만 있으므로, 파일로 내보낸 지 오래됐으면 설정에서 알린다.
public enum BackupReminder {
    /// 마지막으로 내보낸 뒤 다시 알릴 때까지의 날수.
    static let interval = 30
    /// 이만큼은 쌓여야 알린다.
    static let minimum = 10

    /// 아직 파일로 내보내지 않은 새 기록의 수. 알릴 때가 아니면 nil.
    public static func pendingCount(_ records: [ArchiveRecord], lastExport: String?, today: String = CalendarDate.today()) -> Int? {
        guard let lastExport, CalendarDate.isValid(lastExport) else { return records.count >= minimum ? records.count : nil }
        guard CalendarDate.days(from: lastExport, to: today) >= interval else { return nil }
        let count = records.count { $0.createdAt.prefix(10) > lastExport }
        return count >= minimum ? count : nil
    }
}
