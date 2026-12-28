import ArchiveCore
import SwiftUI

/// 작품 앞에 선 화면: 큰 포스터를 좌우로 넘기며 같은 목록의 이웃 작품을 이어 본다.
struct DetailView: View {
    let origin: Route.Origin
    let namespace: Namespace.ID
    @Environment(Archive.self) private var archive
    @Environment(\.dismiss) private var dismiss
    @State private var context: [String]
    @State private var current: String?
    /// 보고 있는 작품의 기록. 하나를 지웠을 때 남은 기록으로 옮긴다.
    @State private var workIds: [String] = []
    @State private var draft: RecordDraft?
    @State private var removing: ArchiveRecord?
    @State private var isRemoveFailed = false
    @State private var flip = Flip()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(id: String, context: [String], origin: Route.Origin, namespace: Namespace.ID) {
        self.origin = origin
        self.namespace = namespace
        _context = State(initialValue: context)
        _current = State(initialValue: id)
    }

    var body: some View {
        let records = context.compactMap { archive.find($0) }
        let record = current.flatMap { archive.find($0) }
        ScrollView {
            VStack(spacing: 0) {
                Coverflow(records: records, current: $current, cardWidth: 256, flip: flip) { RecordPoster(record: $0, width: 256, radius: 9) }
                    .padding(.top, 12)
                    .padding(.bottom, 30)
                if let record {
                    let same = archive.sameWork(as: record)
                    VStack(spacing: 28) {
                        summary(record, same)
                        VStack(alignment: .leading, spacing: 28) {
                            RecordEntries(records: same, opened: record.id, onEdit: { draft = RecordDraft(editing: $0) }, onRemove: { removing = $0 })
                            WorkInfoView(record: record)
                        }
                        .id(record.id)
                    }
                    // 넘길 때마다 새 작품의 설명이 아래에서 스며든다.
                    .keyframeAnimator(initialValue: 1.0, trigger: record.id) { [reduceMotion] content, shown in
                        content.opacity(shown).offset(y: reduceMotion ? 0 : (1 - shown) * 8)
                    } keyframes: { _ in
                        MoveKeyframe(0)
                        CubicKeyframe(1, duration: 0.26)
                    }
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 40)
            .background(alignment: .top) { PosterGlow(records: records, current: current, flip: flip).padding(.horizontal, -24) }
        }
        .background(Color.room)
        .scrollEdgeEffectStyle(.soft, for: .top)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar(record, records) }
        .navigationTransition(.zoom(sourceID: origin.source(current ?? ""), in: namespace))
        .onChange(of: current, initial: true) { rememberWork() }
        .onChange(of: archive.records) { keepRecord() }
        .sheet(item: $draft) { EntrySheet(draft: $0) }
        .confirmationDialog(removeTitle, isPresented: Binding { removing != nil } set: { if !$0 { removing = nil } }, titleVisibility: .visible, presenting: removing) { record in
            Button("삭제", role: .destructive) { remove(record) }
        } message: { _ in
            Text("삭제한 기록은 되돌릴 수 없어요.")
        }
        .alert("기록을 지우지 못했어요", isPresented: $isRemoveFailed) {}
    }

    private func summary(_ record: ArchiveRecord, _ same: [ArchiveRecord]) -> some View {
        let isMany = same.count > 1
        let rating = isMany ? same.averageRating : record.rating
        return VStack(spacing: 8) {
            Text([archive.category(record.categoryId).label, record.movie?.releaseYear].compactMap(\.self).joined(separator: " · "))
                .font(.subheadline)
                .foregroundStyle(Color.inkOnGlow)
            Text(record.title).font(.title.bold())
            HStack(spacing: 10) {
                Stars(rating: rating, size: 22)
                Text(isMany ? "평균 \(rating.formatted())점" : "\(rating.formatted())점").fontWeight(.semibold)
            }
            Text(isMany ? manyText(same) : singleText(record))
                .font(.subheadline)
                .foregroundStyle(Color.inkOnGlow)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }

    private func manyText(_ same: [ArchiveRecord]) -> String {
        ["기록 \(same.count)개", same[0].watchedDate.map { "최근 \(CalendarDate.formatAgo($0))" }].compactMap(\.self).joined(separator: " · ")
    }

    private func singleText(_ record: ArchiveRecord) -> String {
        let last = [record.statusNote, record.watchedDate.map { CalendarDate.formatAgo($0) }].compactMap(\.self).joined(separator: " · ")
        return [record.notes?.season, record.periodText, last.isEmpty ? nil : last].compactMap(\.self).joined(separator: "\n")
    }

    @ToolbarContentBuilder
    private func toolbar(_ record: ArchiveRecord?, _ records: [ArchiveRecord]) -> some ToolbarContent {
        ToolbarItem(placement: .principal) {
            if records.count > 1, let index = records.firstIndex(where: { $0.id == current }) {
                Text("\(index + 1) / \(records.count)").font(.subheadline).monospacedDigit().foregroundStyle(Color.inkOnGlow)
            }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            if let record {
                Button("다시 기록", systemImage: "plus.square.on.square") { draft = RecordDraft(again: record) }
                // 기록이 여러 개면 고치고 지우는 버튼은 기록마다 둔다.
                if archive.sameWork(as: record).count == 1 {
                    Menu("더 보기", systemImage: "ellipsis") {
                        Button("수정", systemImage: "pencil") { draft = RecordDraft(editing: record) }
                        Button("삭제", systemImage: "trash", role: .destructive) { removing = record }
                    }
                }
            }
        }
    }

    private var removeTitle: String {
        guard let removing, archive.sameWork(as: removing).count > 1 else { return "이 작품을 서재에서 뺄까요?" }
        return "\(removing.notes?.season ?? "이") 기록을 지울까요?"
    }

    private func remove(_ record: ArchiveRecord) {
        do {
            try archive.remove(record.id)
        } catch {
            isRemoveFailed = true
        }
    }

    private func rememberWork() {
        if let record = current.flatMap({ archive.find($0) }) {
            workIds = archive.sameWork(as: record).map(\.id)
        }
    }

    /// 보던 기록이 여기나 다른 기기에서 지워졌으면 같은 작품의 남은 기록을 보여 주고, 없으면 돌아간다.
    private func keepRecord() {
        guard let gone = current, archive.find(gone) == nil else {
            rememberWork()
            return
        }
        guard let next = workIds.first(where: { archive.find($0) != nil }) else {
            dismiss()
            return
        }
        if !context.contains(next) {
            context = context.map { $0 == gone ? next : $0 }
        }
        current = next
        rememberWork()
    }
}
