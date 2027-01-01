import ArchiveCore
import SwiftUI

/// 설정: 큰 포스터 보기, 카테고리와 순서, 기록 파일, 서버 연결, 앱 정보.
struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(Archive.self) private var archive
    @Environment(\.today) private var today
    @AppStorage(SettingKey.isHeroFlat) private var isHeroFlat = false
    @AppStorage(SettingKey.heroTheme) private var heroTheme = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("앱을 열 때", selection: $heroTheme) {
                        Text("알아서 바꾸기").tag("")
                        ForEach(HeroTheme.allCases, id: \.self) { Text($0.label).tag($0.rawValue) }
                    }
                    Picker("큰 포스터", selection: $isHeroFlat) {
                        Text("사선").tag(false)
                        Text("반듯이").tag(true)
                    }
                    .pickerStyle(.segmented)
                } header: {
                    Text("큰 포스터")
                } footer: {
                    Text(themeNote)
                }
                Section {
                    let hidden = archive.allCategories.count - archive.categories.count
                    NavigationLink("카테고리와 순서") { CategoriesView() }
                        .badge(hidden > 0 ? Text("\(hidden)개 숨김") : nil)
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
                // KOPIS는 출처를 반드시 밝히게 한다. 공연을 보여 주는 화면에는 적지 않으므로 지우지 않는다.
                Section {} footer: {
                    Text("공연·콘서트 정보 출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)")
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

    /// 고른 주제의 설명. 맞는 작품이 없으면 홈에 다른 작품이 나오는 까닭을 함께 적는다.
    private var themeNote: String {
        guard let theme = HeroTheme(rawValue: heroTheme) else {
            return "앱을 열 때마다 아래 주제를 번갈아 보여 줘요: \(HeroTheme.allCases.map(\.label).joined(separator: ", "))."
        }
        guard archive.records.heroWorks(theme, count: 1, today: today).isEmpty else { return theme.explanation }
        return theme.explanation + " 지금은 맞는 작품이 없어서 아무거나 꺼내요."
    }
}
