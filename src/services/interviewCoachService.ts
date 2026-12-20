import AsyncStorage from '@react-native-async-storage/async-storage';
import {supabase} from '../lib/supabase';
import {
  InterviewJourney,
  JourneyRound,
  InterviewAttempt,
  JobRoleValidationResponse,
  SocraticMessage,
  ExperienceTrack,
} from '../types/interviewCoach';
import {callGeminiApi} from './geminiClient';
import {getLanguagePromptName} from '../i18n/languages';
import {
  isValidSpokenSpeech,
  cleanSpokenTranscript,
  analyzeSpeechTelemetry,
} from '../utils/speechUtils';
export {isValidSpokenSpeech, cleanSpokenTranscript};

function cleanJson(text: string): any {
  let cleaned = text.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  return JSON.parse(cleaned);
}

const STORAGE_KEYS = {
  JOURNEYS: '@preprole_interview_journeys',
  ATTEMPTS: '@preprole_interview_attempts',
  AUTO_RESUME_SUPPRESSED: '@preprole_auto_resume_suppressed',
  EXIT_SURVEY_DISMISSED: '@preprole_exit_survey_dismissed',
  LANGUAGE_PREF: '@preprole_interview_lang',
};

// In-memory session suppression flag (per app launch)
let isAutoResumeSuppressedThisSession = false;

export function setAutoResumeSuppressed(suppressed: boolean) {
  isAutoResumeSuppressedThisSession = suppressed;
}

export function isAutoResumeSuppressed(): boolean {
  return isAutoResumeSuppressedThisSession;
}

const SINGLE_WORD_BASIC_ROLES = new Set([
  'accountant',
  'architect',
  'banker',
  'consultant',
  'designer',
  'recruiter',
  'tester',
  'teacher',
  'nurse',
  'pharmacist',
  'marketer',
  'analyst',
  'devops',
]);

function toTitleCaseRole(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * AI Socratic Dialogue for Job Role Validation
 */
export async function validateJobRoleSocratic(
  history: SocraticMessage[],
  newMessage: string,
  language: string = 'en-US',
  learnerCountry: string = 'India',
): Promise<JobRoleValidationResponse> {
  const cleanInput = newMessage.trim();
  const userTurnCount = Math.max(
    1,
    history.filter(m => m.role === 'user').length,
  );
  const priorHistory = (
    history.length > 0 &&
    history[history.length - 1].role === 'user' &&
    history[history.length - 1].content.trim() === cleanInput
      ? history.slice(0, -1)
      : history
  )
    .map(m => `${m.role === 'user' ? 'Candidate' : 'Coach'}: ${m.content}`)
    .join('\n');

  const langName = getLanguagePromptName(language);
  const systemInstruction = `
You are a helpful AI Interview Coach conducting a brief intake check with a job candidate.
Your goal is to confirm the candidate's target job role smoothly without unnecessary follow-up questions.
Learner Country: ${learnerCountry}
Language: ${langName} (${language})
Candidate Replies So Far: ${userTurnCount}

RULES:
1. ACCEPT BASIC & STANDARD ROLES IMMEDIATELY ("end": true). Standard job titles such as "Software Engineer", "Software Developer", "Web Developer", "Frontend Developer", "Backend Developer", "Full Stack Developer", "Mobile App Developer", "Data Analyst", "Business Analyst", "Product Manager", "Project Manager", "UI/UX Designer", "QA Engineer", "DevOps Engineer", "Digital Marketer", "Sales Executive", "Sales Associate", "Accountant", "HR Executive", "Customer Support", "Nurse", or "Teacher" are ALREADY complete and valid target roles.
   - NEVER ask follow-up questions about seniority (junior/senior), tech stack (React/Java/Python/AWS), or sub-specialization when the user already gave a clear basic job title.
   - Set "end": true, return clean title in "final_title", write a crisp 1-2 sentence "jobDescription", give an encouraging 1-sentence confirmation message, and stop.
2. ONLY ask 1 brief, friendly clarifying question ("end": false) if Candidate Replies So Far is 1 AND the input has NO clear field at all (e.g. only "job", "developer", "engineer", "manager", "fresher", "intern", "IT", or gibberish).
3. If Candidate Replies So Far >= 2 and the input mentions any work field or preference, finalize the closest clean standard role title immediately and set "end": true. Never interrogate beyond 1 clarifying question.
4. If what they typed is gibberish or unrelated nonsense, politely ask for a job title and set "end": false.
5. Write "message" and "jobDescription" naturally in ${langName}. Use standard recognizable role title in "final_title".

STRICT JSON OUTPUT FORMAT ONLY:
{
  "end": boolean,
  "final_title": string | null,
  "user_title": string,
  "message": string,
  "jobDescription": string | null
}
`;

  const userContent = priorHistory
    ? `PREVIOUS CONVERSATION:\n${priorHistory}\n\nCandidate's New Input: "${cleanInput}"`
    : `Candidate's Input: "${cleanInput}"`;

  try {
    const data = await callGeminiApi({
      systemInstruction: {parts: [{text: systemInstruction}]},
      contents: [{role: 'user', parts: [{text: userContent}]}],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    });

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (rawText) {
      const parsed = JSON.parse(rawText.trim());
      const hasLetters = /[\p{L}]{2,}/u.test(cleanInput);
      const shouldForceConfirm =
        userTurnCount >= 2 && hasLetters && !parsed.end;
      const resolvedTitle =
        parsed.final_title ||
        (shouldForceConfirm ? toTitleCaseRole(cleanInput) : undefined);

      return {
        end: Boolean(parsed.end || shouldForceConfirm),
        final_title: resolvedTitle,
        user_title: parsed.user_title || cleanInput,
        message:
          parsed.message ||
          (resolvedTitle
            ? `Great! Let us prepare for your "${resolvedTitle}" interview.`
            : 'Great! Could you share which field or role you are aiming for?'),
        jobDescription:
          parsed.jobDescription ||
          (resolvedTitle
            ? `10-round progressive interview practice tailored for ${resolvedTitle}.`
            : undefined),
      };
    }
  } catch (e) {
    console.warn('validateJobRoleSocratic AI call failed, using fallback heuristic:', e);
  }

  // Fallback heuristic if offline or error
  const normalized = toTitleCaseRole(cleanInput);
  const words = cleanInput.split(/\s+/).filter(Boolean);
  const isSpecific =
    (cleanInput.length >= 4 && words.length >= 2) ||
    SINGLE_WORD_BASIC_ROLES.has(cleanInput.toLowerCase()) ||
    userTurnCount >= 2;

  if (isSpecific && /[\p{L}]{2,}/u.test(cleanInput)) {
    return {
      end: true,
      final_title: normalized,
      user_title: cleanInput,
      message: `Great! We will prepare you across 10 progressive rounds for "${normalized}".`,
      jobDescription: `Target preparation for ${normalized} covering foundational skills, problem-solving, and behavioral rounds.`,
    };
  }

  return {
    end: false,
    user_title: cleanInput,
    message: `Which area or role would you like to focus on for "${cleanInput}"? (e.g. Software Developer, Data Analyst, or Product Manager)`,
  };
}

import {
  getFallback10RoundQuestions,
  sanitize10RoundQuestions,
} from '../utils/interviewQuestions';
export {getFallback10RoundQuestions, sanitize10RoundQuestions};

export interface GenerateQuestionsOptions {
  experienceTrack?: ExperienceTrack;
  resumeSummary?: string;
  matchedSkills?: string[];
  missingSkills?: string[];
  projectFocus?: string;
}

/**
 * Generate 10-round questions skeleton for confirmed job role
 */
export async function generate10RoundQuestions(
  jobRole: string,
  language: string = 'en-US',
  learnerCountry: string = 'India',
  options?: GenerateQuestionsOptions,
): Promise<JourneyRound[]> {
  const track = options?.experienceTrack || 'experienced';
  const trackLabel =
    track === 'fresher'
      ? 'Student / Campus Fresher (0-1 years experience; focus on academic/personal projects, internships, core fundamentals, and learning agility — DO NOT assume years of corporate seniority)'
      : track === 'leadership'
      ? 'Tech Lead / Career Switcher (focus on architecture leadership, mentoring, cross-team alignment, and domain transition narrative)'
      : 'Experienced Individual Contributor (focus on production engineering, measurable business metrics, scalability trade-offs, and ownership)';

  const cvBlockLines: string[] = [];
  if (options?.resumeSummary) {
    cvBlockLines.push(`Candidate CV Summary: ${options.resumeSummary}`);
  }
  if (options?.matchedSkills && options.matchedSkills.length > 0) {
    cvBlockLines.push(
      `Candidate Verified Skills: ${options.matchedSkills.slice(0, 8).join(', ')}`,
    );
  }
  if (options?.missingSkills && options.missingSkills.length > 0) {
    cvBlockLines.push(
      `Skill Gaps to Probe Constructively: ${options.missingSkills.slice(0, 5).join(', ')}`,
    );
  }
  if (options?.projectFocus) {
    cvBlockLines.push(
      `Specific Project / Experience to Grill On: "${options.projectFocus}" (Dedicate Rounds 3 and 5 specifically to walking through and debugging this project!).`,
    );
  }

  const cvContextSection =
    cvBlockLines.length > 0
      ? `\nPERSONALIZED CANDIDATE CONTEXT:\n${cvBlockLines.join('\n')}\nWeave these real skills, gaps, or projects naturally into Rounds 2-8.\n`
      : '';

  const langName = getLanguagePromptName(language);
  const prompt = `
You are an expert technical interviewer and executive talent recruiter.
Generate exactly 10 structured, realistic interview questions for a candidate targeting the role: "${jobRole}".
Candidate Level Track: ${trackLabel}
Country: ${learnerCountry}
Language: ${langName} (${language})
CRITICAL LANGUAGE RULE: Write every "question", "contextHint", and "sampleAnswer" naturally in ${langName} (keep standard technical terms clear and accurate). Keep JSON "level" values ("warmup", "easy", "medium", "hard") in English.
${cvContextSection}
STRICT PROGRESSIVE DIFFICULTY CRITERIA:
- Round 1 [Warm-up]: Classic "Tell me about yourself" introductory question tailored specifically to the ${jobRole} role (${track === 'fresher' ? 'highlighting education, projects, and enthusiasm' : 'highlighting relevant background and impact'}).
- Rounds 2-4 [Easy]: Foundational core knowledge & workflows for ${track === 'fresher' ? 'entry-level fundamentals, project implementation & teamwork' : 'core tools, shipping workflow & code review collaboration'}.
- Rounds 5-8 [Medium]: Problem solving, debugging bottlenecks, handling shifting scope, evaluating trade-offs, and resolving team disagreements.
- Rounds 9-10 [Hard]: High-stakes scenario triage / debugging edge cases and Round 10 Real Interview capstone design challenge adapted to ${track === 'fresher' ? 'fresh graduate architecture level' : 'production scale'}.

STRICT JSON OUTPUT FORMAT:
{
  "questions": [
    {
      "roundNumber": 1,
      "level": "warmup",
      "question": "(Write strictly in ${langName}) Classic introductory question asking the candidate to tell about themselves, their background, and why they are interested in ${jobRole}.",
      "contextHint": "(Write strictly in ${langName}) Coaching tip explaining what recruiters listen for and how to structure the response.",
      "sampleAnswer": "(Write strictly in ${langName}) A 4-5 star exemplary answer demonstrating structure and depth."
    }
  ]
}
`;

  try {
    const data = await callGeminiApi({
      contents: [{role: 'user', parts: [{text: prompt}]}],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    });

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (rawText) {
      const parsed = JSON.parse(rawText.trim());
      if (Array.isArray(parsed.questions) && parsed.questions.length === 10) {
        return sanitize10RoundQuestions(parsed.questions, jobRole, language);
      }
    }
  } catch (err) {
    console.warn('generate10RoundQuestions AI call failed, using fallback:', err);
  }

  // Fallback 10-round questions generator with unique, progressive questions
  return getFallback10RoundQuestions(jobRole);
}

const NON_LATIN_BASE_LANGS = new Set([
  'hi',
  'mr',
  'ta',
  'te',
  'bn',
  'gu',
  'kn',
  'ml',
  'pa',
  'or',
  'as',
]);

function roundLooksUntranslatedEnglish(
  round: JourneyRound,
  targetBaseLang: string,
): boolean {
  if (targetBaseLang === 'en') return false;
  if (/^Tell me about yourself, your background/i.test(round.question || '')) {
    return true;
  }
  if (NON_LATIN_BASE_LANGS.has(targetBaseLang)) {
    const hasNativeScript = Array.from(round.question || '').some(
      ch => ch.charCodeAt(0) > 127,
    );
    if (!hasNativeScript) return true;
  }
  return false;
}

/**
 * Translates saved interview journey questions, hints, and sample answers when the active
 * app language changed or when any saved round remained in English under a localized session.
 */
export async function translateJourneyRoundsIfNeeded(
  journey: InterviewJourney,
  targetLanguage: string,
): Promise<InterviewJourney> {
  if (!journey?.rounds?.length || !targetLanguage) {
    return journey;
  }

  const targetBase = targetLanguage.split('-')[0].toLowerCase();
  const journeyBase = (journey.language || 'en-US').split('-')[0].toLowerCase();
  const languageSwitched = journeyBase !== targetBase;

  const roundsToTranslate = languageSwitched
    ? journey.rounds
    : journey.rounds.filter(r => roundLooksUntranslatedEnglish(r, targetBase));

  if (roundsToTranslate.length === 0) {
    return journey;
  }

  const langName = getLanguagePromptName(targetLanguage);
  const itemsPayload = roundsToTranslate.map(r => ({
    roundNumber: r.roundNumber,
    question: r.question,
    contextHint: r.contextHint || '',
    sampleAnswer: r.sampleAnswer || '',
  }));

  const prompt = `Translate cleanly and naturally into ${langName} (${targetLanguage}) for a ${journey.jobRole} interview coach screen.
Keep standard technical terms clear and preserve the original meaning and coaching tone.
Return ONLY valid JSON:
{
  "translations": [
    {
      "roundNumber": 1,
      "question": "translated question",
      "contextHint": "translated contextHint",
      "sampleAnswer": "translated sampleAnswer"
    }
  ]
}

INPUT:
${JSON.stringify(itemsPayload)}`;

  try {
    const data = await callGeminiApi({
      contents: [{role: 'user', parts: [{text: prompt}]}],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    });
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return journey;

    const parsed = JSON.parse(rawText.trim());
    const list: any[] = Array.isArray(parsed?.translations)
      ? parsed.translations
      : [];
    if (list.length === 0) return journey;

    const byRound = new Map<number, any>();
    for (const item of list) {
      if (typeof item?.roundNumber === 'number') {
        byRound.set(item.roundNumber, item);
      }
    }

    const updatedRounds = journey.rounds.map(r => {
      const tr = byRound.get(r.roundNumber);
      if (!tr) return r;
      return {
        ...r,
        question:
          typeof tr.question === 'string' && tr.question.trim()
            ? tr.question.trim()
            : r.question,
        contextHint:
          typeof tr.contextHint === 'string' && tr.contextHint.trim()
            ? tr.contextHint.trim()
            : r.contextHint,
        sampleAnswer:
          typeof tr.sampleAnswer === 'string' && tr.sampleAnswer.trim()
            ? tr.sampleAnswer.trim()
            : r.sampleAnswer,
      };
    });

    const updatedJourney: InterviewJourney = {
      ...journey,
      language: targetLanguage,
      rounds: updatedRounds,
      updatedAt: new Date().toISOString(),
    };
    await saveInterviewJourney(updatedJourney);
    return updatedJourney;
  } catch (err) {
    console.warn('translateJourneyRoundsIfNeeded fallback:', err);
    return journey;
  }
}

/**
 * Transcribes user speech recording using Gemini multimodal audio/video understanding
 */
export async function transcribeUserAudioWithGemini(
  audioBase64?: string,
  language: string = 'en-US',
  mimeType: 'audio/mp4' | 'video/mp4' = 'audio/mp4',
): Promise<string> {
  if (!audioBase64 || audioBase64.trim().length === 0) {
    return '';
  }

  const langName = getLanguagePromptName(language);
  const prompt = `You are an elite, highly accurate Speech-to-Text audio transcriber.
Listen to this audio track carefully and transcribe the candidate's exact spoken speech word-for-word.
Expected language hint: ${langName} (${language || 'en-US'}) — support native scripts, regional accents, and code-switched technical English words naturally.
Rules:
1. Transcribe all audible words, including conversational sentences, technical terms, and self-introductions.
2. Even if there are pauses, ambient room noise, quiet volume, or regional accents, transcribe the human voice accurately.
3. Output ONLY the transcribed words.
4. Do NOT wrap in quotes, do NOT add explanations, timestamps, markdown, or commentary.
5. If and only if the recording contains absolute silence with zero human speech, respond with: [NO_SPEECH]`;

  try {
    const data = await callGeminiApi(
      {
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {text: prompt},
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
        },
      },
      {timeoutMs: 45000},
    );

    const parts = data?.candidates?.[0]?.content?.parts || [];
    let rawText = '';
    for (const part of parts) {
      if (part?.text) {
        rawText += part.text + ' ';
      }
    }

    return cleanSpokenTranscript(rawText);
  } catch (err) {
    console.warn('transcribeUserAudioWithGemini error:', err);
    throw err;
  }
}

/**
 * Grade user's answer for a specific round using Gemini AI multimodal analysis
 */
export async function gradeInterviewAttempt(
  jobRole: string,
  roundNumber: number,
  question: string,
  userResponseText: string,
  durationSeconds: number = 60,
  audioBase64?: string,
  language: string = 'en-US',
): Promise<{
  score: number; // 1 to 5
  passed: boolean; // score >= 3.0
  ratings: {
    structure: number;
    relevance: number;
    delivery: number;
    pacingWpm?: number;
    fillerWords?: {word: string; count: number}[];
  };
  feedback: string;
  strengths: string[];
  improvements: string[];
  sampleAnswer: string;
  audioMetrics?: {
    vocalConfidence: string;
    speechPace: string;
    audioClarity: string;
  };
}> {
  const telemetry = analyzeSpeechTelemetry(userResponseText, durationSeconds);
  const langName = getLanguagePromptName(language);
  const prompt = `
You are an expert Executive Interview Coach and Hiring Manager.
Evaluate the candidate's real interview attempt for the role of "${jobRole}".
Round: Round ${roundNumber} (Scale 1 to 10 progressive roadmap)
Response & Feedback Language: ${langName} (${language})
Interview Question: "${question}"
Candidate's Spoken Answer: "${userResponseText}"
Duration: ${durationSeconds} seconds
Write "feedback", "strengths", "improvements", "sampleAnswer", and "audioMetrics" descriptions naturally in ${langName}.

AUDIO & MULTIMODAL EVALUATION:
Listen directly to the candidate's provided audio recording (if attached). Analyze:
1. Vocal delivery: Confidence, enthusiasm, hesitation/filler words ("um", "uh"), pauses.
2. Pace and clarity: Whether they spoke too fast, too slow, or at an executive pace.
3. Content & Structure: Did they structure with STAR or Situation/Action/Result? Did they address the "${jobRole}" role directly?

SCORING RULES:
1. Score from 1.0 to 5.0 (e.g. 3.2, 3.8, 4.2). PASS THRESHOLD >= 3.0.
2. ratings breakdown (each 1.0 to 5.0):
   - structure: Opening, logical flow, crisp conclusion.
   - relevance: Role-specific technical depth and alignment for ${jobRole}.
   - delivery: Vocal presence, speech pacing, clarity, lack of filler words.
3. feedback: Direct, highly personalized coaching feedback referencing their exact words and vocal tone.
4. strengths: 2-3 specific positives about their answer.
5. improvements: 2-3 high-leverage coaching recommendations.
6. sampleAnswer: A gold-standard model answer for this exact question.
7. audioMetrics: { "vocalConfidence": "High / Moderate / Developing", "speechPace": "e.g. 130 WPM (Optimal)", "audioClarity": "Crisp & Clear / Soft / Background Noise" }

STRICT JSON OUTPUT FORMAT ONLY:
{
  "score": number,
  "ratings": {
    "structure": number,
    "relevance": number,
    "delivery": number
  },
  "feedback": "string",
  "strengths": ["string", "string"],
  "improvements": ["string", "string"],
  "sampleAnswer": "string",
  "audioMetrics": {
    "vocalConfidence": "string",
    "speechPace": "string",
    "audioClarity": "string"
  }
}
`;

  try {
    const parts: Array<any> = [];
    if (audioBase64 && audioBase64.length > 50) {
      parts.push({
        inlineData: {
          mimeType: 'audio/mp4',
          data: audioBase64,
        },
      });
    }
    parts.push({text: prompt});

    const data = await callGeminiApi({
      contents: [{role: 'user', parts}],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
      },
    });

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (rawText) {
      const parsed = cleanJson(rawText);
      const score = Math.min(5, Math.max(1, Number(parsed.score) || 3.0));
      return {
        score,
        passed: score >= 3.0,
        ratings: {
          structure: Math.min(5, Math.max(1, Number(parsed.ratings?.structure) || score)),
          relevance: Math.min(5, Math.max(1, Number(parsed.ratings?.relevance) || score)),
          delivery: Math.min(5, Math.max(1, Number(parsed.ratings?.delivery) || score)),
          pacingWpm: telemetry.pacingWpm,
          fillerWords: telemetry.fillerWords,
        },
        feedback: parsed.feedback || 'Good attempt. Focus on structuring your points clearly.',
        strengths: Array.isArray(parsed.strengths) && parsed.strengths.length > 0 ? parsed.strengths : ['Clear articulation of thoughts'],
        improvements: Array.isArray(parsed.improvements) && parsed.improvements.length > 0 ? parsed.improvements : ['Add more quantifiable achievements'],
        sampleAnswer: parsed.sampleAnswer || 'In this scenario, emphasize practical examples and business outcomes.',
        audioMetrics: parsed.audioMetrics || {
          vocalConfidence: 'Moderate',
          speechPace: `${telemetry.pacingWpm || 125} WPM`,
          audioClarity: 'Clear',
        },
      };
    }
  } catch (err) {
    console.warn('gradeInterviewAttempt AI call failed, using heuristic evaluation:', err);
  }

  // Offline heuristic scoring
  const wordCount = userResponseText.trim().split(/\s+/).filter(Boolean).length;
  let fallbackScore = 3.2;
  if (wordCount < 15) fallbackScore = 2.0;
  else if (wordCount < 40) fallbackScore = 2.8;
  else if (wordCount > 70) fallbackScore = 4.2;
  else fallbackScore = 3.5;

  return {
    score: fallbackScore,
    passed: fallbackScore >= 3.0,
    ratings: {
      structure: Math.round(fallbackScore),
      relevance: Math.round(fallbackScore),
      delivery: Math.round(fallbackScore),
      pacingWpm: telemetry.pacingWpm,
      fillerWords: telemetry.fillerWords,
    },
    feedback:
      fallbackScore >= 3.0
        ? 'Well articulated with solid relevance to the role. Keep refining your opening hook.'
        : 'Your answer needs more depth and structured examples. Practice speaking for 60 to 90 seconds.',
    strengths: ['Relevant domain perspective', 'Confidence in delivery'],
    improvements: ['Structure answers with Situation, Task, Action, Result', 'Include more specific examples'],
    sampleAnswer: `When addressing this question for ${jobRole}, open with a direct answer, back it up with a real project example, and close with the positive impact achieved.`,
    audioMetrics: {
      vocalConfidence: fallbackScore >= 3.0 ? 'High' : 'Needs Work',
      speechPace: `${telemetry.pacingWpm || 120} WPM`,
      audioClarity: 'Recorded',
    },
  };
}

/**
 * Check if Warm-up (R1) is skippable for returning user
 */
export async function checkR1Skippable(userId: string): Promise<boolean> {
  try {
    const journeys = await getUserJourneys(userId);
    // If user has at least one other journey where R1 was completed, they can skip
    const hasCompletedAnyR1 = journeys.some(j =>
      j.rounds.some(r => r.roundNumber === 1 && (r.status === 'completed' || r.status === 'skipped'))
    );
    return hasCompletedAnyR1;
  } catch {
    return false;
  }
}

/**
 * Save or update journey
 */
export async function saveInterviewJourney(
  journey: InterviewJourney,
): Promise<InterviewJourney> {
  const updatedJourney = {
    ...journey,
    updatedAt: new Date().toISOString(),
  };

  // 1. Try Supabase
  try {
    await supabase.from('interview_journeys').upsert({
      id: updatedJourney.id,
      user_id: updatedJourney.userId,
      job_role: updatedJourney.jobRole,
      language: updatedJourney.language,
      learner_country: updatedJourney.learnerCountry,
      status: updatedJourney.status,
      current_round_number: updatedJourney.currentRoundNumber,
      rounds: updatedJourney.rounds,
      updated_at: updatedJourney.updatedAt,
    });
  } catch (e) {
    console.warn('Supabase save error for interview journey:', e);
  }

  // 2. Persist to local cache
  try {
    const all = await getUserJourneys(journey.userId);
    const filtered = all.filter(j => j.id !== journey.id);
    const combined = [updatedJourney, ...filtered];
    await AsyncStorage.setItem(
      `${STORAGE_KEYS.JOURNEYS}_${journey.userId}`,
      JSON.stringify(combined),
    );
  } catch (err) {
    console.warn('AsyncStorage cache error for journey:', err);
  }

  return updatedJourney;
}

/**
 * Get all journeys for a user
 */
export async function getUserJourneys(userId: string): Promise<InterviewJourney[]> {
  try {
    const {data, error} = await supabase
      .from('interview_journeys')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', {ascending: false});

    if (!error && data && data.length > 0) {
      const mapped: InterviewJourney[] = data.map(row => ({
        id: row.id,
        userId: row.user_id,
        jobRole: row.job_role,
        language: row.language,
        learnerCountry: row.learner_country,
        status: row.status,
        currentRoundNumber: row.current_round_number,
        rounds: Array.isArray(row.rounds) ? row.rounds : [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
      // Sync local cache
      await AsyncStorage.setItem(
        `${STORAGE_KEYS.JOURNEYS}_${userId}`,
        JSON.stringify(mapped),
      );
      return mapped;
    }
  } catch (e) {
    console.warn('Failed to load journeys from Supabase, loading from cache:', e);
  }

  // Read local cache
  try {
    const local = await AsyncStorage.getItem(`${STORAGE_KEYS.JOURNEYS}_${userId}`);
    if (local) {
      return JSON.parse(local) as InterviewJourney[];
    }
  } catch {}

  return [];
}

/**
 * Get journey by ID
 */
export async function getJourneyById(
  userId: string,
  journeyId: string,
): Promise<InterviewJourney | null> {
  const all = await getUserJourneys(userId);
  return all.find(j => j.id === journeyId) || null;
}

/**
 * Find existing journey for normalized job role
 */
export async function findExistingJourneyForRole(
  userId: string,
  jobRole: string,
): Promise<InterviewJourney | null> {
  const all = await getUserJourneys(userId);
  const normalizedTarget = jobRole.trim().toLowerCase();
  return (
    all.find(
      j => j.jobRole.trim().toLowerCase() === normalizedTarget && j.status === 'inProgress',
    ) || null
  );
}

/**
 * Get latest in-progress journey (for auto-resume)
 */
export async function getLatestInProgressJourney(
  userId: string,
): Promise<InterviewJourney | null> {
  if (isAutoResumeSuppressed()) {
    return null;
  }
  const all = await getUserJourneys(userId);
  return all.find(j => j.status === 'inProgress') || null;
}

/**
 * Delete a journey
 */
export async function deleteInterviewJourney(
  userId: string,
  journeyId: string,
): Promise<boolean> {
  try {
    await supabase.from('interview_journeys').delete().eq('id', journeyId);
  } catch (e) {
    console.warn('Supabase delete error:', e);
  }

  try {
    const all = await getUserJourneys(userId);
    const updated = all.filter(j => j.id !== journeyId);
    await AsyncStorage.setItem(
      `${STORAGE_KEYS.JOURNEYS}_${userId}`,
      JSON.stringify(updated),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Save an interview attempt
 */
export async function saveInterviewAttempt(
  userId: string,
  attempt: InterviewAttempt,
): Promise<void> {
  try {
    await supabase.from('interview_journey_attempts').insert({
      id: attempt.id,
      journey_id: attempt.journeyId,
      user_id: userId,
      round_number: attempt.roundNumber,
      question: attempt.question,
      user_response_text: attempt.userResponseText,
      audio_url: attempt.audioUri || null,
      duration_seconds: attempt.durationSeconds,
      score: attempt.score,
      passed: attempt.passed,
      ratings: attempt.ratings,
      feedback: attempt.feedback,
      strengths: attempt.strengths,
      improvements: attempt.improvements,
      sample_answer: attempt.sampleAnswer,
      created_at: attempt.createdAt,
    });
  } catch (e) {
    console.warn('Supabase attempt save error:', e);
  }

  try {
    const key = `${STORAGE_KEYS.ATTEMPTS}_${attempt.journeyId}`;
    const raw = await AsyncStorage.getItem(key);
    const existing: InterviewAttempt[] = raw ? JSON.parse(raw) : [];
    existing.unshift(attempt);
    await AsyncStorage.setItem(key, JSON.stringify(existing));
  } catch (err) {
    console.warn('AsyncStorage attempt cache error:', err);
  }
}

/**
 * Get all attempts for a journey
 */
export async function getAttemptsForJourney(
  journeyId: string,
): Promise<InterviewAttempt[]> {
  try {
    const {data} = await supabase
      .from('interview_journey_attempts')
      .select('*')
      .eq('journey_id', journeyId)
      .order('created_at', {ascending: false});

    if (data && data.length > 0) {
      return data.map(r => ({
        id: r.id,
        journeyId: r.journey_id,
        roundNumber: r.round_number,
        question: r.question,
        userResponseText: r.user_response_text,
        audioUri: r.audio_url || undefined,
        durationSeconds: r.duration_seconds,
        score: Number(r.score),
        passed: !!r.passed,
        ratings: r.ratings || {structure: 3, relevance: 3, delivery: 3},
        feedback: r.feedback,
        strengths: r.strengths || [],
        improvements: r.improvements || [],
        sampleAnswer: r.sample_answer,
        createdAt: r.created_at,
      }));
    }
  } catch {}

  try {
    const key = `${STORAGE_KEYS.ATTEMPTS}_${journeyId}`;
    const raw = await AsyncStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}

  return [];
}
