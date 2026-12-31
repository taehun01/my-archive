import ArchiveCore
import SwiftUI

/// 제목을 적으면 표지를 펼쳐 보여 준다. 첫 칸은 적은 제목으로 바로 만드는 표지다.
struct WorkSearchView: View {
    let draft: RecordDraft
    /// 기록할 작품을 고르는 대신, 누르는 작품을 보고 싶은 작품에 담는다.
    let isWishing: Bool
    let onPick: () -> Void
    @Environment(Archive.self) private var archive
    @Environment(Server.self) private var server
    @State private var isWishFailed = false
    @State private var query: String
    @State private var isSearching: Bool
    @State private var categoryId: String
    @State private var results: [Work] = []
    @State private var status = Status.idle
    @State private var attempt = 0

    private enum Status: Equatable {
        case idle, loading, done
        case failed(String)
    }

    private struct Request: Equatable {
        let query: String
        let categoryId: String
        let date: String?
        let attempt: Int
    }

    init(draft: RecordDraft, isWishing: Bool = false, onPick: @escaping () -> Void) {
        self.draft = draft
        self.isWishing = isWishing
        self.onPick = onPick
        _query = State(initialValue: draft.title)
        _isSearching = State(initialValue: draft.title.isEmpty)
        _categoryId = State(initialValue: draft.categoryId)
    }

    var body: some View {
        let title = query.trimmed
        let category = archive.category(categoryId)
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                categories
                if category.isSearchedByDate { dates.padding(.horizontal, 20) }
                message(title, category).padding(.horizontal, 20)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 12, alignment: .top)], spacing: 18) {
                    if !title.isEmpty {
                        tile(nil, title, category, name: "이 제목 그대로", note: nil, wish: ArchiveRecord(wishing: title, in: categoryId)) { draft.setTitle(title) }
                    }
                    ForEach(Array(results.enumerated()), id: \.offset) { _, work in
                        tile(work.reference.posterUrl.value, work.title, category, name: work.title, note: work.note,
                             wish: ArchiveRecord(wishing: work, in: categoryId), isOwned: archive.hasRecord(of: work.reference)) { draft.select(work) }
                    }
                    if title.isEmpty, !isWishing {
                        // 담아 둔 작품은 찾지 않고 바로 기록한다.
                        ForEach(archive.wishes.inCategory(categoryId)) { wish in
                            tile(wish.poster.value, wish.title, category, name: wish.title, note: wish.movie?.releaseYear, wish: wish) { draft.take(wish) }
                        }
                    }
                }
                .opacity(status == .loading && !results.isEmpty ? 0.5 : 1)
                .padding(.horizontal, 20)
                if results.contains(where: { $0.reference.yes24Id != nil }) {
                    WorkCredit(source: .yes24).padding(.horizontal, 20)
                }
                if results.contains(where: { $0.reference.mediaType == .performance }) {
                    WorkCredit(source: .kopis).padding(.horizontal, 20)
                }
            }
            .padding(.vertical, 12)
        }
        .scrollDismissesKeyboard(.immediately)
        .navigationTitle(isWishing ? "보고 싶은 작품 담기" : "작품 고르기")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, isPresented: $isSearching, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: category.catalog == nil ? "작품 제목을 적어 주세요" : "어떤 작품인가요?")
        .autocorrectionDisabled()
        .sensoryFeedback(.selection, trigger: archive.wishes.count)
        .alert("담지 못했어요", isPresented: $isWishFailed) {} message: { Text("아이폰의 저장 공간을 확인한 뒤 다시 시도해 주세요.") }
        .task(id: Request(query: title, categoryId: categoryId, date: category.isSearchedByDate ? searchDate : nil, attempt: attempt)) { await search(title, category) }
    }

    /// 공연을 찾을 날짜. 담을 때는 아직 보지 않은 작품이라 없다.
    private var searchDate: String? { isWishing ? nil : draft.endDate ?? draft.startDate }

    /// 공연은 날짜의 앞뒤에서 찾으므로 본 날부터 고른다. 고른 날은 그대로 기록의 날짜가 된다.
    private var dates: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !isWishing {
                DateRow(label: "만난 날", date: Binding { searchDate } set: { date in
                    draft.endDate = date
                    if date == nil { draft.startDate = nil }
                })
            }
            Text(searchDate == nil ? "오늘부터 넉 달 안에 하는 공연을 찾아요." : "이날의 앞뒤 15일에 하는 공연을 찾아요.")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
    }

    private var categories: some View {
        ScrollViewReader { scroll in
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(archive.categories) { category in
                        let isOn = category.id == categoryId
                        Button {
                            categoryId = category.id
                            results = []
                        } label: {
                            Label(category.label, systemImage: category.symbol)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(isOn ? .black : .white)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 38)
                                .glassEffect(.regular.tint(isOn ? .white : nil).interactive(), in: .capsule)
                                // 글자색과 유리색이 따로 바뀌며 글자가 묻히지 않게 한 번에 바꾼다.
                                .transaction(value: isOn) { $0.animation = nil }
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(isOn ? .isSelected : [])
                    }
                }
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollIndicators(.hidden)
            // 누를 때 부푸는 유리가 위아래에서 잘리지 않게 한다.
            .scrollClipDisabled()
            // 고른 카테고리가 줄 밖에 있으면 보이는 곳까지 넘긴다.
            .onAppear { scroll.scrollTo(categoryId) }
        }
    }

    @ViewBuilder
    private func message(_ title: String, _ category: RecordCategory) -> some View {
        Group {
            if case .failed(let reason) = status {
                HStack {
                    Text(reason)
                    Button("다시 찾기") { attempt += 1 }.foregroundStyle(.white)
                }
            } else if title.isEmpty, !isWishing, !archive.wishes.inCategory(categoryId).isEmpty {
                Text("담아 둔 작품에서 고르거나 제목으로 찾아보세요.")
            } else if title.isEmpty || category.catalog == nil {
                Text(category.catalog == nil ? "이 카테고리는 적은 제목으로 표지를 만들어 드려요." : "제목을 적으면 표지를 찾아 드려요.")
            } else if status == .loading, results.isEmpty {
                HStack { ProgressView(); Text("표지를 찾고 있어요") }
            } else if status == .done, results.isEmpty {
                Text("‘\(title)’ 표지를 찾지 못했어요. 적은 제목 그대로 \(isWishing ? "담을" : "꽂을") 수 있어요.")
            }
        }
        .font(.subheadline)
        .foregroundStyle(.secondary)
    }

    private func tile(_ url: String?, _ title: String, _ category: RecordCategory, name: String, note: String?, wish: ArchiveRecord,
                      isOwned: Bool = false, pick: @escaping () -> Void) -> some View {
        Button {
            guard !isWishing else { return isOwned ? () : toggle(wish) }
            pick()
            if draft.categoryId != categoryId {
                draft.setCategory(categoryId)
            }
            isSearching = false
            onPick()
        } label: {
            VStack(alignment: .leading, spacing: 3) {
                Poster(url: url, title: title, category: category, width: 120).padding(.bottom, 4)
                Text(name).font(.footnote.bold()).lineLimit(2)
                if let note {
                    Text(note).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                }
                if isOwned {
                    Label("서재에 있어요", systemImage: "checkmark").font(.caption.weight(.semibold)).labelIconToTitleSpacing(4)
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(PosterButtonStyle())
        .overlay(alignment: .top) {
            // 포스터가 없는 표지의 제목(위)과 아이콘(왼쪽 아래)을 가리지 않게 포스터의 오른쪽 아래에 둔다.
            if !isOwned {
                Color.clear.aspectRatio(2 / 3, contentMode: .fit).overlay(alignment: .bottomTrailing) { bookmark(wish) }
            }
        }
    }

    private func bookmark(_ wish: ArchiveRecord) -> some View {
        let isWished = archive.wish(like: wish) != nil
        return Button { toggle(wish) } label: {
            Image(systemName: isWished ? "bookmark.fill" : "bookmark")
                .font(.footnote.bold())
                .foregroundStyle(isWished ? .black : .white)
                .frame(width: 30, height: 30)
                .background(isWished ? .white : .black.opacity(0.5), in: .circle)
                .frame(width: 44, height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(wish.title), 보고 싶은 작품에 \(isWished ? "담음" : "담기")")
    }

    /// 담지 않았으면 담고, 담았으면 뺀다.
    private func toggle(_ wish: ArchiveRecord) {
        do {
            if let known = archive.wish(like: wish) { try archive.removeWish(known.id) } else { try archive.addWish(wish) }
        } catch {
            isWishFailed = true
        }
    }

    /// 입력을 멈추면 찾는다. 글자나 카테고리, 날짜가 바뀌면 앞의 요청은 취소된다.
    private func search(_ title: String, _ category: RecordCategory) async {
        guard !title.isEmpty, category.catalog != nil else {
            results = []
            status = .idle
            return
        }
        status = .loading
        do {
            try await Task.sleep(for: .milliseconds(320))
            let found = try await server.search(title, in: category, date: searchDate)
            try Task.checkCancellation()
            archive.remember(found)
            results = found
            status = .done
        } catch {
            guard !Task.isCancelled else { return }
            let reason = switch error {
            case ServerError.locked: "설정에서 개인 열쇠를 넣으면 작품을 찾을 수 있어요."
            case ServerError.status(503): "작품 검색이 아직 설정되지 않았어요."
            case ServerError.status(429): "검색 요청이 많아요. 잠시 뒤에 다시 찾아 주세요."
            default: "작품을 찾지 못했어요. 연결을 확인하고 다시 시도해 주세요."
            }
            results = []
            status = .failed(reason)
        }
    }
}
