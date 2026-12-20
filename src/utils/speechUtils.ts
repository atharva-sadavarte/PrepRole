/**
 * Utility functions for Speech-to-Text validation and transcript sanitation.
 */

/**
 * Verifies if transcribed text contains genuine human speech rather than
 * silence placeholders, noise tags, or LLM hallucinated timestamps (e.g., "00:03", "[00:01]")
 */
export function isValidSpokenSpeech(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;

  if (trimmed === '[NO_SPEECH]') return false;

  // Noise / silence indicators
  if (
    /^(\[|\()(no\s*speech|silence|silent|inaudible|ambient(\s*noise)?|quiet|music|laughter|cough|applause|unclear)(\]|\))$/i.test(
      trimmed,
    )
  ) {
    return false;
  }

  // Exact timestamp or range, e.g. "00:03", "0:03", "[00:03]", "00:00 - 00:03", "(00:03:00)"
  if (
    /^(\[|\()?\s*(\d{1,2}:)?\d{1,2}:\d{2}(\s*[-–—]\s*(\d{1,2}:)?\d{1,2}:\d{2})?\s*(\]|\))?$/.test(
      trimmed,
    )
  ) {
    return false;
  }

  // Check if string contains actual letters (supports unicode letters across all languages)
  const lettersOnly = trimmed.replace(/[^\p{L}]/gu, '');
  if (lettersOnly.length < 2) {
    return false;
  }

  return true;
}

/**
 * Strips hallucinated timestamps and silence markers from speech-to-text outputs
 */
export function cleanSpokenTranscript(raw: string): string {
  if (!raw) return '';
  let cleaned = raw.replace(/^["']|["']$/g, '').trim();

  if (!isValidSpokenSpeech(cleaned)) {
    return '';
  }

  // Strip leading timestamps like "00:03 ", "[00:02] ", "00:00 - 00:04 "
  cleaned = cleaned
    .replace(
      /^(\[|\()?\s*(\d{1,2}:)?\d{1,2}:\d{2}(\s*[-–—]\s*(\d{1,2}:)?\d{1,2}:\d{2})?\s*(\]|\))?[\s:-]*/,
      '',
    )
    .trim();

  // Strip trailing timestamps like " [00:03]", " (00:05)"
  cleaned = cleaned
    .replace(
      /[\s:-]*(\[|\()?\s*(\d{1,2}:)?\d{1,2}:\d{2}\s*(\]|\))?$/,
      '',
    )
    .trim();

  if (!isValidSpokenSpeech(cleaned)) {
    return '';
  }

  return cleaned;
}

export interface SpeechTelemetrySummary {
  pacingWpm: number;
  fillerWords: {word: string; count: number}[];
}

const FILLER_PATTERNS: {label: string; regex: RegExp}[] = [
  {label: 'um', regex: /\bum+\b/gi},
  {label: 'uh', regex: /\buh+\b/gi},
  {label: 'like', regex: /\blike\b/gi},
  {label: 'basically', regex: /\bbasically\b/gi},
  {label: 'actually', regex: /\bactually\b/gi},
  {label: 'you know', regex: /\byou know\b/gi},
  {label: 'kind of', regex: /\bkind of\b/gi},
  {label: 'sort of', regex: /\bsort of\b/gi},
];

/**
 * Estimates words per minute and detects spoken filler phrases deterministically from a transcript.
 */
export function analyzeSpeechTelemetry(
  transcript?: string | null,
  durationSeconds: number = 60,
): SpeechTelemetrySummary {
  const clean = (transcript || '').trim();
  if (!clean) {
    return {pacingWpm: 0, fillerWords: []};
  }

  const words = clean.split(/\s+/).filter(Boolean);
  const effectiveMinutes = Math.max(durationSeconds, 10) / 60;
  const rawWpm = Math.round(words.length / effectiveMinutes);
  const pacingWpm = Math.min(260, Math.max(40, rawWpm));

  const fillerWords: {word: string; count: number}[] = [];
  for (const item of FILLER_PATTERNS) {
    const matches = clean.match(item.regex);
    if (matches && matches.length > 0) {
      fillerWords.push({word: item.label, count: matches.length});
    }
  }

  fillerWords.sort((a, b) => b.count - a.count);
  return {pacingWpm, fillerWords};
}
