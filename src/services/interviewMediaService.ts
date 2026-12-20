import {NativeModules, Platform, PermissionsAndroid} from 'react-native';
import {synthesizeIndianMaleWav} from './indianSpeechService';

let activeSpeechSession = 0;
let activeSpeechAbortController: AbortController | null = null;

function getMediaModule() {
  return NativeModules.InterviewMediaModule;
}

export interface MediaRecordingResult {
  uri: string;
  durationSeconds: number;
  mimeType: 'audio/mp4' | 'video/mp4';
  base64?: string;
  hasAudioSignal?: boolean;
}

/**
 * Returns a platform-specific troubleshooting hint when captured audio contains digital silence.
 */
export function getNoAudioSignalHint(): string {
  if (Platform.OS === 'ios') {
    return 'No audio signal reached the microphone. On iOS Simulator, allow Microphone for Simulator in macOS System Settings -> Privacy & Security -> Microphone and check Simulator -> I/O -> Audio Input. On a device, check microphone permissions and mute status.';
  }
  return 'No audio signal reached the microphone. Check that your microphone is not muted, no Bluetooth headset or active call is holding mic focus, and Microphone permission is enabled.';
}

export interface AudioPlaybackResult {
  playing: boolean;
  durationMs: number;
}

/**
 * Check whether the current device (or simulator) supports hardware video camera capture.
 */
export async function checkCameraAvailable(): Promise<boolean> {
  const mod = getMediaModule();
  if (mod?.isCameraAvailable) {
    try {
      const available = await mod.isCameraAvailable();
      return Boolean(available);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Request microphone permission on Android or iOS.
 */
export async function requestAudioPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message:
            'PrepRole needs access to your microphone so you can record your interview introduction and pitches.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn('Error requesting audio permission:', err);
      return false;
    }
  }

  const mod = getMediaModule();
  if (mod?.requestAudioPermission) {
    try {
      const granted = await mod.requestAudioPermission();
      return Boolean(granted);
    } catch (err) {
      console.warn('Error requesting iOS audio permission:', err);
      return false;
    }
  }

  return false;
}

/**
 * Request camera permission on Android or iOS.
 */
export async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
        {
          title: 'Camera Permission',
          message:
            'PrepRole needs access to your camera so you can record your video interview pitch.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn('Error requesting camera permission:', err);
      return false;
    }
  }

  const mod = getMediaModule();
  if (mod?.requestCameraPermission) {
    try {
      const granted = await mod.requestCameraPermission();
      return Boolean(granted);
    } catch (err) {
      console.warn('Error requesting iOS camera permission:', err);
      return false;
    }
  }

  return false;
}

/**
 * Starts native audio recording on Android and iOS.
 */
export async function startNativeAudioRecording(): Promise<boolean> {
  const mod = getMediaModule();
  if (!mod?.startAudioRecording) {
    console.warn('Native InterviewMediaModule.startAudioRecording is not linked.');
    return false;
  }

  try {
    const res = await mod.startAudioRecording();
    return Boolean(res?.success);
  } catch (err) {
    console.warn('startAudioRecording failed:', err);
    return false;
  }
}

/**
 * Stops native audio recording and returns uri, durationSeconds, mimeType, and base64.
 */
export async function stopNativeAudioRecording(
  fallbackDurationSeconds: number = 1,
): Promise<MediaRecordingResult> {
  const mod = getMediaModule();
  if (!mod?.stopAudioRecording) {
    throw new Error(
      'Native audio recorder is unavailable on this build. Please rebuild the app.',
    );
  }

  const res = await mod.stopAudioRecording();
  return {
    uri: res.uri,
    durationSeconds: res.durationSeconds || fallbackDurationSeconds,
    mimeType: 'audio/mp4',
    base64: res.base64,
    hasAudioSignal:
      typeof res.hasAudioSignal === 'boolean' ? res.hasAudioSignal : undefined,
  };
}

/**
 * Cancels and cleans up active native audio recording.
 */
export async function cancelNativeAudioRecording(): Promise<void> {
  const mod = getMediaModule();
  if (mod?.cancelAudioRecording) {
    try {
      await mod.cancelAudioRecording();
    } catch {
      // Ignore cleanup errors when no recording is active
    }
  }
}

/**
 * Starts audio playback from a local file URI or remote URL and returns duration metadata.
 */
export async function startNativeAudioPlayback(
  uri: string,
): Promise<AudioPlaybackResult> {
  const mod = getMediaModule();
  if (!mod?.startAudioPlayback) {
    return {playing: false, durationMs: 0};
  }

  try {
    const res = await mod.startAudioPlayback(uri);
    return {
      playing: Boolean(res?.playing),
      durationMs: Number(res?.durationMs) || 0,
    };
  } catch (e) {
    console.warn('startNativeAudioPlayback error:', e);
    return {playing: false, durationMs: 0};
  }
}

/**
 * Plays recorded audio/video sound from a local URI.
 */
export async function playNativeAudio(uri: string): Promise<boolean> {
  const res = await startNativeAudioPlayback(uri);
  return res.playing;
}

/**
 * Stops active audio playback.
 */
export async function stopNativeAudio(): Promise<void> {
  const mod = getMediaModule();
  if (mod?.stopAudioPlayback) {
    try {
      await mod.stopAudioPlayback();
    } catch (e) {
      console.warn('stopNativeAudio error:', e);
    }
  }
}

/**
 * Launches the native camera recorder (front-facing video) on Android or iOS.
 * Throws normalized Error codes: 'USER_CANCELLED', 'CAMERA_UNAVAILABLE', 'CAMERA_PERMISSION_DENIED'.
 */
export async function captureNativeVideo(
  maxDurationSeconds: number = 90,
): Promise<MediaRecordingResult> {
  const mod = getMediaModule();
  if (!mod?.captureVideo) {
    throw new Error('CAMERA_UNAVAILABLE');
  }

  try {
    const res = await mod.captureVideo(maxDurationSeconds);
    return {
      uri: res.uri,
      durationSeconds: res.durationSeconds || 1,
      mimeType: 'video/mp4',
      base64: res.base64,
    };
  } catch (err: any) {
    if (err?.code === 'ERR_CANCELLED') {
      throw new Error('USER_CANCELLED');
    }
    if (err?.code === 'ERR_CAMERA_UNAVAILABLE') {
      throw new Error('CAMERA_UNAVAILABLE');
    }
    if (err?.code === 'ERR_PERMISSION_DENIED') {
      throw new Error('CAMERA_PERMISSION_DENIED');
    }
    console.warn('Native captureVideo error:', err);
    throw err;
  }
}

/**
 * Speaks question or model answer text using a realistic Indian-accented male voice
 * across all supported languages:
 * 1) Gemini neural TTS (Indian male accent -> native WAV playback) when online & supported.
 * 2) Upgraded native on-device Indian male TTS (Android TextToSpeech / iOS AVSpeechSynthesizer).
 */
export async function speakQuestionText(
  text: string,
  languageTag: string = 'en-US',
  speechRate: number = 0.83,
): Promise<boolean> {
  const mod = getMediaModule();
  const sessionId = ++activeSpeechSession;
  if (activeSpeechAbortController) {
    activeSpeechAbortController.abort();
    activeSpeechAbortController = null;
  }

  // Prefer realistic neural Indian male speech when native WAV base64 player is available
  if (mod?.playAudioBase64) {
    const controller = new AbortController();
    activeSpeechAbortController = controller;
    try {
      const wavBase64 = await synthesizeIndianMaleWav(
        text,
        languageTag,
        controller.signal,
      );
      if (sessionId !== activeSpeechSession || controller.signal.aborted) {
        return false;
      }
      if (wavBase64) {
        const res = await mod.playAudioBase64(wavBase64, 'wav');
        if (sessionId !== activeSpeechSession) {
          return false;
        }
        if (res?.success) {
          return true;
        }
      }
    } catch (e) {
      if (sessionId !== activeSpeechSession) {
        return false;
      }
      console.warn(
        'Neural Indian male speech playback failed, falling back to native TTS:',
        e,
      );
    } finally {
      if (activeSpeechAbortController === controller) {
        activeSpeechAbortController = null;
      }
    }
  }

  if (sessionId !== activeSpeechSession) {
    return false;
  }

  if (mod?.speakTextWithRate) {
    try {
      const res = await mod.speakTextWithRate(text, languageTag, speechRate);
      if (res?.success) return true;
    } catch (e) {
      console.warn(
        'Native speakTextWithRate failed, trying standard speakText:',
        e,
      );
    }
  }

  if (sessionId !== activeSpeechSession) {
    return false;
  }

  if (mod?.speakText) {
    try {
      const res = await mod.speakText(text, languageTag);
      if (res?.success) return true;
    } catch (e) {
      console.warn('Native speakText failed:', e);
    }
  }

  return false;
}

/**
 * Stops question speech playback and aborts any in-flight neural synthesis.
 */
export async function stopQuestionSpeech(): Promise<void> {
  activeSpeechSession++;
  if (activeSpeechAbortController) {
    activeSpeechAbortController.abort();
    activeSpeechAbortController = null;
  }
  const mod = getMediaModule();
  if (mod?.stopSpeech) {
    try {
      await mod.stopSpeech();
    } catch (e) {
      console.warn('stopQuestionSpeech error:', e);
    }
  }
}

/**
 * Reads local media file as base64 string.
 */
export async function readMediaFileAsBase64(uriString: string): Promise<string> {
  const mod = getMediaModule();
  if (mod?.readFileAsBase64) {
    try {
      return await mod.readFileAsBase64(uriString);
    } catch (e) {
      console.warn('readMediaFileAsBase64 error:', e);
    }
  }
  return '';
}
