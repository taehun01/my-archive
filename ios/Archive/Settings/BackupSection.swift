import ArchiveCore
import SwiftUI
import UniformTypeIdentifiers

/// 모든 기록을 파일로 내보내고, 내보낸 파일을 다시 불러온다.
struct BackupSection: View {
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today
    @AppStorage(SettingKey.lastExport) private var lastExport: String?
    @State private var file: BackupFile?
    @State private var isImporting = false
    @State private var plan: RestorePlan?
    @State private var notice: Notice?

    private struct Notice {
        let title: String
        var message = ""
    }

    var body: some View {
        Section {
            if let count = BackupReminder.pendingCount(archive.allRecords, lastExport: lastExport, today: today) {
                Label {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("기록을 파일로 남겨 두세요").font(.subheadline.bold())
                        Text(lastExport == nil
                            ? "기록 \(count.formatted())개가 이 아이폰에만 있어요."
                            : "마지막으로 내보낸 뒤 기록 \(count.formatted())개가 늘었어요.")
                            .font(.footnote)
                            .foregroundStyle(Color.inkOnGlow)
                    }
                } icon: {
                    Image(systemName: "externaldrive")
                }
                .accessibilityElement(children: .combine)
            }
            Button("파일로 내보내기", action: export)
                .disabled(archive.allRecords.isEmpty && archive.allWishes.isEmpty && archive.unreadableCount == 0)
                .fileExporter(isPresented: isPresented($file), document: file, contentType: .json,
                              defaultFilename: "내 서재 \(CalendarDate.today())") { result in
                    switch result {
                    case .success:
                        lastExport = CalendarDate.today()
                        notice = Notice(title: "기록을 파일로 내보냈어요")
                    case .failure: notice = Notice(title: "내보내지 못했어요", message: "저장 공간을 확인하고 다시 시도해 주세요.")
                    }
                }
            Button("파일에서 불러오기") { isImporting = true }
                .fileImporter(isPresented: $isImporting, allowedContentTypes: [.json]) { result in
                    // 고르는 화면을 닫는 중에는 다음 창이 뜨지 않을 수 있어 닫힌 뒤에 연다.
                    Task { read(result) }
                }
                .confirmationDialog("기록 \(plan?.totalCount.formatted() ?? "")개가 든 파일이에요", isPresented: isPresented($plan),
                                    titleVisibility: .visible, presenting: plan) { plan in
                    if plan.newCount + plan.newWishCount > 0 {
                        Button("없는 \(plan.newText)만 추가") { restore(plan, isOverwriting: false) }
                    }
                    if plan.changedCount > 0 {
                        Button("다른 기록 \(plan.changedCount.formatted())개도 파일 내용으로 바꾸기", role: .destructive) { restore(plan, isOverwriting: true) }
                    }
                } message: { plan in
                    Text(plan.changedCount > 0
                        ? "이 아이폰의 기록 \(plan.changedCount.formatted())개가 파일과 달라요. 파일 내용으로 바꾸면 되돌릴 수 없어요."
                        : "이 아이폰에 있는 기록은 그대로 두어요.")
                }
        } header: {
            Text("기록 파일")
        } footer: {
            Text(exported + "앱을 지우면 기록도 함께 지워져요. 가끔 파일로 내보내 iCloud Drive처럼 아이폰 밖에 두세요. 직접 올린 사진도 파일에 들어가요.")
        }
        .alert(notice?.title ?? "", isPresented: isPresented($notice), presenting: notice) { _ in } message: { Text($0.message) }
    }

    private var exported: String {
        guard let lastExport, CalendarDate.isValid(lastExport) else { return "" }
        return "마지막으로 내보낸 날: \(CalendarDate.format(lastExport, today: today)) (\(CalendarDate.formatAgo(lastExport, today: today)))\n"
    }

    private func isPresented<Value>(_ value: Binding<Value?>) -> Binding<Bool> {
        Binding { value.wrappedValue != nil } set: { if !$0 { value.wrappedValue = nil } }
    }

    private func export() {
        do {
            file = BackupFile(data: try archive.makeBackup())
        } catch {
            notice = Notice(title: "내보내지 못했어요", message: "앱을 다시 열고 시도해 주세요.")
        }
    }

    private func read(_ result: Result<URL, any Error>) {
        do {
            let url = try result.get()
            let isScoped = url.startAccessingSecurityScopedResource()
            defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
            let plan = try archive.planRestore(from: Data(contentsOf: url))
            if plan.newCount + plan.newWishCount + plan.changedCount > 0 {
                self.plan = plan
            } else {
                notice = Notice(title: "이미 모두 있는 기록이에요", message: "파일에 든 기록 \(plan.totalCount.formatted())개가 이 아이폰에 그대로 있어요.")
            }
        } catch BackupError.notBackup {
            notice = Notice(title: "불러올 수 없는 파일이에요", message: "이 앱에서 내보낸 기록 파일을 골라 주세요.")
        } catch BackupError.newerVersion {
            notice = Notice(title: "불러올 수 없는 파일이에요", message: "더 새로운 앱에서 내보낸 파일이에요. 앱을 업데이트해 주세요.")
        } catch {
            notice = Notice(title: "파일을 읽지 못했어요", message: "파일을 아이폰에 내려받은 뒤 다시 골라 주세요.")
        }
    }

    /// 숨긴 카테고리에 있어 보이지 않는 기록과 보고 싶은 작품의 수.
    private var hiddenCount: Int {
        archive.allRecords.count - archive.records.count + archive.allWishes.count - archive.wishes.count
    }

    private func restore(_ plan: RestorePlan, isOverwriting: Bool) {
        do {
            let hiddenBefore = hiddenCount
            try archive.restore(plan, isOverwriting: isOverwriting)
            let hiddenNote = hiddenCount > hiddenBefore ? "숨긴 카테고리의 작품은 설정에서 다시 보이게 할 수 있어요." : ""
            let count = plan.newCount + (isOverwriting ? plan.changedCount : 0)
            notice = count > 0
                ? Notice(title: "기록 \(count.formatted())개를 불러왔어요", message: [plan.newWishCount > 0 ? "보고 싶은 작품 \(plan.newWishCount.formatted())개도 담았어요." : "", hiddenNote].filter { !$0.isEmpty }.joined(separator: " "))
                : Notice(title: "보고 싶은 작품 \(plan.newWishCount.formatted())개를 불러왔어요", message: hiddenNote)
        } catch {
            notice = Notice(title: "불러오지 못했어요", message: "기록은 바뀌지 않았어요. 아이폰의 저장 공간을 확인하고 다시 시도해 주세요.")
        }
    }
}

private extension RestorePlan {
    /// '기록 3개', '보고 싶은 작품 2개', '기록 3개와 보고 싶은 작품 2개'
    var newText: String {
        [newCount > 0 ? "기록 \(newCount.formatted())개" : nil, newWishCount > 0 ? "보고 싶은 작품 \(newWishCount.formatted())개" : nil]
            .compactMap(\.self).joined(separator: "와 ")
    }
}

private nonisolated struct BackupFile: FileDocument {
    static let readableContentTypes = [UTType.json]
    let data: Data

    init(data: Data) {
        self.data = data
    }

    init(configuration: ReadConfiguration) throws {
        data = configuration.file.regularFileContents ?? Data()
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}
