import {analyzeSpeechTelemetry} from '../src/utils/speechUtils';
import {
  calculateConsecutiveStreak,
  computeReadinessMetrics,
  getStudentStarterCVTemplate,
  suggestRolesFromInterests,
} from '../src/services/readinessService';
import {generateTailoredBullets} from '../src/services/aiService';
import {
  generate10RoundQuestions,
  translateJourneyRoundsIfNeeded,
} from '../src/services/interviewCoachService';
import {callGeminiApi} from '../src/services/geminiClient';
import {ResumeAnalysisRecord} from '../src/types/resume';
import {InterviewJourney} from '../src/types/interviewCoach';
import {PersonalPitch} from '../src/types/pitchTrainer';
import {InterviewSessionRecord} from '../src/types/interview';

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

describe('Speech Telemetry Analyzer', () => {
  test('returns zero WPM and empty filler words when transcript is blank', () => {
    expect(analyzeSpeechTelemetry('', 45)).toEqual({
      pacingWpm: 0,
      fillerWords: [],
    });
    expect(analyzeSpeechTelemetry(null, 60)).toEqual({
      pacingWpm: 0,
      fillerWords: [],
    });
  });

  test('computes deterministic WPM and counts repeated filler words', () => {
    const words = Array.from({length: 54}, () => 'project').join(' ');
    const transcript = `${words} um basically like like you know basically`;
    // 61 total words in 30 seconds => 122 WPM
    const telemetry = analyzeSpeechTelemetry(transcript, 30);

    expect(telemetry.pacingWpm).toBe(122);
    expect(telemetry.fillerWords[0]).toEqual({word: 'like', count: 2});
    expect(telemetry.fillerWords).toEqual(
      expect.arrayContaining([
        {word: 'basically', count: 2},
        {word: 'um', count: 1},
        {word: 'you know', count: 1},
      ]),
    );
  });
});

describe('Readiness, Streak & Student Starter Utilities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('calculateConsecutiveStreak counts streaks ending today or yesterday and stops at gaps', () => {
    const ref = new Date(2026, 11, 20); // Dec 20, 2026 local
    expect(
      calculateConsecutiveStreak(
        ['2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20'],
        ref,
      ),
    ).toBe(3);

    expect(
      calculateConsecutiveStreak(['2026-12-18', '2026-12-19'], ref),
    ).toBe(2);

    expect(calculateConsecutiveStreak(['2026-12-17'], ref)).toBe(0);
  });

  test('computeReadinessMetrics combines CV, Interview Coach, Pitch & Drill pillars', () => {
    const scans = [{overall_score: 80}] as ResumeAnalysisRecord[];
    const journeys = [
      {
        rounds: [
          {status: 'completed'},
          {status: 'completed'},
          {status: 'skipped'},
          {status: 'pending'},
        ],
      },
    ] as unknown as InterviewJourney[];
    const pitches = [
      {
        analysis: {overallRating: 4.0},
      },
    ] as PersonalPitch[];
    const sessions = [{overall_score: 80}] as InterviewSessionRecord[];

    const summary = computeReadinessMetrics(scans, journeys, pitches, sessions, 4);
    // 80*0.4 (32) + 30*0.25 (7.5) + 80*0.2 (16) + 80*0.15 (12) = 67.5 => 68
    expect(summary.readinessScore).toBe(68);
    expect(summary.readinessLabel).toBe('Building Momentum');
    expect(summary.bestCvScore).toBe(80);
    expect(summary.completedPillars).toBe(4);
    expect(summary.totalPillars).toBe(4);
    expect(summary.streakDays).toBe(4);
  });

  test('getStudentStarterCVTemplate produces ATS sections tailored to targetRole', () => {
    const template = getStudentStarterCVTemplate('Frontend Developer');
    expect(template).toContain('EDUCATION');
    expect(template).toContain('TECHNICAL SKILLS');
    expect(template).toContain('ACADEMIC & PERSONAL PROJECTS');
    expect(template).toContain('Frontend Developer');
  });

  test('suggestRolesFromInterests returns AI roles and falls back cleanly on network error', async () => {
    (callGeminiApi as jest.Mock).mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  roles: [
                    {
                      role: 'Junior Backend Developer',
                      fitReason: 'Matches Node and SQL coursework.',
                      starterFocus: 'REST APIs & PostgreSQL',
                    },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });

    const aiRoles = await suggestRolesFromInterests(
      'B.Tech CSE',
      'Node.js and databases',
      'fresher',
    );
    expect(aiRoles[0].role).toBe('Junior Backend Developer');

    (callGeminiApi as jest.Mock).mockRejectedValueOnce(new Error('Offline'));
    const fallbackDataRoles = await suggestRolesFromInterests(
      'B.Sc Math',
      'SQL analytics and dashboards',
      'fresher',
    );
    expect(fallbackDataRoles).toHaveLength(3);
    expect(fallbackDataRoles[0].role).toBe('Data Analyst');
  });
});

describe('Resume Bullet Rewriter & Context-Aware Interview Prompts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('generateTailoredBullets returns parsed AI bullets and falls back to quantified templates', async () => {
    (callGeminiApi as jest.Mock).mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  bullets: [
                    {
                      focusSkill: 'GraphQL',
                      beforeExample: 'Used GraphQL in app',
                      afterMetricBullet:
                        'Migrated 12 REST endpoints to GraphQL, cutting mobile payload size by 38%.',
                    },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });

    const aiResult = await generateTailoredBullets({
      targetRole: 'Mobile Engineer',
      missingSkills: ['GraphQL'],
    });
    expect(aiResult).toHaveLength(1);
    expect(aiResult[0].focusSkill).toBe('GraphQL');

    (callGeminiApi as jest.Mock).mockRejectedValueOnce(new Error('Timeout'));
    const fallbackResult = await generateTailoredBullets({
      targetRole: 'Backend Developer',
      missingSkills: ['Redis', 'Docker'],
    });
    expect(fallbackResult).toHaveLength(3);
    expect(fallbackResult[0].focusSkill).toBe('Redis');
    expect(fallbackResult[0].afterMetricBullet).toContain('Backend Developer');
  });

  test('generate10RoundQuestions embeds fresher track, CV context & project focus in prompt', async () => {
    (callGeminiApi as jest.Mock).mockRejectedValueOnce(new Error('Offline'));

    const rounds = await generate10RoundQuestions(
      'React Native Developer',
      'en-IN',
      'India',
      {
        experienceTrack: 'fresher',
        resumeSummary: 'Final year CS student with offline sync project.',
        matchedSkills: ['TypeScript', 'React Native'],
        missingSkills: ['Automated Testing'],
        projectFocus: 'Offline Campus Notes Sync',
      },
    );

    expect(rounds).toHaveLength(10);
    const sentPrompt = (callGeminiApi as jest.Mock).mock.calls[0][0].contents[0].parts[0].text;
    expect(sentPrompt).toContain('Student / Campus Fresher');
    expect(sentPrompt).toContain('Candidate CV Summary: Final year CS student with offline sync project.');
    expect(sentPrompt).toContain('Candidate Verified Skills: TypeScript, React Native');
    expect(sentPrompt).toContain('Skill Gaps to Probe Constructively: Automated Testing');
    expect(sentPrompt).toContain('Offline Campus Notes Sync');
  });

  test('translateJourneyRoundsIfNeeded fixes stale English Round 1 inside localized journeys', async () => {
    jest.clearAllMocks();
    (callGeminiApi as jest.Mock).mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  translations: [
                    {
                      roundNumber: 1,
                      question: 'डेटा इंजीनियर के रूप में अपने बारे में बताएं।',
                      contextHint: 'संक्षेप में बताएं।',
                      sampleAnswer: 'मेरा नाम...',
                    },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });

    const staleJourney: InterviewJourney = {
      id: 'j-hi-1',
      userId: 'u-1',
      jobRole: 'Data Engineer',
      language: 'hi-IN',
      learnerCountry: 'India',
      status: 'inProgress',
      currentRoundNumber: 1,
      rounds: [
        {
          roundNumber: 1,
          level: 'warmup',
          levelLabel: 'Warm-up',
          question:
            'Tell me about yourself, your background, and why you are interested in this position as a Data Engineer.',
          contextHint: 'रिक्रूटर्स यह देखना चाहते हैं...',
          sampleAnswer: 'Sample answer',
          status: 'inProgress',
          attemptsCount: 0,
        },
        {
          roundNumber: 2,
          level: 'easy',
          levelLabel: 'Easy',
          question: 'डेटा पाइपलाइन में आप कौन-से टूल उपयोग करते हैं?',
          contextHint: 'संकेत',
          sampleAnswer: 'उत्तर',
          status: 'locked',
          attemptsCount: 0,
        },
      ],
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    };

    const localized = await translateJourneyRoundsIfNeeded(staleJourney, 'hi-IN');
    expect(localized.rounds[0].question).toBe(
      'डेटा इंजीनियर के रूप में अपने बारे में बताएं।',
    );
    expect(localized.rounds[1].question).toBe(
      'डेटा पाइपलाइन में आप कौन-से टूल उपयोग करते हैं?',
    );
    // Once both rounds are in Hindi script, re-running skips API calls completely
    const secondPass = await translateJourneyRoundsIfNeeded(localized, 'hi-IN');
    expect(callGeminiApi).toHaveBeenCalledTimes(1);
    expect(secondPass.rounds[0].question).toBe(
      'डेटा इंजीनियर के रूप में अपने बारे में बताएं।',
    );
  });
});
