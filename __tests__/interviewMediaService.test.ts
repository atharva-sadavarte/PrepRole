import {NativeModules, Platform} from 'react-native';
import {
  checkCameraAvailable,
  captureNativeVideo,
  startNativeAudioRecording,
  stopNativeAudioRecording,
  startNativeAudioPlayback,
  speakQuestionText,
  stopQuestionSpeech,
  getNoAudioSignalHint,
} from '../src/services/interviewMediaService';
import {
  base64ToBytes,
  buildIndianMaleTtsPrompt,
  bytesToBase64,
  clearIndianSpeechCache,
  parseSampleRateFromMime,
  pcmBase64ToWavBase64,
} from '../src/services/indianSpeechService';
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

jest.mock('../src/config/env', () => ({
  GEMINI_API_KEY: 'test-gemini-api-key-value',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-supabase-anon-key',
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

  test('builds Indian male TTS prompts across regional and global languages', () => {
    expect(buildIndianMaleTtsPrompt('  Tell me about   yourself. ', 'en-US')).toBe(
      'Speak in English warmly and conversationally as an experienced 45-year-old Indian male hiring manager in an interview: Tell me about yourself.',
    );
    expect(buildIndianMaleTtsPrompt('नमस्ते', 'hi-IN')).toBe(
      'Speak in Hindi warmly and conversationally as an experienced 45-year-old Indian male hiring manager in an interview: नमस्ते',
    );
    expect(buildIndianMaleTtsPrompt('Hola amigo', 'es-ES')).toBe(
      'Speak in Spanish warmly and conversationally as an experienced 45-year-old Indian male hiring manager in an interview: Hola amigo',
    );
  });

  test('wraps raw 24kHz PCM audio into a valid RIFF WAV header', () => {
    expect(parseSampleRateFromMime('audio/l16; rate=24000; channels=1')).toBe(24000);
    expect(parseSampleRateFromMime('audio/L16;codec=pcm;rate=16000')).toBe(16000);

    const pcmBase64 = bytesToBase64(new Uint8Array([1, 2, 3, 4]));
    const wavBase64 = pcmBase64ToWavBase64(pcmBase64, 24000);
    const bytes = base64ToBytes(wavBase64);

    expect(bytes.length).toBe(48);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 16))).toBe('WAVEfmt ');
    expect(String.fromCharCode(...bytes.slice(36, 40))).toBe('data');
    expect(Array.from(bytes.slice(44, 48))).toEqual([1, 2, 3, 4]);
  });

  test('synthesizes Indian male neural speech with Algenib, caches it, and plays via native WAV player', async () => {
    clearIndianSpeechCache();
    const originalFetch = globalThis.fetch;
    const pcmBase64 = bytesToBase64(new Uint8Array([10, 20, 30, 40]));
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/l16; rate=24000; channels=1',
                    data: pcmBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    (globalThis as any).fetch = mockFetch;

    const mockPlayBase64 = jest.fn().mockResolvedValue({success: true});
    const mockSpeakRate = jest.fn();
    NativeModules.InterviewMediaModule = {
      playAudioBase64: mockPlayBase64,
      speakTextWithRate: mockSpeakRate,
    };

    try {
      const firstOk = await speakQuestionText('Describe your strengths.', 'hi-IN');
      expect(firstOk).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const fetchBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(
        fetchBody.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig
          .voiceName,
      ).toBe('Algenib');
      expect(fetchBody.contents[0].parts[0].text).toContain(
        '45-year-old Indian male hiring manager',
      );
      expect(mockPlayBase64).toHaveBeenCalledTimes(1);
      expect(mockPlayBase64.mock.calls[0][1]).toBe('wav');
      expect(mockSpeakRate).not.toHaveBeenCalled();

      // Second playback uses cache with zero additional network requests
      const secondOk = await speakQuestionText('Describe your strengths.', 'hi-IN');
      expect(secondOk).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockPlayBase64).toHaveBeenCalledTimes(2);
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('falls back to native TTS and supports clean stop cancellation', async () => {
    clearIndianSpeechCache();
    const originalFetch = globalThis.fetch;
    (globalThis as any).fetch = jest.fn().mockResolvedValue({ok: false, status: 503});

    const mockPlayBase64 = jest.fn();
    const mockSpeakRate = jest.fn().mockResolvedValue({success: true});
    const mockStop = jest.fn().mockResolvedValue(true);
    NativeModules.InterviewMediaModule = {
      playAudioBase64: mockPlayBase64,
      speakTextWithRate: mockSpeakRate,
      stopSpeech: mockStop,
    };

    try {
      const ok = await speakQuestionText('Tell me about yourself.', 'ta-IN', 0.83);
      expect(ok).toBe(true);
      expect(mockPlayBase64).not.toHaveBeenCalled();
      expect(mockSpeakRate).toHaveBeenCalledWith(
        'Tell me about yourself.',
        'ta-IN',
        0.83,
      );

      await stopQuestionSpeech();
      expect(mockStop).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('strips style directive when falling back to gemini-3.8-flash-tts after rate limits', async () => {
    clearIndianSpeechCache();
    const originalFetch = globalThis.fetch;
    const wavBase64 = bytesToBase64(new Uint8Array([1, 2, 3, 4]));
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({ok: false, status: 429})
      .mockResolvedValueOnce({ok: false, status: 429})
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/wav',
                      data: wavBase64,
                    },
                  },
                ],
              },
            },
          ],
        }),
      });
    (globalThis as any).fetch = mockFetch;

    const mockPlayBase64 = jest.fn().mockResolvedValue({success: true});
    NativeModules.InterviewMediaModule = {
      playAudioBase64: mockPlayBase64,
    };

    try {
      const ok = await speakQuestionText('Describe your architecture.', 'en-IN');
      expect(ok).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(mockFetch.mock.calls[2][0]).toContain('gemini-3.8-flash-tts');
      const body = JSON.parse(mockFetch.mock.calls[2][1].body);
      expect(body.contents[0].parts[0].text).toBe('Describe your architecture.');
      expect(mockPlayBase64).toHaveBeenCalledWith(wavBase64, 'wav');
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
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
