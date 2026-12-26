import SwiftUI

@main
struct DaybookApp: App {
    var body: some Scene {
        WindowGroup {
            DiaryView()
                .preferredColorScheme(.dark)
        }
    }
}

@MainActor
final class DiaryModel: ObservableObject {
    @Published private(set) var entries: [DiaryEntry] = []
    @Published var draft = ""
    @Published private(set) var issue: String?
    @Published private(set) var ready = false
    private var store: DiaryStore?

    func open() {
        do {
            let localStore = try DiaryStore.local()
            entries = try localStore.read()
            store = localStore
            ready = true
            issue = nil
        } catch {
            ready = false
            issue = "Could not open diary. Existing data has not been replaced. " + error.localizedDescription
        }
    }

    func save() {
        guard ready, let store = store else { return }
        do {
            entries = try store.append(draft)
            draft = ""
            issue = nil
        } catch {
            issue = "Entry not saved. Your draft is still here. " + error.localizedDescription
        }
    }
}

struct DiaryView: View {
    @StateObject private var model = DiaryModel()
    @FocusState private var writing: Bool
    private let ink = Color(red: 0.82, green: 0.81, blue: 0.91)
    private let night = Color(red: 0.075, green: 0.07, blue: 0.11)

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Diary").font(.system(size: 30, weight: .light, design: .serif))
                Spacer()
                Text("Daybook").font(.caption).foregroundColor(.secondary)
            }
            .padding(.horizontal, 22)
            .padding(.vertical, 12)

            if let issue = model.issue {
                VStack(alignment: .leading, spacing: 8) {
                    Text(issue).font(.footnote).foregroundColor(.orange)
                    if !model.ready {
                        Button("Try again") { model.open() }
                    }
                }.padding(.horizontal, 22)
            }

            ScrollView {
                LazyVStack(alignment: .leading, spacing: 20) {
                    if model.entries.isEmpty && model.ready {
                        Text("A place to write.")
                            .font(.system(.body, design: .serif))
                            .foregroundColor(.secondary)
                            .padding(.top, 45)
                    }
                    ForEach(model.entries.reversed()) { entry in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(entry.recordedAt, style: .date)
                                .font(.caption2).foregroundColor(.secondary)
                            HStack(alignment: .firstTextBaseline, spacing: 12) {
                                Text(entry.recordedAt, style: .time)
                                    .font(.system(.caption, design: .monospaced))
                                    .foregroundColor(.secondary)
                                Text(entry.text)
                                    .font(.system(.body, design: .serif))
                                    .textSelection(.enabled)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(22)
            }

            Divider()
            VStack(alignment: .trailing, spacing: 8) {
                TextEditor(text: $model.draft)
                    .font(.system(.body, design: .serif))
                    .focused($writing)
                    .frame(minHeight: 80, maxHeight: 110)
                    .accessibilityLabel("Diary entry")
                HStack {
                    Text("Stored on this device").font(.caption2).foregroundColor(.secondary)
                    Spacer()
                    Button {
                        model.save()
                        if model.draft.isEmpty { writing = false }
                    } label: {
                        Image(systemName: "checkmark")
                            .font(.system(size: 19, weight: .medium))
                            .padding(12)
                    }
                    .disabled(!model.ready || model.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .accessibilityLabel("Save diary entry")
                }
            }
            .padding(16)
        }
        .foregroundColor(ink)
        .background(night.ignoresSafeArea())
        .onAppear { if !model.ready { model.open() } }
    }
}
