/// 여러 화면이 함께 쓰는 설정의 저장 이름. 바꾸면 전에 고른 값이 사라진다.
enum SettingKey {
    /// 큰 포스터를 '반듯이' 보기.
    static let isHeroFlat = "isHeroFlat"
    /// 홈에 놓는 선반과 리캡의 순서.
    static let homeOrder = "homeOrder"
    /// 기록 파일을 마지막으로 내보낸 날.
    static let lastExport = "lastExport"
    /// 마지막으로 새 기록을 꽂은 카테고리. 다음에 꽂을 때 먼저 고른다.
    static let lastCategory = "lastCategory"
}
