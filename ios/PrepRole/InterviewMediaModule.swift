import AVFoundation
import Foundation
import React
import UIKit
import UniformTypeIdentifiers

/// Native iOS audio/video capture, playback, and speech synthesis module matching Android InterviewMediaModule.
@objc(InterviewMediaModule)
class InterviewMediaModule: NSObject,
  UIImagePickerControllerDelegate,
  UINavigationControllerDelegate,
  AVSpeechSynthesizerDelegate,
  AVAudioPlayerDelegate
{
  private var audioRecorder: AVAudioRecorder?
  private var currentAudioURL: URL?
  private var recordingStartTime: Date?
  private var meteringTimer: Timer?
  private var maxPeakPowerDb: Float = -160.0

  private var audioPlayer: AVPlayer?
  private var playbackObserver: NSObjectProtocol?

  private var speechSynthesizer: AVSpeechSynthesizer?
  private var ttsResolve: RCTPromiseResolveBlock?
  private var ttsReject: RCTPromiseRejectBlock?
  private var ttsTimeoutWorkItem: DispatchWorkItem?
  private var currentUtteranceId: String?

  private var speechAudioPlayer: AVAudioPlayer?
  private var speechAudioResolve: RCTPromiseResolveBlock?
  private var speechAudioReject: RCTPromiseRejectBlock?
  private var speechAudioTempURL: URL?

  private var videoResolve: RCTPromiseResolveBlock?
  private var videoReject: RCTPromiseRejectBlock?

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return true
  }

  deinit {
    stopAudioRecordingInternal()
    stopAudioPlaybackInternal()
    speechSynthesizer?.stopSpeaking(at: .immediate)
    speechAudioPlayer?.stop()
    if let url = speechAudioTempURL {
      try? FileManager.default.removeItem(at: url)
    }
  }

  // MARK: - Capabilities & Permissions

  private func supportsVideoCapture() -> Bool {
    guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
      return false
    }
    let hasCameraDevice =
      UIImagePickerController.isCameraDeviceAvailable(.front)
      || UIImagePickerController.isCameraDeviceAvailable(.rear)
    guard hasCameraDevice else {
      return false
    }
    let mediaTypes = UIImagePickerController.availableMediaTypes(for: .camera) ?? []
    return mediaTypes.contains(UTType.movie.identifier)
  }

  @objc
  func isCameraAvailable(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      resolve(self.supportsVideoCapture())
    }
  }

  @objc
  func requestAudioPermission(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission { granted in
        DispatchQueue.main.async {
          resolve(granted)
        }
      }
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission { granted in
        DispatchQueue.main.async {
          resolve(granted)
        }
      }
    }
  }

  @objc
  func requestCameraPermission(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard self.supportsVideoCapture() else {
        resolve(false)
        return
      }

      let status = AVCaptureDevice.authorizationStatus(for: .video)
      switch status {
      case .authorized:
        resolve(true)
      case .notDetermined:
        AVCaptureDevice.requestAccess(for: .video) { granted in
          DispatchQueue.main.async {
            resolve(granted)
          }
        }
      default:
        resolve(false)
      }
    }
  }

  // MARK: - Audio Recording

  @objc
  func startAudioRecording(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.stopAudioPlaybackInternal()
      self.speechSynthesizer?.stopSpeaking(at: .immediate)
      self.stopAudioRecordingInternal()

      do {
        let session = AVAudioSession.sharedInstance()
        #if targetEnvironment(simulator)
        let categoryOptions: AVAudioSession.CategoryOptions = [.defaultToSpeaker]
        #else
        let categoryOptions: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetooth]
        #endif
        try session.setCategory(
          .playAndRecord,
          mode: .default,
          options: categoryOptions
        )
        try session.setActive(true)

        let dir = FileManager.default.temporaryDirectory
          .appendingPathComponent("interview_recordings", isDirectory: true)
        if !FileManager.default.fileExists(atPath: dir.path) {
          try FileManager.default.createDirectory(
            at: dir,
            withIntermediateDirectories: true
          )
        }

        let fileURL = dir.appendingPathComponent(
          "interview_audio_\(Int(Date().timeIntervalSince1970 * 1000)).m4a"
        )
        let hwSampleRate = session.sampleRate
        let resolvedSampleRate: Double =
          (hwSampleRate >= 16000 && hwSampleRate <= 48000) ? hwSampleRate : 44100
        let settings: [String: Any] = [
          AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
          AVSampleRateKey: resolvedSampleRate,
          AVNumberOfChannelsKey: 1,
          AVEncoderBitRateKey: 96000,
          AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
        ]

        let recorder = try AVAudioRecorder(url: fileURL, settings: settings)
        recorder.isMeteringEnabled = true
        guard recorder.prepareToRecord(), recorder.record() else {
          reject(
            "ERR_START_RECORD",
            "Could not start audio recording on this device.",
            nil
          )
          return
        }

        self.maxPeakPowerDb = -160.0
        recorder.updateMeters()
        self.audioRecorder = recorder
        self.currentAudioURL = fileURL
        self.recordingStartTime = Date()

        self.meteringTimer = Timer.scheduledTimer(withTimeInterval: 0.15, repeats: true) { [weak self] _ in
          guard let self = self, let activeRecorder = self.audioRecorder else { return }
          activeRecorder.updateMeters()
          let peak = activeRecorder.peakPower(forChannel: 0)
          if peak > self.maxPeakPowerDb {
            self.maxPeakPowerDb = peak
          }
        }

        resolve([
          "success": true,
          "filePath": fileURL.path,
        ])
      } catch {
        self.audioRecorder = nil
        self.currentAudioURL = nil
        self.recordingStartTime = nil
        reject("ERR_START_RECORD", error.localizedDescription, error)
      }
    }
  }

  @objc
  func stopAudioRecording(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard let recorder = self.audioRecorder,
        let fileURL = self.currentAudioURL
      else {
        reject("ERR_NO_RECORDING", "No active audio recording session found", nil)
        return
      }

      self.meteringTimer?.invalidate()
      self.meteringTimer = nil
      recorder.updateMeters()
      let finalPeak = max(self.maxPeakPowerDb, recorder.peakPower(forChannel: 0))

      let startTime = self.recordingStartTime ?? Date()
      recorder.stop()
      self.audioRecorder = nil
      self.currentAudioURL = nil
      self.recordingStartTime = nil
      self.maxPeakPowerDb = -160.0

      let durationSeconds = max(1, Int(round(Date().timeIntervalSince(startTime))))

      DispatchQueue.global(qos: .userInitiated).async {
        do {
          let data = try Data(contentsOf: fileURL)
          let base64 = data.base64EncodedString()
          let hasAudioSignal = finalPeak > -110.0 && data.count > 512
          DispatchQueue.main.async {
            resolve([
              "uri": fileURL.absoluteString,
              "durationSeconds": durationSeconds,
              "mimeType": "audio/mp4",
              "base64": base64,
              "hasAudioSignal": hasAudioSignal,
              "maxPeakDb": Double(finalPeak),
            ])
          }
        } catch {
          DispatchQueue.main.async {
            reject("ERR_READ_FILE", error.localizedDescription, error)
          }
        }
      }
    }
  }

  @objc
  func cancelAudioRecording(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.stopAudioRecordingInternal()
      if let fileURL = self.currentAudioURL {
        try? FileManager.default.removeItem(at: fileURL)
      }
      self.currentAudioURL = nil
      self.recordingStartTime = nil
      resolve(true)
    }
  }

  private func stopAudioRecordingInternal() {
    meteringTimer?.invalidate()
    meteringTimer = nil
    maxPeakPowerDb = -160.0
    if let recorder = audioRecorder, recorder.isRecording {
      recorder.stop()
    }
    audioRecorder = nil
  }

  // MARK: - Playback (Supports .m4a audio, .mp4/.mov video audio tracks, and URLs)

  @objc
  func startAudioPlayback(
    _ uriString: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.stopAudioPlaybackInternal()

      guard let mediaURL = self.resolveMediaURL(from: uriString) else {
        reject("ERR_PLAY_AUDIO", "Invalid media URI: \(uriString)", nil)
        return
      }

      if mediaURL.isFileURL && !FileManager.default.fileExists(atPath: mediaURL.path) {
        reject("ERR_PLAY_AUDIO", "Recorded file does not exist on disk.", nil)
        return
      }

      do {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default, options: [])
        try session.setActive(true)
      } catch {
        // Proceed with playback attempt even if audio session category update fails
      }

      let asset = AVURLAsset(url: mediaURL)
      let durationSeconds = CMTimeGetSeconds(asset.duration)
      let durationMs =
        durationSeconds.isFinite && durationSeconds > 0
        ? Int(round(durationSeconds * 1000.0))
        : 0

      let item = AVPlayerItem(asset: asset)
      let player = AVPlayer(playerItem: item)
      self.audioPlayer = player

      self.playbackObserver = NotificationCenter.default.addObserver(
        forName: .AVPlayerItemDidPlayToEndTime,
        object: item,
        queue: .main
      ) { [weak self] _ in
        self?.stopAudioPlaybackInternal()
      }

      player.play()
      resolve([
        "playing": true,
        "durationMs": durationMs,
      ])
    }
  }

  @objc
  func stopAudioPlayback(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.stopAudioPlaybackInternal()
      resolve(true)
    }
  }

  private func stopAudioPlaybackInternal() {
    if let observer = playbackObserver {
      NotificationCenter.default.removeObserver(observer)
      playbackObserver = nil
    }
    audioPlayer?.pause()
    audioPlayer = nil
  }

  // MARK: - Video Capture

  @objc
  func captureVideo(
    _ maxDurationSeconds: Double,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard self.videoResolve == nil else {
        reject("ERR_IN_PROGRESS", "A video capture session is already pending", nil)
        return
      }

      guard self.supportsVideoCapture() else {
        reject(
          "ERR_CAMERA_UNAVAILABLE",
          "Video recording is not supported on this device or simulator.",
          nil
        )
        return
      }

      guard let presenter = self.topViewController() else {
        reject("ERR_NO_ACTIVITY", "Unable to locate a presenter view controller.", nil)
        return
      }

      let checkPermissionsAndPresent = {
        let micBlock: (@escaping (Bool) -> Void) -> Void = { done in
          if #available(iOS 17.0, *) {
            AVAudioApplication.requestRecordPermission(completionHandler: done)
          } else {
            AVAudioSession.sharedInstance().requestRecordPermission(done)
          }
        }

        AVCaptureDevice.requestAccess(for: .video) { camGranted in
          micBlock { micGranted in
            DispatchQueue.main.async {
              guard camGranted && micGranted else {
                reject(
                  "ERR_PERMISSION_DENIED",
                  "Camera and microphone permissions are required to record video.",
                  nil
                )
                return
              }

              guard self.supportsVideoCapture() else {
                reject(
                  "ERR_CAMERA_UNAVAILABLE",
                  "Video recording is not supported on this device or simulator.",
                  nil
                )
                return
              }

              let picker = UIImagePickerController()
              picker.delegate = self
              picker.sourceType = .camera
              picker.mediaTypes = [UTType.movie.identifier]
              picker.cameraCaptureMode = .video
              picker.cameraDevice =
                UIImagePickerController.isCameraDeviceAvailable(.front) ? .front : .rear
              picker.videoQuality = .typeMedium
              picker.videoMaximumDuration =
                maxDurationSeconds > 0 ? TimeInterval(maxDurationSeconds) : 90.0

              self.videoResolve = resolve
              self.videoReject = reject
              presenter.present(picker, animated: true)
            }
          }
        }
      }

      checkPermissionsAndPresent()
    }
  }

  func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
    picker.dismiss(animated: true) {
      let reject = self.videoReject
      self.videoResolve = nil
      self.videoReject = nil
      reject?("ERR_CANCELLED", "Video recording was cancelled by user", nil)
    }
  }

  func imagePickerController(
    _ picker: UIImagePickerController,
    didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
  ) {
    let rawMediaURL = info[.mediaURL] as? URL
    picker.dismiss(animated: true) {
      guard let resolve = self.videoResolve, let reject = self.videoReject else {
        return
      }
      self.videoResolve = nil
      self.videoReject = nil

      guard let sourceURL = rawMediaURL else {
        reject("ERR_FAILED", "Video recording failed or no data returned", nil)
        return
      }

      self.exportVideoToMp4AndReadBase64(sourceURL: sourceURL, resolve: resolve, reject: reject)
    }
  }

  private func exportVideoToMp4AndReadBase64(
    sourceURL: URL,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    let asset = AVURLAsset(url: sourceURL)
    let rawDuration = CMTimeGetSeconds(asset.duration)
    let durationSeconds = max(1, Int(round(rawDuration.isFinite ? rawDuration : 1.0)))

    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("interview_recordings", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let outputURL = dir.appendingPathComponent(
      "interview_video_\(Int(Date().timeIntervalSince1970 * 1000)).mp4"
    )

    let preset =
      AVAssetExportSession.exportPresets(compatibleWith: asset).contains(
        AVAssetExportPreset640x480
      )
      ? AVAssetExportPreset640x480
      : AVAssetExportPresetMediumQuality

    guard let exporter = AVAssetExportSession(asset: asset, presetName: preset) else {
      finishVideoResult(url: sourceURL, durationSeconds: durationSeconds, resolve: resolve, reject: reject)
      return
    }

    exporter.outputURL = outputURL
    exporter.outputFileType = .mp4
    exporter.shouldOptimizeForNetworkUse = true

    exporter.exportAsynchronously {
      if exporter.status == .completed {
        self.finishVideoResult(url: outputURL, durationSeconds: durationSeconds, resolve: resolve, reject: reject)
      } else {
        self.finishVideoResult(url: sourceURL, durationSeconds: durationSeconds, resolve: resolve, reject: reject)
      }
    }
  }

  private func finishVideoResult(
    url: URL,
    durationSeconds: Int,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let data = try Data(contentsOf: url)
        let base64 = data.base64EncodedString()
        DispatchQueue.main.async {
          resolve([
            "uri": url.absoluteString,
            "durationSeconds": durationSeconds,
            "mimeType": "video/mp4",
            "base64": base64,
          ])
        }
      } catch {
        DispatchQueue.main.async {
          reject("ERR_VIDEO_PROCESS", error.localizedDescription, error)
        }
      }
    }
  }

  // MARK: - Base64 File Reader

  @objc
  func readFileAsBase64(
    _ uriString: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let fileURL = resolveMediaURL(from: uriString) else {
      reject("ERR_BASE64", "Invalid file path: \(uriString)", nil)
      return
    }

    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let data = try Data(contentsOf: fileURL)
        let base64 = data.base64EncodedString()
        DispatchQueue.main.async {
          resolve(base64)
        }
      } catch {
        DispatchQueue.main.async {
          reject("ERR_BASE64", error.localizedDescription, error)
        }
      }
    }
  }

  // MARK: - Text-to-Speech

  @objc
  func speakText(
    _ text: String,
    languageTag: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    speakTextInternal(text: text, languageTag: languageTag, rateScale: 0.83, resolve: resolve, reject: reject)
  }

  @objc
  func speakTextWithRate(
    _ text: String,
    languageTag: String,
    rate: Double,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let clampedRate = (rate >= 0.5 && rate <= 2.0) ? rate : 0.83
    speakTextInternal(
      text: text,
      languageTag: languageTag,
      rateScale: clampedRate,
      resolve: resolve,
      reject: reject
    )
  }

  private func resolveIndianSpeechTag(_ languageTag: String) -> String {
    let trimmed = languageTag.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed.lowercased().hasPrefix("en") {
      return "en-IN"
    }
    return trimmed
  }

  private func selectMaleIndianVoice(for resolvedTag: String) -> (
    voice: AVSpeechSynthesisVoice?, matchedMale: Bool
  ) {
    let baseLang = String(resolvedTag.split(separator: "-").first ?? "en").lowercased()
    let rejectedFemaleTokens = [
      "lekha", "veena", "vani", "samantha", "karen", "moira", "tessa",
      "monica", "paulina", "amelie", "anna", "alice", "helena", "female"
    ]
    let preferredMaleTokens = ["rishi", "arjun", "karan", "neel", "nikhil", "daniel", "male"]

    var bestVoice: AVSpeechSynthesisVoice?
    var bestScore = Int.min
    var bestIsMale = false

    for voice in AVSpeechSynthesisVoice.speechVoices() {
      let vLang = voice.language.lowercased()
      guard vLang == baseLang || vLang.hasPrefix(baseLang + "-") else {
        continue
      }

      if #available(iOS 13.0, *) {
        if voice.gender == .female {
          continue
        }
      }

      let nameLower = voice.name.lowercased()
      let idLower = voice.identifier.lowercased()
      if rejectedFemaleTokens.contains(where: { nameLower.contains($0) || idLower.contains($0) }) {
        continue
      }

      var isMale = false
      var score = 100
      if #available(iOS 13.0, *) {
        if voice.gender == .male {
          score += 1000
          isMale = true
        }
      }
      if preferredMaleTokens.contains(where: { nameLower.contains($0) || idLower.contains($0) }) {
        score += 400
        isMale = true
      }
      if voice.language.caseInsensitiveCompare(resolvedTag) == .orderedSame {
        score += 500
      } else if vLang.hasSuffix("-in") {
        score += 350
      }
      if #available(iOS 16.0, *) {
        if voice.quality == .premium {
          score += 150
        } else if voice.quality == .enhanced {
          score += 100
        }
      } else if voice.quality == .enhanced {
        score += 100
      }

      if score > bestScore {
        bestScore = score
        bestVoice = voice
        bestIsMale = isMale
      }
    }

    if let bestVoice = bestVoice {
      return (bestVoice, bestIsMale)
    }
    let fallback =
      AVSpeechSynthesisVoice(language: resolvedTag)
      ?? AVSpeechSynthesisVoice(language: "en-IN")
      ?? AVSpeechSynthesisVoice(language: "en-US")
    return (fallback, false)
  }

  private func speakTextInternal(
    text: String,
    languageTag: String,
    rateScale: Double,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.clearPendingTts(asSuccess: false)
      self.stopSpeechAudioPlayer(resolveAsSuccess: true)

      do {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try session.setActive(true)
      } catch {}

      if self.speechSynthesizer == nil {
        let synth = AVSpeechSynthesizer()
        synth.delegate = self
        self.speechSynthesizer = synth
      } else {
        self.speechSynthesizer?.stopSpeaking(at: .immediate)
      }

      let utterance = AVSpeechUtterance(string: text)
      let resolvedTag = self.resolveIndianSpeechTag(languageTag)
      let selection = self.selectMaleIndianVoice(for: resolvedTag)
      utterance.voice = selection.voice

      // Map Android-style 1.0 baseline (0.83 calm cadence) onto a natural conversational iOS pace (~0.48)
      let iosRate = max(
        AVSpeechUtteranceMinimumSpeechRate,
        min(
          AVSpeechUtteranceMaximumSpeechRate,
          AVSpeechUtteranceDefaultSpeechRate * Float(rateScale) * 1.15
        )
      )
      utterance.rate = iosRate
      // Keep pitch natural without robotic vocoder artifacts
      utterance.pitchMultiplier = selection.matchedMale ? 0.98 : 0.92

      let utteranceId = "utterance_\(Int(Date().timeIntervalSince1970 * 1000))"
      self.currentUtteranceId = utteranceId
      self.ttsResolve = resolve
      self.ttsReject = reject

      let timeoutSec = max(7.0, Double(text.count) * 0.14)
      let workItem = DispatchWorkItem { [weak self] in
        self?.resolvePendingTts(utteranceId: utteranceId)
      }
      self.ttsTimeoutWorkItem = workItem
      DispatchQueue.main.asyncAfter(deadline: .now() + timeoutSec, execute: workItem)

      self.speechSynthesizer?.speak(utterance)
    }
  }

  func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer,
    didFinish utterance: AVSpeechUtterance
  ) {
    if let utteranceId = currentUtteranceId {
      resolvePendingTts(utteranceId: utteranceId)
    }
  }

  func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer,
    didCancel utterance: AVSpeechUtterance
  ) {
    if let utteranceId = currentUtteranceId {
      resolvePendingTts(utteranceId: utteranceId)
    }
  }

  @objc
  func playAudioBase64(
    _ base64String: String,
    fileExtension: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.speechSynthesizer?.stopSpeaking(at: .immediate)
      self.clearPendingTts(asSuccess: true)
      self.stopSpeechAudioPlayer(resolveAsSuccess: true)

      guard let audioData = Data(base64Encoded: base64String, options: .ignoreUnknownCharacters),
        !audioData.isEmpty
      else {
        reject("ERR_AUDIO_DECODE", "Failed to decode base64 speech audio", nil)
        return
      }

      let rawExt = fileExtension.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
      let allowed = rawExt.filter { $0.isLetter || $0.isNumber }
      let safeExt = allowed.isEmpty ? "wav" : allowed
      let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(
        "tts_\(UUID().uuidString).\(safeExt)"
      )

      do {
        try audioData.write(to: tempURL, options: .atomic)
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try session.setActive(true)

        let player = try AVAudioPlayer(contentsOf: tempURL)
        player.delegate = self
        player.prepareToPlay()
        self.speechAudioPlayer = player
        self.speechAudioTempURL = tempURL
        self.speechAudioResolve = resolve
        self.speechAudioReject = reject

        if !player.play() {
          self.stopSpeechAudioPlayer(resolveAsSuccess: false)
          reject("ERR_AUDIO_PLAY", "AVAudioPlayer failed to start playback", nil)
        }
      } catch {
        try? FileManager.default.removeItem(at: tempURL)
        self.stopSpeechAudioPlayer(resolveAsSuccess: false)
        reject("ERR_AUDIO_PLAY", error.localizedDescription, error)
      }
    }
  }

  func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
    DispatchQueue.main.async {
      guard player === self.speechAudioPlayer else { return }
      let resolve = self.speechAudioResolve
      self.stopSpeechAudioPlayer(resolveAsSuccess: false)
      resolve?(["success": flag])
    }
  }

  func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
    DispatchQueue.main.async {
      guard player === self.speechAudioPlayer else { return }
      let reject = self.speechAudioReject
      self.stopSpeechAudioPlayer(resolveAsSuccess: false)
      reject?("ERR_AUDIO_DECODE", error?.localizedDescription ?? "Speech audio decode error", error)
    }
  }

  private func stopSpeechAudioPlayer(resolveAsSuccess: Bool) {
    speechAudioPlayer?.delegate = nil
    speechAudioPlayer?.stop()
    speechAudioPlayer = nil

    if let tempURL = speechAudioTempURL {
      try? FileManager.default.removeItem(at: tempURL)
      speechAudioTempURL = nil
    }

    let resolve = speechAudioResolve
    speechAudioResolve = nil
    speechAudioReject = nil
    if resolveAsSuccess, let resolve = resolve {
      resolve(["success": true, "stopped": true])
    }
  }

  @objc
  func stopSpeech(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.speechSynthesizer?.stopSpeaking(at: .immediate)
      self.clearPendingTts(asSuccess: true)
      self.stopSpeechAudioPlayer(resolveAsSuccess: true)
      resolve(true)
    }
  }

  private func resolvePendingTts(utteranceId: String) {
    ttsTimeoutWorkItem?.cancel()
    ttsTimeoutWorkItem = nil
    guard let resolve = ttsResolve else { return }
    ttsResolve = nil
    ttsReject = nil
    currentUtteranceId = nil
    resolve([
      "success": true,
      "utteranceId": utteranceId,
    ])
  }

  private func clearPendingTts(asSuccess: Bool) {
    ttsTimeoutWorkItem?.cancel()
    ttsTimeoutWorkItem = nil
    if asSuccess, let resolve = ttsResolve {
      resolve([
        "success": true,
        "utteranceId": currentUtteranceId ?? "",
      ])
    }
    ttsResolve = nil
    ttsReject = nil
    currentUtteranceId = nil
  }

  // MARK: - Helpers

  private func resolveMediaURL(from uriString: String) -> URL? {
    if uriString.hasPrefix("http://") || uriString.hasPrefix("https://")
      || uriString.hasPrefix("file://")
    {
      return URL(string: uriString)
    }
    return URL(fileURLWithPath: uriString)
  }

  private func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
    let keyWindow =
      scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow })
      ?? scenes.first?.windows.first

    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }
}
