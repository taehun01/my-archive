import ArchiveCore
import SwiftUI

/// 설정: 큰 포스터 보기, 홈 순서, 기록 파일, 서버 연결, 앱 정보.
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
                Section {
                    NavigationLink("홈 순서") { HomeOrderView() }
                }
                BackupSection()
                ServerSection()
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
