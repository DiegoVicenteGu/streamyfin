import AVFoundation
import ExpoModulesCore
import SwiftUI
import UIKit
#if canImport(Translation)
import Translation
#endif

/**
 On-device helpers for the language-learning fork (Lingoflix):

 - `speak` / `stopSpeaking`: the system voice (AVSpeechSynthesizer). The audio
   session is left alone: the player owns it (see SystemVolumeModule's note),
   and its `.playback` category already lets speech through the silent switch.
 - `translationStatus` / `translate`: Apple's Translation framework, offline
   once the language pair is downloaded. A `TranslationSession` can only be
   obtained from SwiftUI's `.translationTask`, so a 1×1 invisible hosting view
   is added to the top view controller and driven from here. The first
   translation of a pair that is not on the device makes iOS offer the download.
 */
public class LingoNativeModule: Module {
  private let synthesizer = AVSpeechSynthesizer()
  /// TranslationBridge, typed loosely so this class needs no availability gate.
  private var bridgeStorage: AnyObject?

  public func definition() -> ModuleDefinition {
    Name("LingoNative")

    AsyncFunction("speak") { (text: String, language: String, rate: Double) in
      if self.synthesizer.isSpeaking {
        self.synthesizer.stopSpeaking(at: .immediate)
      }
      let utterance = AVSpeechUtterance(string: text)
      utterance.voice = AVSpeechSynthesisVoice(language: language)
      let clamped = min(max(rate, 0.3), 1.5)
      utterance.rate = AVSpeechUtteranceDefaultSpeechRate * Float(clamped)
      self.synthesizer.speak(utterance)
    }.runOnQueue(.main)

    AsyncFunction("stopSpeaking") {
      self.synthesizer.stopSpeaking(at: .immediate)
    }.runOnQueue(.main)

    AsyncFunction("translationStatus") { (from: String, to: String) async -> String in
      #if canImport(Translation)
      if #available(iOS 18.0, *) {
        let status = await LanguageAvailability().status(
          from: Locale.Language(identifier: from),
          to: Locale.Language(identifier: to)
        )
        switch status {
        case .installed: return "installed"
        case .supported: return "supported"
        case .unsupported: return "unsupported"
        @unknown default: return "unknown"
        }
      }
      #endif
      return "unavailable"
    }

    AsyncFunction("translate") { (text: String, from: String, to: String) async throws -> String in
      #if canImport(Translation)
      if #available(iOS 26.0, *) {
        // With the pair downloaded, iOS 26 gives a session with no view at
        // all; the hidden-view route below only remains for the download.
        let source = Locale.Language(identifier: from)
        let target = Locale.Language(identifier: to)
        let status = await LanguageAvailability().status(from: source, to: target)
        if status == .installed {
          let session = await self.installedSession(source: source, target: target)
          return try await session.translate(text).targetText
        }
      }
      if #available(iOS 18.0, *) {
        let bridge = await self.translationBridge()
        return try await bridge.translate(text, from: from, to: to)
      }
      #endif
      throw TranslationUnavailableException()
    }
  }

  #if canImport(Translation)
  /// TranslationSession for an installed pair, kept for reuse.
  private var installedStorage: (key: String, session: AnyObject)?

  @available(iOS 26.0, *)
  @MainActor
  private func installedSession(source: Locale.Language, target: Locale.Language) -> TranslationSession {
    let key = "\(source.minimalIdentifier)>\(target.minimalIdentifier)"
    if let stored = installedStorage, stored.key == key,
       let session = stored.session as? TranslationSession {
      return session
    }
    let session = TranslationSession(installedSource: source, target: target)
    installedStorage = (key, session)
    return session
  }

  @available(iOS 18.0, *)
  @MainActor
  private func translationBridge() -> TranslationBridge {
    let bridge: TranslationBridge
    if let existing = bridgeStorage as? TranslationBridge {
      bridge = existing
    } else {
      bridge = TranslationBridge()
      bridgeStorage = bridge
    }
    bridge.attachToTopViewController()
    return bridge
  }
  #endif
}

final class TranslationUnavailableException: Exception {
  override var reason: String {
    "On-device translation needs iOS 18 or later"
  }
}

final class TranslationTimeoutException: Exception {
  override var reason: String {
    "The translation did not start (language download declined or no view to host it)"
  }
}

#if canImport(Translation)
@available(iOS 18.0, *)
@MainActor
final class TranslationBridge: ObservableObject {
  @Published var configuration: TranslationSession.Configuration?

  private struct Request {
    let id: Int
    let text: String
    let continuation: CheckedContinuation<String, Error>
  }

  private var pending: [Request] = []
  private var nextId = 0
  private var pair: (from: String, to: String)?
  private var host: UIHostingController<TranslationHostView>?

  func translate(_ text: String, from: String, to: String) async throws -> String {
    try await withCheckedThrowingContinuation { continuation in
      nextId += 1
      let id = nextId
      pending.append(Request(id: id, text: text, continuation: continuation))
      if let pair, pair.from == from, pair.to == to, configuration != nil {
        // Same pair: run the task again for the new request.
        configuration?.invalidate()
      } else {
        pair = (from, to)
        configuration = TranslationSession.Configuration(
          source: Locale.Language(identifier: from),
          target: Locale.Language(identifier: to)
        )
      }
      // If the task never runs (download sheet dismissed, no window), do not
      // leave the caller waiting forever.
      Task { @MainActor [weak self] in
        try? await Task.sleep(nanoseconds: 20_000_000_000)
        self?.expire(id)
      }
    }
  }

  private func expire(_ id: Int) {
    guard let index = pending.firstIndex(where: { $0.id == id }) else { return }
    let request = pending.remove(at: index)
    request.continuation.resume(throwing: TranslationTimeoutException())
  }

  func run(_ session: TranslationSession) async {
    let batch = pending
    pending = []
    for request in batch {
      do {
        let response = try await session.translate(request.text)
        request.continuation.resume(returning: response.targetText)
      } catch {
        request.continuation.resume(throwing: error)
      }
    }
  }

  /// The view must sit under whatever is on screen, so the download sheet iOS
  /// may show can be presented from it (the player is a modal over the root).
  func attachToTopViewController() {
    guard let top = Self.topViewController() else { return }
    if let host, host.parent === top { return }
    if let host {
      host.willMove(toParent: nil)
      host.view.removeFromSuperview()
      host.removeFromParent()
    }
    let controller = UIHostingController(rootView: TranslationHostView(bridge: self))
    controller.view.frame = CGRect(x: 0, y: 0, width: 1, height: 1)
    controller.view.backgroundColor = .clear
    controller.view.isUserInteractionEnabled = false
    top.addChild(controller)
    top.view.addSubview(controller.view)
    controller.didMove(toParent: top)
    host = controller
  }

  private static func topViewController() -> UIViewController? {
    let window = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    var top = window?.rootViewController
    while let presented = top?.presentedViewController, !presented.isBeingDismissed {
      top = presented
    }
    return top
  }
}

@available(iOS 18.0, *)
struct TranslationHostView: View {
  @ObservedObject var bridge: TranslationBridge

  var body: some View {
    Color.clear
      .frame(width: 1, height: 1)
      .translationTask(bridge.configuration) { session in
        await bridge.run(session)
      }
  }
}
#endif
