import AppKit
import ApplicationServices
import CoreGraphics
import Foundation

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}
func json(_ value: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]),
          let string = String(data: data, encoding: .utf8) else { fail("Nie udało się zapisać wyniku AX.") }
    print(string)
}
func attr(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var result: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, key as CFString, &result) == .success ? result : nil
}
func element(_ value: CFTypeRef?) -> AXUIElement? {
    guard let value = value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! AXUIElement)
}
func string(_ element: AXUIElement, _ key: String) -> String {
    return attr(element, key) as? String ?? ""
}
func url(_ element: AXUIElement, _ key: String) -> URL? {
    guard let value = attr(element, key) else { return nil }
    if let url = value as? URL { return url }
    if let text = value as? String { return URL(string: text) }
    return nil
}
func box(_ item: AXUIElement) -> CGRect? {
    guard let p = attr(item, "AXPosition"), CFGetTypeID(p) == AXValueGetTypeID(),
          let s = attr(item, "AXSize"), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
    var position = CGPoint.zero
    var size = CGSize.zero
    guard AXValueGetValue(p as! AXValue, .cgPoint, &position),
          AXValueGetValue(s as! AXValue, .cgSize, &size),
          position.x.isFinite, position.y.isFinite, size.width.isFinite, size.height.isFinite,
          size.width > 1, size.height > 1 else { return nil }
    return CGRect(origin: position, size: size)
}
func children(_ item: AXUIElement) -> [AXUIElement] {
    return attr(item, "AXChildren") as? [AXUIElement] ?? []
}
func firstWebAreas(_ window: AXUIElement) -> [AXUIElement] {
    var queue = [window], areas = [AXUIElement](), index = 0
    while index < queue.count && index < 180 {
        let item = queue[index]
        index += 1
        if string(item, "AXRole") == "AXWebArea" { areas.append(item) }
        else { queue.append(contentsOf: children(item)) }
    }
    return areas
}
func focusWindow(_ root: AXUIElement, _ pid: pid_t) -> AXUIElement {
    guard let window = element(attr(root, "AXFocusedWindow")) ?? element(attr(root, "AXMainWindow")) else {
        fail("Safari nie wystawia bieżącego okna przez AX.")
    }
    var actual: pid_t = 0
    guard AXUIElementGetPid(window, &actual) == .success, actual == pid else {
        fail("Okno AX nie należy do wskazanej instancji Safari.")
    }
    return window
}
func document(_ root: AXUIElement, _ pid: pid_t) -> (window: AXUIElement, area: AXUIElement?, url: URL?) {
    let win = focusWindow(root, pid)
    let windowURL = url(win, "AXDocument")
    let areas = firstWebAreas(win)
    if let current = windowURL {
        let same = areas.first { area in
            guard let candidate = url(area, "AXURL") else { return false }
            return candidate.scheme == current.scheme && candidate.host == current.host &&
                candidate.port == current.port && candidate.path == current.path && candidate.query == current.query
        }
        if let same = same { return (win, same, current) }
        if areas.count == 1 && url(areas[0], "AXURL") == nil { return (win, areas[0], current) }
        if areas.isEmpty { return (win, nil, current) }
        return (win, nil, nil)
    }
    if areas.count == 1 { return (win, areas[0], url(areas[0], "AXURL")) }
    return (win, nil, nil)
}
func buttons(_ area: AXUIElement, limit: Int) -> [(element: AXUIElement, id: String, labels: [String])] {
    var result = [(element: AXUIElement, id: String, labels: [String])]()
    var queue = [area], index = 0
    while index < queue.count && index < 160 && result.count < limit {
        let item = queue[index]
        index += 1
        let role = string(item, "AXRole")
        if role == "AXButton" {
            let domId = string(item, "AXDOMIdentifier")
            let id = domId.isEmpty ? string(item, "AXIdentifier") : domId
            let labels = ["AXTitle", "AXDescription"].map { string(item, $0) }.filter { !$0.isEmpty }
            result.append((item, id, labels))
        } else if index == 1 || role != "AXWebArea" {
            queue.append(contentsOf: children(item))
        }
    }
    return result
}
let args = CommandLine.arguments
guard args.count >= 3, let pid = Int32(args[2]), pid > 1 else { fail("Składnia: odczyt|odswiez|nastepna|klik PID [ID lub etykieta]") }
let action = args[1]
guard (["odczyt","odswiez","nastepna"].contains(action) && args.count == 3) ||
      (action == "klik" && (args.count == 3 || args.count == 4)) else { fail("Nieprawidłowe polecenie.") }
guard AXIsProcessTrusted() else { fail("Proces nie ma przyznanego dostępu AX.") }
let safari = "com.apple.Safari"
let apps = NSRunningApplication.runningApplications(withBundleIdentifier: safari).filter { !$0.isTerminated }
guard apps.count == 1, let target = apps.first, target.processIdentifier == pid,
      target.bundleIdentifier == safari, target.executableURL?.lastPathComponent == "Safari",
      let launched = target.launchDate else { fail("Podany PID nie identyfikuje jedynej działającej instancji Safari.") }
func checkFront() {
    guard !target.isTerminated, target.processIdentifier == pid, target.launchDate == launched,
          NSWorkspace.shared.frontmostApplication?.processIdentifier == pid else { fail("Safari nie jest aktywnym określonym procesem.") }
}
let root = AXUIElementCreateApplication(pid)
AXUIElementSetMessagingTimeout(root, 0.7)
if action != "odczyt" {
    guard CGPreflightPostEventAccess() else { fail("System nie przyznał temu procesowi prawa wysyłania zdarzeń.") }
    if NSWorkspace.shared.frontmostApplication?.processIdentifier != pid {
        _ = target.activate(options: [.activateIgnoringOtherApps])
        for _ in 0..<25 {
            if NSWorkspace.shared.frontmostApplication?.processIdentifier == pid { break }
            Thread.sleep(forTimeInterval: 0.04)
        }
    }
    checkFront()
}
let current = document(root, pid)
var report: [String: Any] = ["action": action, "pid": Int(pid), "launchAt": launched.timeIntervalSince1970,
                              "url": current.url?.absoluteString ?? "", "webArea": current.area != nil]
if action == "odczyt" {
    if let area = current.area {
        if let loaded = attr(area, "AXLoaded") as? NSNumber { report["loaded"] = loaded.boolValue }
        if let progress = attr(area, "AXLoadingProgress") as? NSNumber { report["loadingProgress"] = progress.doubleValue }
        report["controls"] = buttons(area, limit: 12).map { button in
            ["role": "AXButton", "id": String(button.id.prefix(120)), "labels": button.labels.map { String($0.prefix(120)) }] as [String: Any]
        }
    }
    json(report)
    exit(0)
}
guard let currentURL = current.url, ["http","https"].contains(currentURL.scheme?.lowercased() ?? ""),
      let host = currentURL.host?.lowercased(), ["127.0.0.1","localhost","::1","[::1]"].contains(host),
      currentURL.user == nil, currentURL.password == nil else { fail("Bieżąca karta nie wskazuje jednoznacznego lokalnego adresu próby.") }
let source = CGEventSource(stateID: .combinedSessionState)
func checkDocument() {
    checkFront()
    let front = focusWindow(root, pid)
    guard CFEqual(current.window, front) else { fail("Aktywne okno zmieniło się przed wysłaniem zdarzenia.") }
    if let frontURL = url(front, "AXDocument") {
        guard frontURL.absoluteString == currentURL.absoluteString else { fail("Aktywny dokument zmienił się przed wysłaniem zdarzenia.") }
    }
}
func keyboard(_ key: CGKeyCode, _ modifier: CGEventFlags) {
    guard let down = CGEvent(keyboardEventSource: source, virtualKey: key, keyDown: true),
          let up = CGEvent(keyboardEventSource: source, virtualKey: key, keyDown: false) else { fail("Nie udało się utworzyć zdarzeń klawiatury.") }
    down.flags = modifier
    up.flags = modifier
    checkDocument()
    down.post(tap: .cghidEventTap)
    Thread.sleep(forTimeInterval: 0.05)
    up.post(tap: .cghidEventTap)
}
func appDocument(_ window: AXUIElement) -> URL? {
    var owner: pid_t = 0
    guard !CFEqual(current.window, window), AXUIElementGetPid(window, &owner) == .success, owner == pid,
          string(window, "AXRole") == "AXWindow", string(window, "AXSubrole") == "AXStandardWindow",
          let candidate = url(window, "AXDocument"), candidate.scheme == currentURL.scheme,
          candidate.host == "127.0.0.1", candidate.port == currentURL.port,
          candidate.user == nil, candidate.password == nil, candidate.path == "/app.html" else { return nil }
    return candidate
}
let before = Date().timeIntervalSince1970
if action == "klik" {
    guard currentURL.lastPathComponent != "app.html" else { fail("Kliknięcie należy do neutralnej strony pomiaru.") }
    let activity = args.count == 4 ? args[3] : "otworz-pomiar"
    let standard = ["otworz-pomiar", "Otwórz pomiar"].contains(activity)
    let available = current.area.map { buttons($0, limit: 60) } ?? []
    let matched = available.filter { button in
        button.id == activity || button.labels.contains(activity) ||
        (standard && (button.id == "otworz-pomiar" || button.labels.contains("Otwórz pomiar")))
    }
    guard matched.count <= 1, let winBox = box(current.window) else { fail("Niejednoznaczna kontrolka lub brak geometrii okna.") }
    let visible = current.area.flatMap { box($0) }?.intersection(winBox) ?? winBox
    var targetBox = CGRect.null
    if let item = matched.first {
        guard let bounds = box(item.element) else { fail("Wskazany przycisk nie podaje położenia.") }
        targetBox = bounds.intersection(visible)
        report["method"] = "AXButton-CGEvent"
        report["id"] = item.id
        report["labels"] = item.labels
    } else if standard && currentURL.path.hasPrefix("/_pomiar/") && available.isEmpty {
        // W przygotowanej stronie diagnostycznej jedyną kontrolką jest przycisk pokrywający viewport.
        targetBox = visible
        report["method"] = current.area == nil ? "neutral-window-center-CGEvent" : "neutral-webarea-center-CGEvent"
    } else { fail("Brak jednoznacznego przycisku na bieżącej stronie próby.") }
    guard !targetBox.isNull, targetBox.width > 1, targetBox.height > 1 else { fail("Punkt kliknięcia wypada poza widocznym oknem.") }
    let position = CGPoint(x: targetBox.midX, y: targetBox.midY)
    guard let down = CGEvent(mouseEventSource: source, mouseType: .leftMouseDown, mouseCursorPosition: position, mouseButton: .left),
          let up = CGEvent(mouseEventSource: source, mouseType: .leftMouseUp, mouseCursorPosition: position, mouseButton: .left) else { fail("Nie udało się utworzyć zdarzeń myszy.") }
    checkDocument()
    down.setIntegerValueField(.mouseEventClickState, value: 1)
    up.setIntegerValueField(.mouseEventClickState, value: 1)
    down.post(tap: .cghidEventTap)
    Thread.sleep(forTimeInterval: 0.05)
    up.post(tap: .cghidEventTap)
    report["point"] = ["x": position.x, "y": position.y]
} else if action == "nastepna" {
    guard host == "127.0.0.1", ["/app.html", "/_pomiar/sterownik.html"].contains(currentURL.path) else {
        fail("Przełączenie wymaga otwartej karty aplikacji lub sterownika na 127.0.0.1.")
    }
    let windows = attr(root, "AXWindows") as? [AXUIElement] ?? []
    let candidates = windows.filter { appDocument($0) != nil }
    report["matchingOtherWindows"] = candidates.count
    if candidates.count == 1, let other = candidates.first {
        checkDocument()
        guard let targetURL = appDocument(other) else { fail("Drugie okno aplikacji zmieniło adres.") }
        let result = AXUIElementPerformAction(other, "AXRaise" as CFString)
        guard result == .success else { fail("Safari odmówiło podniesienia okna aplikacji (AX \(result.rawValue)).") }
        if (attr(other, "AXMain") as? NSNumber)?.boolValue != true {
            report["setMainStatus"] = AXUIElementSetAttributeValue(other, "AXMain" as CFString, kCFBooleanTrue).rawValue
        }
        report["method"] = "AXRaise"
        report["raisedURL"] = targetURL.absoluteString
    } else {
        keyboard(48, .maskControl)
        report["method"] = "CGEvent-control-tab"
    }
} else {
    guard currentURL.lastPathComponent == "app.html" else { fail("Odświeżenie wymaga aktywnej karty lokalnego app.html.") }
    keyboard(0x0f, .maskCommand)
    report["method"] = "CGEvent-command-r"
}
report["beforeEventAt"] = before
report["afterEventAt"] = Date().timeIntervalSince1970
json(report)
