import SwiftUI

extension Binding {
    /// 값이 있는 동안 창을 띄우고, 창이 닫히면 값을 비운다.
    func isPresented<Wrapped>() -> Binding<Bool> where Value == Wrapped? {
        Binding<Bool> { wrappedValue != nil } set: { if !$0 { wrappedValue = nil } }
    }
}
