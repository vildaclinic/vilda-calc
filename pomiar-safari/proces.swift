import AppKit
import ApplicationServices
import Foundation

let safari = "com.apple.Safari"
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}
func applications() -> [NSRunningApplication] {
    NSRunningApplication.runningApplications(withBundleIdentifier: safari).filter { !$0.isTerminated }
}
func info(_ app: NSRunningApplication) -> [String: Any] {
    ["pid": Int(app.processIdentifier), "bundle": app.bundleIdentifier ?? "", "bundlePath": app.bundleURL?.path ?? "",
     "executable": app.executableURL?.path ?? "", "launchAt": app.launchDate?.timeIntervalSince1970 ?? 0,
     "terminated": app.isTerminated, "finishedLaunching": app.isFinishedLaunching]
}
func output(_ object: Any) {
    guard let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8)
    else { fail("Błąd serializacji.") }
    print(json)
}
let args = CommandLine.arguments
guard args.count >= 2 else { fail("Brak działania.") }
if args[1] == "lista" {
    let discovered = NSWorkspace.shared.urlForApplication(withBundleIdentifier: safari)
    let bundle = discovered.flatMap { Bundle(url: $0) }
    output(["instances": applications().map(info), "installedBundle": discovered?.path ?? "",
            "version": bundle?.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
            "uid": Int(getuid()), "userHome": FileManager.default.homeDirectoryForCurrentUser.path,
            "accessibilityTrusted": AXIsProcessTrusted(), "OS": ProcessInfo.processInfo.operatingSystemVersionString] as [String: Any])
} else if args[1] == "zamknij" {
    guard args.count == 4, let expectedPid = Int32(args[2]), let expectedDate = Double(args[3])
    else { fail("Brak dokładnej tożsamości procesu.") }
    let matches = applications()
    guard matches.count == 1, let target = matches.first, target.processIdentifier == expectedPid,
          target.bundleIdentifier == safari, target.executableURL?.lastPathComponent == "Safari",
          let launched = target.launchDate?.timeIntervalSince1970, abs(launched - expectedDate) < 0.001
    else { fail("Próba może zamknąć wyłącznie własną instancję Safari.") }
    guard target.terminate() else { fail("System odmówił standardowego żądania zamknięcia Safari.") }
    output(["requested": true, "target": info(target)] as [String: Any])
} else { fail("Nieznane działanie.") }
