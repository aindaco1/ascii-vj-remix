#if SIRI_PREVIEW && os(macOS) && arch(arm64) && compiler(>=6.4) && canImport(AppIntents, _version: 301.2.12.2)
import AppIntents
import Darwin

@available(macOS 27.3, *)
@AppIntent(.tool)
struct VideoOutputSettingsIntent: AppIntent {
    static let title: LocalizedStringResource = "Check Video Sharing Settings"
    static let description = IntentDescription("Report which NDI and Syphon outputs are enabled in ASCII VJ Remix. This does not test delivery.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        try Task.checkCancellation()
        let message = switch dw_siri_video_outputs() {
        case 0: "NDI and Syphon outputs are disabled."
        case 1: "Only NDI output is enabled."
        case 2: "Only Syphon output is enabled."
        case 3: "NDI and Syphon outputs are enabled."
        default: "Video sharing settings are unavailable."
        }
        return .result(value: message, dialog: "\(message)")
    }
}

@available(macOS 27.3, *)
private enum LookFailure: LocalizedError {
    case unavailable, tempo
    var errorDescription: String? {
        switch self {
        case .tempo: "Choose a tempo from 40 to 240 BPM."
        case .unavailable: "Check that Remix is running, with room for a preset and no transition or playlist in progress."
        }
    }
}

@available(macOS 27.3, *)
@AppIntent(.tool)
struct SaveRemixLookIntent: AppIntent {
    static let title: LocalizedStringResource = "Save Current Look"
    static let description = IntentDescription("Save a new visual preset from the running Remix canvas. No audio or images are captured.")
    static var supportedModes: IntentModes { .foreground }
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    @concurrent
    func perform() async throws -> some IntentResult {
        try Task.checkCancellation()
        guard pthread_main_np() == 0, dw_siri_look(0) == 1 else { throw LookFailure.unavailable }
        return .result()
    }
}

@available(macOS 27.3, *)
@AppIntent(.tool)
struct FadeRemixLookIntent: AppIntent {
    static let title: LocalizedStringResource = "Fade to the Next Preset"
    static let description = IntentDescription("Start an eight-beat transition to the next visual preset at the given tempo after confirmation.")
    static var supportedModes: IntentModes { .foreground }
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    @Parameter(title: "Tempo in BPM") var tempo: Int

    @concurrent
    func perform() async throws -> some IntentResult {
        guard (40...240).contains(tempo) else { throw LookFailure.tempo }
        try await requestConfirmation(dialog: "Start the eight-beat transition at \(tempo) BPM now?")
        try Task.checkCancellation()
        guard pthread_main_np() == 0, dw_siri_look(Int32(tempo)) == 1 else { throw LookFailure.unavailable }
        return .result()
    }
}
#endif
