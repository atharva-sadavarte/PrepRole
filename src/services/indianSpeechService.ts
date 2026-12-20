/* eslint-disable no-bitwise */
import {GEMINI_API_KEY} from '../config/env';
import {findLanguageOption} from '../i18n/languages';

interface GeminiTtsModelConfig {
  model: string;
  supportsStyleDirective: boolean;
}

const GEMINI_TTS_MODELS: readonly GeminiTtsModelConfig[] = [
  {model: 'gemini-2.5-flash-preview-tts', supportsStyleDirective: true},
  {model: 'gemini-3.1-flash-tts-preview', supportsStyleDirective: true},
  {model: 'gemini-3.8-flash-tts', supportsStyleDirective: false},
  {model: 'gemini-3.8-flash-lite-tts', supportsStyleDirective: false},
];

const INDIAN_MALE_VOICE_NAME = 'Algenib';
const MAX_CACHE_ENTRIES = 24;
const TTS_FETCH_TIMEOUT_MS = 12000;

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const wavCache = new Map<string, string>();

/**
 * Decodes a standard base64 string into bytes without relying on Node Buffer.
 */
export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean) {
    return new Uint8Array(0);
  }
  const len = clean.length;
  let padding = 0;
  if (clean.endsWith('==')) {
    padding = 2;
  } else if (clean.endsWith('=')) {
    padding = 1;
  }
  const out = new Uint8Array((len * 3) / 4 - padding);
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < BASE64_CHARS.length; i++) {
    lookup[BASE64_CHARS.charCodeAt(i)] = i;
  }

  let outIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = lookup[clean.charCodeAt(i)] ?? 0;
    const c1 = lookup[clean.charCodeAt(i + 1)] ?? 0;
    const ch2 = clean.charCodeAt(i + 2);
    const ch3 = clean.charCodeAt(i + 3);
    const c2 = ch2 === 61 ? 0 : lookup[ch2] ?? 0;
    const c3 = ch3 === 61 ? 0 : lookup[ch3] ?? 0;
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;

    if (outIdx < out.length) out[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < out.length) out[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < out.length) out[outIdx++] = triple & 0xff;
  }
  return out;
}

/**
 * Encodes a byte buffer into a standard base64 string.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;

    result += BASE64_CHARS[(triple >> 18) & 0x3f];
    result += BASE64_CHARS[(triple >> 12) & 0x3f];
    result += hasB1 ? BASE64_CHARS[(triple >> 6) & 0x3f] : '=';
    result += hasB2 ? BASE64_CHARS[triple & 0x3f] : '=';
  }
  return result;
}

/**
 * Extracts PCM sample rate from Gemini inlineData mimeType (e.g. "audio/l16; rate=24000").
 */
export function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (!match) return 24000;
  const parsed = parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 24000;
}

/**
 * Wraps raw signed 16-bit mono PCM audio in a standard 44-byte RIFF/WAVE header.
 */
export function pcmBase64ToWavBase64(
  pcmBase64: string,
  sampleRate: number = 24000,
): string {
  const pcmBytes = base64ToBytes(pcmBase64);
  const wavBytes = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wavBytes.buffer);
  const byteRate = sampleRate * 2; // mono * 16-bit (2 bytes/sample)

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      wavBytes[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeAscii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM linear quantization
  view.setUint16(22, 1, true); // Mono channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  wavBytes.set(pcmBytes, 44);

  return bytesToBase64(wavBytes);
}

/**
 * Formats a Gemini TTS directive so all languages use an authentic Indian male speaker accent.
 */
export function buildIndianMaleTtsPrompt(
  text: string,
  languageTag: string,
): string {
  const normalizedText = text.trim().replace(/\s+/g, ' ');
  const langOption = findLanguageOption(languageTag);
  const spokenLang = langOption.label.startsWith('English')
    ? 'English'
    : langOption.label;
  return `Speak in ${spokenLang} warmly and conversationally as an experienced 45-year-old Indian male hiring manager in an interview: ${normalizedText}`;
}

function getCacheKey(text: string, languageTag: string): string {
  const langOption = findLanguageOption(languageTag);
  const normText = text.trim().replace(/\s+/g, ' ');
  return `${langOption.code}::${normText}`;
}

function putInCache(key: string, wavBase64: string): void {
  if (wavCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = wavCache.keys().next().value;
    if (oldestKey !== undefined) {
      wavCache.delete(oldestKey);
    }
  }
  wavCache.set(key, wavBase64);
}

/**
 * Clears cached neural Indian male TTS audio clips.
 */
export function clearIndianSpeechCache(): void {
  wavCache.clear();
}

/**
 * Synthesizes realistic Indian-accented male speech WAV audio (base64) for any supported language.
 * Returns null if API key is missing, aborted, or network synthesis fails.
 */
export async function synthesizeIndianMaleWav(
  text: string,
  languageTag: string,
  externalSignal?: AbortSignal,
): Promise<string | null> {
  const cleanedText = text.trim();
  if (!cleanedText) return null;

  if (
    !GEMINI_API_KEY ||
    GEMINI_API_KEY.includes('YOUR_') ||
    GEMINI_API_KEY.trim().length < 10
  ) {
    return null;
  }

  const cacheKey = getCacheKey(cleanedText, languageTag);
  const cached = wavCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const normalizedPlainText = cleanedText.replace(/\s+/g, ' ');
  const directedPrompt = buildIndianMaleTtsPrompt(cleanedText, languageTag);

  for (const {model, supportsStyleDirective} of GEMINI_TTS_MODELS) {
    if (externalSignal?.aborted) {
      return null;
    }

    const requestText = supportsStyleDirective
      ? directedPrompt
      : normalizedPlainText;
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, {once: true});
    const timer = setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{parts: [{text: requestText}]}],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: INDIAN_MALE_VOICE_NAME,
                  },
                },
              },
            },
          }),
        },
      );

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const audioPart = Array.isArray(parts)
        ? parts.find((p: any) => p?.inlineData?.data)
        : null;
      const inlineData = audioPart?.inlineData;
      if (!inlineData?.data) {
        continue;
      }

      const mime = String(inlineData.mimeType || '').toLowerCase();
      const wavBase64 = mime.includes('wav')
        ? inlineData.data
        : pcmBase64ToWavBase64(
            inlineData.data,
            parseSampleRateFromMime(inlineData.mimeType),
          );

      if (wavBase64) {
        putInCache(cacheKey, wavBase64);
        return wavBase64;
      }
    } catch {
      if (externalSignal?.aborted) {
        return null;
      }
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return null;
}
