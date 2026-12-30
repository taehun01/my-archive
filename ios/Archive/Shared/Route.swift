import ArchiveCore

/// 화면 이동.
enum Route: Hashable {
    /// 진열장. categoryId가 nil이면 모든 작품.
    case wall(categoryId: String?, isSearching: Bool = false)
    /// 상세. context는 좌우로 넘길 순서, origin은 포스터를 누른 자리다. 돌아갈 때 그 자리의 포스터로 이어진다.
    case detail(id: String, context: [String], origin: PosterSpot.Place)
    /// 보고 싶은 작품을 모두 펼친 목록.
    case wishes
    /// 한 달이나 한 해의 리캡.
    case recap(RecapPeriod)
}
