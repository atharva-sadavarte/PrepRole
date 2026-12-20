import AsyncStorage from '@react-native-async-storage/async-storage';
import {ResumeAnalysisRecord} from '../types/resume';
import {InterviewJourney} from '../types/interviewCoach';
import {PersonalPitch} from '../types/pitchTrainer';
import {InterviewSessionRecord, ExperienceLevel} from '../types/interview';
import {callGeminiApi} from './geminiClient';
import {getLanguagePromptName} from '../i18n/languages';
import {getActiveLanguageCode} from '../i18n';

const STREAK_STORAGE_PREFIX = '@preprole_practice_dates_';

export interface ReadinessSummary {
  readinessScore: number;
  readinessLabel: string;
  bestCvScore: number;
  completedPillars: number;
  totalPillars: number;
  streakDays: number;
}

export interface RoleSuggestionItem {
  role: string;
  fitReason: string;
  starterFocus: string;
}

function getTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Counts consecutive calendar days with recorded practice ending today or yesterday.
 */
export function calculateConsecutiveStreak(
  isoDates: string[],
  referenceDate: Date = new Date(),
): number {
  if (!isoDates.length) return 0;
  const uniqueDates = new Set(isoDates);
  const todayStr = getTodayIsoDate(referenceDate);

  const cursor = new Date(referenceDate);
  if (!uniqueDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDates.has(getTodayIsoDate(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDates.has(getTodayIsoDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Records today's practice date cleanly in local AsyncStorage without backend changes.
 */
export async function recordDailyPracticeActivity(
  userId: string,
): Promise<number> {
  try {
    const key = `${STREAK_STORAGE_PREFIX}${userId}`;
    const raw = await AsyncStorage.getItem(key);
    const dates: string[] = raw ? JSON.parse(raw) : [];
    const today = getTodayIsoDate();
    if (!dates.includes(today)) {
      dates.push(today);
      const trimmed = dates.slice(-60);
      await AsyncStorage.setItem(key, JSON.stringify(trimmed));
    }
    return calculateConsecutiveStreak(dates);
  } catch {
    return 0;
  }
}

/**
 * Reads the user's consecutive practice streak from AsyncStorage.
 */
export async function getPracticeStreakDays(userId: string): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(`${STREAK_STORAGE_PREFIX}${userId}`);
    const dates: string[] = raw ? JSON.parse(raw) : [];
    return calculateConsecutiveStreak(dates);
  } catch {
    return 0;
  }
}

/**
 * Computes an overall readiness score across CV ATS, Mock Interview, Pitch Trainer, and Drills.
 */
export function computeReadinessMetrics(
  scans: ResumeAnalysisRecord[],
  journeys: InterviewJourney[],
  pitches: PersonalPitch[],
  sessions: InterviewSessionRecord[],
  streakDays: number = 0,
): ReadinessSummary {
  const bestCvScore =
    scans.length > 0
      ? Math.max(...scans.map(s => s.overall_score || 0))
      : 0;

  const passedRoundsCount = journeys.reduce(
    (sum, j) =>
      sum +
      j.rounds.filter(r => r.status === 'completed' || r.status === 'skipped')
        .length,
    0,
  );
  const interviewPct = Math.min(100, passedRoundsCount * 10);

  const analyzedPitches = pitches.filter(p => Boolean(p.analysis));
  const bestPitchPct =
    analyzedPitches.length > 0
      ? Math.max(
          ...analyzedPitches.map(p =>
            Math.round(((p.analysis?.overallRating || 0) / 5) * 100),
          ),
        )
      : 0;

  const bestDrillPct =
    sessions.length > 0
      ? Math.max(...sessions.map(s => s.overall_score || 0))
      : 0;

  const readinessScore = Math.round(
    bestCvScore * 0.4 +
      interviewPct * 0.25 +
      bestPitchPct * 0.2 +
      bestDrillPct * 0.15,
  );

  const completedPillars = [
    scans.length > 0,
    passedRoundsCount > 0,
    analyzedPitches.length > 0,
    sessions.length > 0,
  ].filter(Boolean).length;

  let readinessLabel = 'Getting Started';
  if (readinessScore >= 80) readinessLabel = 'Interview Ready';
  else if (readinessScore >= 55) readinessLabel = 'Building Momentum';
  else if (completedPillars > 0) readinessLabel = 'Early Progress';

  return {
    readinessScore,
    readinessLabel,
    bestCvScore,
    completedPillars,
    totalPillars: 4,
    streakDays,
  };
}

/**
 * Generates realistic target job role matches for students or career switchers.
 */
export async function suggestRolesFromInterests(
  background: string,
  interests: string,
  experienceLevel: ExperienceLevel,
  language?: string,
): Promise<RoleSuggestionItem[]> {
  const cleanBg = background.trim() || 'Computer Science / Business Graduate';
  const cleanInt = interests.trim() || 'Problem solving, apps, data';
  const langName = getLanguagePromptName(language || getActiveLanguageCode());

  const prompt = `
Suggest 3 realistic job roles for a ${experienceLevel === 'fresher' ? 'college student / fresher' : 'working professional / switcher'}.
Background / Degree: "${cleanBg}"
Skills / Interests: "${cleanInt}"
Language for fitReason & starterFocus: ${langName}

STRICT JSON OUTPUT:
{
  "roles": [
    {
      "role": "Official concise Job Title (2-4 words)",
      "fitReason": "1 crisp sentence explaining why this matches",
      "starterFocus": "Top 2 skills or topics to prepare first"
    }
  ]
}
`;

  try {
    const data = await callGeminiApi({
      contents: [{role: 'user', parts: [{text: prompt}]}],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    });
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (rawText) {
      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.roles) && parsed.roles.length > 0) {
        return parsed.roles.slice(0, 3);
      }
    }
  } catch (err) {
    console.warn('suggestRolesFromInterests AI fallback:', err);
  }

  const lower = `${cleanBg} ${cleanInt}`.toLowerCase();
  if (lower.includes('data') || lower.includes('sql') || lower.includes('analytics')) {
    return [
      {
        role: 'Data Analyst',
        fitReason: 'Direct match for analytical problem solving and SQL reporting.',
        starterFocus: 'SQL queries, Excel/BI dashboards & business KPIs',
      },
      {
        role: 'Business Analyst',
        fitReason: 'Bridges stakeholder requirements with structured metrics.',
        starterFocus: 'Requirements clarity, funnels & case communication',
      },
      {
        role: 'Product Analyst',
        fitReason: 'Ideal for measuring feature adoption and user journeys.',
        starterFocus: 'A/B basics, retention cohorts & storytelling',
      },
    ];
  }

  if (lower.includes('design') || lower.includes('ui') || lower.includes('figma')) {
    return [
      {
        role: 'UI/UX Designer',
        fitReason: 'Turns user research and visual craft into intuitive apps.',
        starterFocus: 'Wireframing, design systems & usability critiques',
      },
      {
        role: 'Product Designer',
        fitReason: 'Blends user flows with business product goals.',
        starterFocus: 'End-to-end case studies & prototyping',
      },
      {
        role: 'Frontend Developer',
        fitReason: 'Strong option if you also enjoy bringing layouts to code.',
        starterFocus: 'HTML/CSS, React fundamentals & responsiveness',
      },
    ];
  }

  return [
    {
      role: 'Software Developer',
      fitReason: 'Broad high-demand role ideal for building real applications.',
      starterFocus: 'Core coding, clean debugging & one standout project',
    },
    {
      role: 'QA Engineer',
      fitReason: 'Great entry & growth path focused on reliability and edge cases.',
      starterFocus: 'Test scenarios, API checks & automation basics',
    },
    {
      role: 'Full Stack Developer',
      fitReason: 'Versatile role covering UI screens, APIs, and databases.',
      starterFocus: 'Frontend state, REST APIs & data modeling',
    },
  ];
}

/**
 * Generates an ATS-friendly structured starter CV template for students and freshers.
 */
export function getStudentStarterCVTemplate(targetRole?: string): string {
  const role = targetRole?.trim() || 'Software Developer';
  return `Full Name: [Your Name]
Email: your.email@example.com | Phone: +91-98XXXXXX00 | City: [City]
Links: github.com/username | linkedin.com/in/username

EDUCATION
B.Tech / B.Sc in [Major], [College Name] (Expected / Graduated 2025)
CGPA: [8.4 / 10] | Relevant Coursework: Data Structures, DBMS, Operating Systems, Web Engineering

TECHNICAL SKILLS
Languages & Tools: JavaScript, TypeScript, Python / Java, SQL, Git, REST APIs
Core Competencies: Problem Solving, Team Collaboration, Agile Development

ACADEMIC & PERSONAL PROJECTS
1. [Project Name] — Targeted for ${role}
   - Built an end-to-end application solving [specific user problem] using [Tech Stack].
   - Designed clean API/UI workflows reducing manual steps by 40% during campus demo testing.
   - Collaborated with a 3-member team using Git feature branches and code reviews.

2. [Second Project / Capstone]
   - Implemented [key feature] and tested edge cases across 25+ sample user scenarios.

INTERNSHIPS / CERTIFICATIONS
- [Internship or Workshop Name] ([Duration]): Assisted in [feature/task] and documented QA test cases.
- Achievements: Top 10% in College Hackathon / Solved 150+ coding problems.`;
}
