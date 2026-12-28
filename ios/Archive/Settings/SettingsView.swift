import ArchiveCore
import SwiftUI

/// 설정: 큰 포스터 보기, 기기 연결, 앱 정보.
struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage(SettingKey.isHeroFlat) private var isHeroFlat = false

    var body: some View {
        NavigationStack {
            Form {
                Section("큰 포스터") {
                    Picker("큰 포스터", selection: $isHeroFlat) {
                        Text("사선").tag(false)
                        Text("반듯이").tag(true)
                    }
                    .pickerStyle(.segmented)
                }
                ConnectionSection()
                Section {
                    Link(destination: URL(string: "https://www.themoviedb.org/")!) {
                        Image("TMDB").resizable().scaledToFit().frame(height: 32)
                    }
                    .accessibilityLabel("TMDB")
                } footer: {
                    Text("This product uses the TMDB API but is not endorsed or certified by TMDB.")
                }
            }
            .navigationTitle("설정")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기", systemImage: "xmark") { dismiss() }
                }
            }
        }
    }
}

/// 개인 열쇠를 넣어 연결하고 동기화 상태를 보여 준다.
private struct ConnectionSection: View {
    @Environment(Sync.self) private var sync
    @State private var key = ""
    @State private var isConnecting = false
    @State private var error: String?

    var body: some View {
        Section {
            if sync.isConnected {
                Button("지금 맞추기") { Task { await sync.run() } }.disabled(sync.status == .syncing)
            } else {
                TextField("개인 열쇠", text: $key)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .onSubmit { connect() }
                Button("연결") { connect() }.disabled(key.isBlank || isConnecting)
            }
            if let error {
                Text(error).foregroundStyle(.red)
            }
        } header: {
            Text("기기 연결")
        } footer: {
            Text(message)
        }
    }

    private var message: String {
        switch sync.status {
        case .off: "개인 열쇠를 넣으면 다른 기기와 같은 기록을 보고, 작품을 검색할 수 있어요."
        case .locked: "연결이 끊겼어요. 열쇠를 다시 넣어 주세요. 기록은 이 기기에 남아 있어요."
        case .syncing: "기록을 맞추고 있어요."
        case .done: "연결돼 있어요. 다른 기기에서 남긴 기록도 여기서 보여요."
        case .failed: sync.pendingCount > 0
            ? "아직 올리지 못한 변경이 \(sync.pendingCount)개 있어요. 앱을 다시 열면 이어서 올려요."
            : "기록을 맞추지 못했어요. 인터넷 연결을 확인해 주세요."
        }
    }

    private func connect() {
        guard !key.isBlank, !isConnecting else { return }
        isConnecting = true
        Task {
            error = await sync.connect(key: key)
            isConnecting = false
            if error == nil { key = "" }
        }
    }
}
