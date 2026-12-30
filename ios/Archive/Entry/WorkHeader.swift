import ArchiveCore
import SwiftUI

/// 추가·수정 화면의 맨 위: 고른 작품과, 작품이나 포스터를 바꾸는 버튼.
struct WorkHeader: View {
    let draft: RecordDraft
    let onChangeWork: () -> Void
    @Environment(Archive.self) private var archive
    @State private var isPickingPhoto = false
    @ScaledMetric(relativeTo: .subheadline) private var iconWidth: CGFloat = 18
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let category = archive.category(draft.categoryId)
        let buttonLayout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
        VStack(spacing: 16) {
            Menu { posterMenu } label: {
                Poster(url: draft.posterUrl, title: draft.title, category: category, width: 132, radius: 9)
                    .frame(width: 132)
                    .background { PosterShadow() }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("포스터 바꾸기")
            VStack(spacing: 4) {
                Text(draft.title).font(.title2.bold())
                Text([category.label, draft.reference?.releaseYear].compactMap(\.self).joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .multilineTextAlignment(.center)
            buttonLayout {
                Button("작품 바꾸기", systemImage: "magnifyingglass", action: onChangeWork)
                Menu("포스터 바꾸기", systemImage: "photo") { posterMenu }
            }
            .font(.subheadline.weight(.semibold))
            // 목록 안에서는 아이콘 자리가 넓게 잡힌다.
            .labelReservedIconWidth(iconWidth)
            .labelIconToTitleSpacing(6)
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .tint(.white)
        }
        .frame(maxWidth: .infinity)
        .modifier(PhotoPicker(isPresented: $isPickingPhoto) { draft.setPoster($0) })
    }

    @ViewBuilder
    private var posterMenu: some View {
        Button("내 사진에서 고르기", systemImage: "photo.on.rectangle") { isPickingPhoto = true }
        if draft.posterUrl != nil {
            Button("포스터 빼기", systemImage: "trash", role: .destructive) { draft.setPoster(nil) }
        }
    }
}
