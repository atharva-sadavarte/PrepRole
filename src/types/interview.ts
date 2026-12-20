export type ExperienceLevel = 'fresher' | 'experienced';

export type InterviewMode = 'video' | 'audio';

export type DrillTopic =
  | 'intro'
  | 'project'
  | 'hr_why_hire'
  | 'salary_negotiation';

export interface DrillTopicOption {
  key: DrillTopic;
  title: string;
  badge: string;
  audience: string;
  promptHint: string;
}

export const DRILL_TOPIC_OPTIONS: DrillTopicOption[] = [
  {
    key: 'intro',
    title: 'Tell Me About Yourself',
    badge: 'Core Intro',
    audience: 'All',
    promptHint: 'Deliver a crisp 60–90s Present-Past-Future career story.',
  },
  {
    key: 'project',
    title: 'Project Deep-Dive',
    badge: 'Students & Devs',
    audience: 'Students',
    promptHint: 'Walk through the problem, architecture, challenges & outcome.',
  },
  {
    key: 'hr_why_hire',
    title: 'Why Should We Hire You?',
    badge: 'Campus & HR',
    audience: 'Freshers',
    promptHint: 'Connect your core strengths directly to role expectations.',
  },
  {
    key: 'salary_negotiation',
    title: 'Salary & Offer Negotiation',
    badge: 'Experienced',
    audience: 'Experienced',
    promptHint: 'State market-backed value and handle compensation questions calmly.',
  },
];

export type InterviewScoreTier =
  | 'Executive Ready'
  | 'Strong Communicator'
  | 'Developing'
  | 'Needs Practice';

export interface InterviewScoreBreakdown {
  structure: number; // 0 - 100 (Opening, hook, body, closing)
  relevance: number; // 0 - 100 (Relevance to Fresher vs Experienced expectations)
  delivery: number;  // 0 - 100 (Confidence, flow, pacing, filler words)
  timing: number;    // 0 - 100 (Staying within 60s - 90s sweet spot)
}

export interface InterviewImprovement {
  id: string;
  category: 'Structure' | 'Content' | 'Delivery' | 'Pacing' | 'Confidence';
  priority: 'high' | 'medium' | 'low';
  title: string;
  critique: string;
  recommendation: string;
  exampleScript?: string;
}

export interface FillerWordCount {
  word: string;
  count: number;
}

export interface InterviewAnalysisResult {
  id?: string;
  user_id?: string;
  experience_level: ExperienceLevel;
  recording_mode: InterviewMode;
  target_role: string;
  duration_seconds: number;
  overall_score: number;
  score_tier: InterviewScoreTier;
  breakdown: InterviewScoreBreakdown;
  summary: string;
  strengths: string[];
  improvements: InterviewImprovement[];
  ideal_script_rewrite: string;
  key_takeaways: string[];
  filler_words?: FillerWordCount[];
  pacing_wpm_estimate?: number;
  created_at?: string;
}

export interface InterviewSessionRecord extends InterviewAnalysisResult {
  id: string;
  user_id: string;
  created_at: string;
}
