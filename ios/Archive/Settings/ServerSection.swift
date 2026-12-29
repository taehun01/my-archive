import ArchiveCore
import SwiftUI

/// 개인 열쇠를 넣어 작품 검색을 쓰고, 서버에 있던 기록을 한 번 받는다.
struct ServerSection: View {
    @Environment(Server.self) private var server
    @Environment(ServerRecords.self) private var records
    @State private var key = ""
    @State private var isConnecting = false
    @State private var error: String?

    var body: some View {
        Section {
            if !server.isConnected {
                TextField("개인 열쇠", text: $key)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .onSubmit { connect() }
                Button { connect() } label: {
                    HStack {
                        Text("연결")
                        Spacer()
                        if isConnecting { ProgressView() }
                    }
                }
                .disabled(key.isBlank || isConnecting)
            } else if records.receivedCount == nil {
                Button { Task { await records.receive() } } label: {
                    HStack {
                        Text("서버의 기록 받기")
                        Spacer()
                        if records.status == .receiving { ProgressView() }
                    }
                }
                .disabled(records.status == .receiving)
            } else {
                LabeledContent("작품 검색", value: "연결됨")
            }
            if let error {
                Text(error).foregroundStyle(.red)
            }
        } header: {
            Text("서버")
        } footer: {
            Text(message)
        }
    }

    private var message: String {
        if let count = records.receivedCount {
            let received = "서버의 기록 \(count.formatted())개를 모두 받았어요. 이제 기록은 이 아이폰에만 저장해요."
            return server.isConnected ? received : received + " 작품을 검색하려면 개인 열쇠를 넣어 주세요."
        }
        if !server.isConnected {
            return "개인 열쇠를 넣으면 작품을 검색할 수 있고, 서버에 있는 기록을 한 번 모두 받아요."
        }
        return switch records.status {
        case .receiving: "서버의 기록을 받고 있어요."
        case .failed: "서버의 기록을 아직 다 받지 못했어요. 인터넷 연결을 확인하고 다시 받아 주세요."
        case .idle: "PC에서 쓰던 기록을 한 번 모두 받아요. 이 아이폰에서 고친 기록은 그대로 두어요."
        }
    }

    private func connect() {
        guard !key.isBlank, !isConnecting else { return }
        isConnecting = true
        Task {
            error = await records.connect(key: key)
            isConnecting = false
            if error == nil { key = "" }
        }
    }
}
