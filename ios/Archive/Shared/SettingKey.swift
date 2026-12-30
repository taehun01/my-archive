/// 여러 화면이 함께 쓰는 설정의 저장 이름. 바꾸면 전에 고른 값이 사라진다.
enum SettingKey {
    /// 큰 포스터를 '반듯이' 보기.
    static let isHeroFlat = "isHeroFlat"
    /// 앱을 열 때 큰 포스터에 놓을 주제. 비어 있으면 알아서 바꾼다.
    static let heroTheme = "heroTheme"
    /// 지난번에 앱을 열 때 보여 준 주제와 가운데 작품. 이번에는 다른 것을 보여 준다.
    static let lastHeroTheme = "lastHeroTheme"
    static let lastHeroWork = "lastHeroWork"
    /// 홈에 놓는 선반과 리캡의 순서.
    static let homeOrder = "homeOrder"
    /// 기록 파일을 마지막으로 내보낸 날.
    static let lastExport = "lastExport"
    /// 마지막으로 새 기록을 꽂은 카테고리. 다음에 꽂을 때 먼저 고른다.
    static let lastCategory = "lastCategory"
}
