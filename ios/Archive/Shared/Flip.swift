import Observation

/// 넘기는 포스터의 지금 자리. 움직이는 동안 계속 바뀌므로 빛만 읽는다.
@Observable
final class Flip {
    var offset: Double?

    /// 목록이 바뀐 직후처럼 자리가 가운데 작품과 맞지 않으면 가운데 작품을 따른다.
    func position(near index: Int, count: Int) -> Double {
        guard let offset, abs(offset - Double(index)) <= 1 else { return Double(index) }
        // 멈춘 자리는 화소에 맞추느라 조금 어긋난다. 그대로 두면 앞 작품의 빛이 밑에 깔려, 가운데 빛이 켜지는 동안 비친다.
        let position = abs(offset - offset.rounded()) < 0.01 ? offset.rounded() : offset
        return min(Double(max(0, count - 1)), max(0, position))
    }
}
