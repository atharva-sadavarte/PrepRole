import {NativeModules, Platform} from 'react-native';
import {
  checkCameraAvailable,
  captureNativeVideo,
  startNativeAudioRecording,
  stopNativeAudioRecording,
  startNativeAudioPlayback,
  speakQuestionText,
  getNoAudioSignalHint,
} from '../src/services/interviewMediaService';
import {
  analyzePersonalPitch,
  INITIAL_PITCH_NOTES,
} from '../src/services/pitchTrainerService';
import {analyzeInterviewIntro} from '../src/services/interviewAiService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('../src/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

jest.mock('../src/services/geminiClient', () => ({
  callGeminiApi: jest.fn(),
}));

describe('interviewMediaService cross-platform bridge', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'ios';
  });

  afterAll(() => {
    (Platform as any).OS = originalPlatform;
  });

  test('calls InterviewMediaModule natively on iOS instead of faking video capture', async () => {
    const mockCaptureVideo = jest.fn().mockRejectedValue({
      code: 'ERR_CAMERA_UNAVAILABLE',
      message: 'No camera on simulator',
    });
    NativeModules.InterviewMediaModule = {
      isCameraAvailable: jest.fn().mockResolvedValue(false),
      captureVideo: mockCaptureVideo,
    };

    expect(await checkCameraAvailable()).toBe(false);
    await expect(captureNativeVideo(180)).rejects.toThrow('CAMERA_UNAVAILABLE');
    expect(mockCaptureVideo).toHaveBeenCalledWith(180);
  });

  test('starts and stops native audio recording and playback on iOS', async () => {
    const mockStartRec = jest.fn().mockResolvedValue({success: true});
    const mockStopRec = jest.fn().mockResolvedValue({
      uri: 'file:///tmp/interview_audio.m4a',
      durationSeconds: 22,
      base64: 'A'.repeat(100),
    });
    const mockPlayback = jest
      .fn()
      .mockResolvedValue({playing: true, durationMs: 22000});

    NativeModules.InterviewMediaModule = {
      startAudioRecording: mockStartRec,
      stopAudioRecording: mockStopRec,
      startAudioPlayback: mockPlayback,
    };

    expect(await startNativeAudioRecording()).toBe(true);
    const stopped = await stopNativeAudioRecording();
    expect(stopped).toEqual({
      uri: 'file:///tmp/interview_audio.m4a',
      durationSeconds: 22,
      mimeType: 'audio/mp4',
      base64: 'A'.repeat(100),
      hasAudioSignal: undefined,
    });

    const playRes = await startNativeAudioPlayback(stopped.uri);
    expect(playRes).toEqual({playing: true, durationMs: 22000});
  });

  test('propagates hasAudioSignal false and provides platform diagnostic hints', async () => {
    NativeModules.InterviewMediaModule = {
      stopAudioRecording: jest.fn().mockResolvedValue({
        uri: 'file:///tmp/silent.m4a',
        durationSeconds: 16,
        base64: 'B'.repeat(100),
        hasAudioSignal: false,
      }),
    };

    const stopped = await stopNativeAudioRecording();
    expect(stopped.hasAudioSignal).toBe(false);
    expect(getNoAudioSignalHint()).toContain('iOS Simulator');
  });

  test('speaks question text via native TTS on iOS', async () => {
    const mockSpeak = jest.fn().mockResolvedValue({success: true});
    NativeModules.InterviewMediaModule = {
      speakTextWithRate: mockSpeak,
    };

    const ok = await speakQuestionText('Tell me about yourself.', 'en-US', 0.83);
    expect(ok).toBe(true);
    expect(mockSpeak).toHaveBeenCalledWith(
      'Tell me about yourself.',
      'en-US',
      0.83,
    );
  });
});

describe('Pitch and Interview analysis guards', () => {
  test('analyzePersonalPitch rejects empty transcript and empty media', async () => {
    await expect(
      analyzePersonalPitch({
        id: 'pitch-1',
        userId: 'user-1',
        status: 'draft',
        jobRole: 'Software Engineer',
        language: 'en-US',
        notes: INITIAL_PITCH_NOTES,
        transcript: '   ',
        durationSeconds: 20,
        recordingMode: 'audio',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow('NO_SPEECH_OR_MEDIA');
  });

  test('analyzeInterviewIntro rejects empty media and empty transcript', async () => {
    await expect(
      analyzeInterviewIntro({
        experienceLevel: 'fresher',
        recordingMode: 'audio',
        targetRole: 'Software Engineer',
        durationSeconds: 30,
        mediaBase64: '',
        transcriptText: '',
      }),
    ).rejects.toThrow(/No recorded audio or video data/);
  });
});
