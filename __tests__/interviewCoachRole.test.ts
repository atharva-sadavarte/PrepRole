import {validateJobRoleSocratic} from '../src/services/interviewCoachService';
import {callGeminiApi} from '../src/services/geminiClient';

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

describe('validateJobRoleSocratic role finder rules', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('prompts AI to accept basic standard roles immediately without asking seniority or stack', async () => {
    (callGeminiApi as jest.Mock).mockResolvedValue({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  end: true,
                  final_title: 'Software Developer',
                  user_title: 'software developer',
                  message: 'Great! Preparing 10 rounds for Software Developer.',
                  jobDescription: 'Core engineering interview prep.',
                }),
              },
            ],
          },
        },
      ],
    });

    const result = await validateJobRoleSocratic(
      [
        {
          id: 'w1',
          role: 'assistant',
          content: 'What role?',
          timestamp: '2026-01-01T00:00:00Z',
        },
        {
          id: 'u1',
          role: 'user',
          content: 'software developer',
          timestamp: '2026-01-01T00:00:01Z',
        },
      ],
      'software developer',
    );

    expect(result.end).toBe(true);
    expect(result.final_title).toBe('Software Developer');

    const callArg = (callGeminiApi as jest.Mock).mock.calls[0][0];
    const sysText = callArg.systemInstruction.parts[0].text;
    expect(sysText).toContain('ACCEPT BASIC & STANDARD ROLES IMMEDIATELY');
    expect(callArg.contents[0].parts[0].text).not.toContain(
      'Candidate: software developer\n\nCandidate',
    );
  });

  test('caps clarifying follow-ups at turn >= 2 even if AI returns end: false', async () => {
    (callGeminiApi as jest.Mock).mockResolvedValue({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  end: false,
                  final_title: null,
                  user_title: 'backend',
                  message: 'Which framework?',
                  jobDescription: null,
                }),
              },
            ],
          },
        },
      ],
    });

    const result = await validateJobRoleSocratic(
      [
        {
          id: 'u1',
          role: 'user',
          content: 'developer',
          timestamp: '2026-01-01T00:00:01Z',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: 'Which area?',
          timestamp: '2026-01-01T00:00:02Z',
        },
        {
          id: 'u2',
          role: 'user',
          content: 'backend developer',
          timestamp: '2026-01-01T00:00:03Z',
        },
      ],
      'backend developer',
    );

    expect(result.end).toBe(true);
    expect(result.final_title).toBe('Backend Developer');
  });

  test('fallback heuristic recognizes basic single-word and multi-word roles', async () => {
    (callGeminiApi as jest.Mock).mockRejectedValue(new Error('offline'));

    const resMulti = await validateJobRoleSocratic([], 'data analyst');
    expect(resMulti.end).toBe(true);
    expect(resMulti.final_title).toBe('Data Analyst');

    const resSingle = await validateJobRoleSocratic([], 'accountant');
    expect(resSingle.end).toBe(true);
    expect(resSingle.final_title).toBe('Accountant');
  });
});
