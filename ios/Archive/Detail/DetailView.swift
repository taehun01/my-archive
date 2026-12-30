import ArchiveCore
import SwiftUI

/// 작품 앞에 선 화면: 좌우로 넘기며 같은 목록의 이웃 작품을 이어 본다.
struct DetailView: View {
    @Environment(Archive.self) private var archive
    @Environment(\.dismiss) private var dismiss
    @State private var opened: OpenedWorks
    @State private var draft: RecordDraft?
    @State private var removing: ArchiveRecord?
    @State private var flip = Flip()
    /// 작품 정보의 높이. 그 위의 바까지가 좌우로 넘기는 자리다.
    @State private var infoHeight: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(id: String, context: [String]) {
        _opened = State(initialValue: OpenedWorks(ids: context, current: id))
    }

    var body: some View {
        let records = opened.ids.compactMap { archive.find($0) }
        let record = opened.current.flatMap { archive.find($0) }
        ScrollView {
            VStack(spacing: 0) {
                Coverflow(place: .detail, records: records, current: $opened.current, cardWidth: 256, flip: flip) { record, tap in
                    Button(action: tap) { RecordPoster(record: record, width: 256, radius: 9) }
                        .buttonStyle(.plain)
                        .accessibilityLabel(record.title)
                }
                    .background { PosterAnchor(spot: PosterSpot(place: .detail, id: opened.current ?? "")) }
                    .padding(.top, 12)
                    .padding(.bottom, 30)
                if let record {
                    let same = archive.sameWork(as: record)
                    VStack(spacing: 28) {
                        WorkSummary(record: record, same: same)
                        VStack(alignment: .leading, spacing: 28) {
                            RecordEntries(records: same, opened: record.id, onEdit: { draft = RecordDraft(editing: $0) }, onRemove: { removing = $0 })
                            // 다른 작품으로 고쳐 연결하면 앞 작품의 정보를 버리고 새로 불러온다.
                            WorkInfoView(record: record).id(record.workKey)
                                .onGeometryChange(for: CGFloat.self, of: \.size.height) { infoHeight = $0 }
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
            .background { FlipArea().padding(.bottom, infoHeight) }
            .padding(.horizontal, 24)
            .padding(.bottom, 40)
            .background(alignment: .top) { PosterGlow(records: records, current: opened.current, flip: flip, dim: 0.55).padding(.horizontal, -24) }
        }
        .background(Color.room)
        .scrollEdgeEffectStyle(.soft, for: .top)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar(record, records) }
        .onChange(of: opened.current, initial: true) { opened.rememberWork(in: archive) }
        .onChange(of: archive.records) {
            if !opened.keepRecord(in: archive) { dismiss() }
        }
        .sheet(item: $draft) { EntrySheet(draft: $0) }
        .confirmsRemoval(of: $removing)
        .accessibilityAction(.escape) { dismiss() }
    }

    @ToolbarContentBuilder
    private func toolbar(_ record: ArchiveRecord?, _ records: [ArchiveRecord]) -> some ToolbarContent {
        ToolbarItem(placement: .principal) {
            if records.count > 1, let index = records.firstIndex(where: { $0.id == opened.current }) {
                Text("\(index + 1) / \(records.count)").font(.subheadline).monospacedDigit().foregroundStyle(Color.inkOnGlow)
            }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            if let record {
                Button("다시 기록", systemImage: "plus.square.on.square") { draft = RecordDraft(again: record) }
                // 기록이 여러 개면 고치고 지우는 버튼은 기록마다 둔다.
                if archive.sameWork(as: record).count == 1 {
                    Menu("더 보기", systemImage: "ellipsis") {
                        if record.status == .watching, RecordFields.dateMode(record.categoryId) != .single {
                            Button(RecordFields.finishLabel(record.categoryId), systemImage: "checkmark") { draft = RecordDraft(finishing: record) }
                        }
                        Button("수정", systemImage: "pencil") { draft = RecordDraft(editing: record) }
                        Button("삭제", systemImage: "trash", role: .destructive) { removing = record }
                    }
                }
            }
        }
    }
}
