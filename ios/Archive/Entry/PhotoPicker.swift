import ArchiveCore
import PhotosUI
import SwiftUI

/// 기기 사진을 골라 포스터로 쓴다. 웹에서도 보이도록 360×540 안으로 줄여 기록 안에 저장한다.
struct PhotoPicker: ViewModifier {
    @Binding var isPresented: Bool
    let onPick: (String) -> Void
    @State private var item: PhotosPickerItem?
    @State private var isFailed = false

    func body(content: Content) -> some View {
        content
            .photosPicker(isPresented: $isPresented, selection: $item, matching: .images)
            .onChange(of: item) {
                guard let item else { return }
                self.item = nil
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self), let url = await Self.shrink(data) {
                        onPick(url)
                    } else {
                        isFailed = true
                    }
                }
            }
            .alert("사진을 불러오지 못했어요", isPresented: $isFailed) {} message: { Text("다른 사진을 골라 주세요.") }
    }

    @concurrent
    private nonisolated static func shrink(_ data: Data) async -> String? {
        guard let image = UIImage(data: data), image.size.width > 0, image.size.height > 0 else { return nil }
        let scale = min(1, 360 / image.size.width, 540 / image.size.height)
        let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
        guard let small = await image.byPreparingThumbnail(ofSize: size) else { return nil }
        for quality in [0.82, 0.6] {
            if let jpeg = small.jpegData(compressionQuality: quality) {
                let url = "data:image/jpeg;base64," + jpeg.base64EncodedString()
                if PosterURL.isValid(url) { return url }
            }
        }
        return nil
    }
}
