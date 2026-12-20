import {CVAnalysisResult, ScoreTier} from '../types/resume';
import {supabase} from '../lib/supabase';
import {GEMINI_API_KEY} from '../config/env';
import {callGeminiApi} from './geminiClient';
import {getLanguagePromptName} from '../i18n/languages';
import {getActiveLanguageCode} from '../i18n';

const GEMINI_MODEL = 'gemini-3.6-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

interface AnalyzeParams {
  cvText?: string;
  pdfBase64?: string;
  targetRole: string;
  jobDescription?: string;
}

const SYSTEM_PROMPT = `
You are an elite Tech Career Coach and ATS Resume Specialist.
Your job is to thoroughly analyze a candidate's real CV against their target Job Role (and optional Job Description), score it rigorously, and provide actionable, high-impact recommendations to improve and maintain their CV.

CRITICAL CANDIDATE IDENTITY & EXTRACTION RULES:
1. You MUST read the candidate's ACTUAL name directly from the provided CV document or text.
2. In the "summary" field, address the candidate by their REAL name from their CV (e.g. if the CV header is "Atharva Sadavarte", write "Atharva Sadavarte demonstrates..." or "Atharva presents...").
3. NEVER invent, hallucinate, or use sample/placeholder names (such as "Alex Chen", "John Doe", or generic mock names). If no name is discernible, refer to "The candidate".
4. Strictly evaluate the actual companies, projects, educational credentials, and skill sets present in the provided document or text. Do NOT assume or invent experience.

You MUST respond strictly with a valid JSON object following this exact schema:
{
  "overall_score": number, // integer 0 to 100
  "score_tier": string, // One of: "Strong Match", "Competitive", "Developing", "Needs Work"
  "summary": string, // 2-3 sentences concise executive evaluation of candidate fit, using their real name
  "breakdown": {
    "relevance": number, // integer 0 to 100 (experience & role alignment)
    "skills": number, // integer 0 to 100 (tech stack & required tool match)
    "impact": number, // integer 0 to 100 (quantifiable achievements, metrics, action verbs)
    "ats": number // integer 0 to 100 (readability, structure, ATS keyword density)
  },
  "strengths": [
    string // 3 to 5 clear highlights of what makes this specific candidate stand out
  ],
  "improvements": [
    {
      "id": string, // "imp-1", "imp-2", etc.
      "priority": string, // "high", "medium", or "low"
      "section": string, // One of: "Summary", "Work Experience", "Skills", "Projects", "Education", "Formatting", "General"
      "title": string, // Short punchy advice (e.g., "Quantify impact in Project Lead role")
      "description": string, // Detailed explanation of what is lacking and how to fix it
      "example": string // Concrete "Before vs After" or rewrite example showing exactly what to write
    }
  ],
  "skills_matched": [
    string // Skills present in CV that directly match the target role/description
  ],
  "skills_missing": [
    string // Crucial skills/technologies expected for this role that are missing from CV
  ]
}

Scoring criteria:
- Strong Match: 85-100 (Well-tailored, metrics-heavy, deep stack alignment)
- Competitive: 70-84 (Solid background, minor gaps in metrics or key niche skills)
- Developing: 50-69 (Foundational skills present, lacks required seniority, depth, or formatting)
- Needs Work: 0-49 (Major mismatch with target role or poorly structured)

Be realistic, constructive, and highly specific in your rewrite recommendations so the user can immediately edit their CV.
`;

/**
 * Direct Gemini API call used as an offline/local development fallback
 */
async function analyzeWithDirectGemini({
  cvText,
  pdfBase64,
  targetRole,
  jobDescription,
}: AnalyzeParams): Promise<CVAnalysisResult> {
  const parts: Array<any> = [];

  if (pdfBase64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: pdfBase64,
      },
    });
  }

  let userContent = `STRICT INSTRUCTION: Analyze ONLY the real candidate CV provided below or in the attached PDF document. Extract and address the candidate by their actual name in the executive summary. Do NOT hallucinate sample names like Alex Chen.\n\nTARGET JOB ROLE: ${targetRole}\n`;
  if (jobDescription && jobDescription.trim().length > 0) {
    userContent += `\nTARGET JOB DESCRIPTION:\n${jobDescription.trim()}\n`;
  }

  if (cvText && cvText.trim().length > 0) {
    userContent += `\nCANDIDATE CV CONTENT:\n${cvText.trim()}\n`;
  }

  userContent += `\nPlease analyze this actual candidate CV for the role of "${targetRole}" according to the instructions and return the structured JSON.`;

  parts.push({text: userContent});

  const requestBody = {
    systemInstruction: {
      parts: [{text: SYSTEM_PROMPT}],
    },
    contents: [
      {
        role: 'user',
        parts: parts,
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  };

  const response = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Gemini API Error:', errorText);
    throw new Error(`Gemini API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error('No analysis generated from AI model');
  }

  const parsed = JSON.parse(text);

  let tier: ScoreTier = 'Competitive';
  if (parsed.overall_score >= 85) tier = 'Strong Match';
  else if (parsed.overall_score >= 70) tier = 'Competitive';
  else if (parsed.overall_score >= 50) tier = 'Developing';
  else tier = 'Needs Work';

  return {
    target_role: targetRole,
    job_description: jobDescription,
    overall_score: Math.min(100, Math.max(0, Math.round(parsed.overall_score || 0))),
    score_tier: (parsed.score_tier as ScoreTier) || tier,
    summary: parsed.summary || 'Resume analyzed against target role.',
    breakdown: {
      relevance: Math.min(100, Math.max(0, Math.round(parsed.breakdown?.relevance || 70))),
      skills: Math.min(100, Math.max(0, Math.round(parsed.breakdown?.skills || 70))),
      impact: Math.min(100, Math.max(0, Math.round(parsed.breakdown?.impact || 65))),
      ats: Math.min(100, Math.max(0, Math.round(parsed.breakdown?.ats || 75))),
    },
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    improvements: Array.isArray(parsed.improvements)
      ? parsed.improvements.map((imp: any, idx: number) => ({
          id: imp.id || `imp-${idx + 1}`,
          priority: imp.priority || 'medium',
          section: imp.section || 'General',
          title: imp.title || 'Improve CV bullet points',
          description: imp.description || '',
          example: imp.example,
          completed: false,
        }))
      : [],
    skills_matched: Array.isArray(parsed.skills_matched) ? parsed.skills_matched : [],
    skills_missing: Array.isArray(parsed.skills_missing) ? parsed.skills_missing : [],
  };
}

/**
 * Main function to analyze candidate CV against target role.
 * Routes through the secure Supabase Edge Function 'analyze-cv' (API key in Supabase Secrets).
 */
export async function analyzeCVWithAI({
  cvText,
  pdfBase64,
  targetRole,
  jobDescription,
}: AnalyzeParams): Promise<CVAnalysisResult> {
  try {
    // Primary: Call the secure Supabase Edge Function 'analyze-cv'
    const {data, error} = await supabase.functions.invoke('analyze-cv', {
      body: {
        cvText,
        pdfBase64,
        targetRole,
        jobDescription,
      },
    });

    if (error) {
      console.warn('Supabase Edge Function error:', error);

      // Check if this is a 403 Quota Exceeded error
      let isQuotaExceeded = false;
      try {
        if (error.context && typeof error.context.json === 'function') {
          const errBody = await error.context.json();
          if (errBody?.error === 'QUOTA_EXCEEDED') {
            isQuotaExceeded = true;
          }
        }
      } catch {
        // context already consumed or not json
      }

      if (
        isQuotaExceeded ||
        error.message?.includes('QUOTA_EXCEEDED') ||
        error.message?.includes('free CV scans')
      ) {
        const quotaErr: any = new Error(
          "You've used all your free CV scans. Upgrade to Pro for unlimited scans!",
        );
        quotaErr.code = 'QUOTA_EXCEEDED';
        throw quotaErr;
      }

      throw new Error(error.message || 'Failed to analyze CV with AI');
    }

    if (!data || typeof data.overall_score !== 'number') {
      throw new Error('Invalid analysis response received from server.');
    }

    return data as CVAnalysisResult;
  } catch (error: any) {
    if (error.code === 'QUOTA_EXCEEDED') {
      throw error; // Never bypass legitimate quota limits
    }
    console.error('Error analyzing CV:', error);
    throw error;
  }
}

export interface TailoredBulletItem {
  focusSkill: string;
  beforeExample: string;
  afterMetricBullet: string;
}

/**
 * Generates quantified Before -> After resume bullet points tailored for missing skills & JD.
 */
export async function generateTailoredBullets(params: {
  targetRole: string;
  missingSkills: string[];
  matchedSkills?: string[];
  jobDescription?: string;
  language?: string;
}): Promise<TailoredBulletItem[]> {
  const {
    targetRole,
    missingSkills,
    matchedSkills = [],
    jobDescription,
    language,
  } = params;
  const langName = getLanguagePromptName(language || getActiveLanguageCode());
  const focusList =
    missingSkills.length > 0
      ? missingSkills.slice(0, 5)
      : matchedSkills.slice(0, 3);

  const prompt = `
You are an executive ATS Resume Writer.
Create 3 copy-ready "Before -> After" resume experience/project bullet rewrites for a "${targetRole}" candidate.
Incorporate these missing/priority skills authentically: ${focusList.join(', ') || targetRole}.
${jobDescription ? `Target Job Description Excerpt:\n"${jobDescription.slice(0, 600)}"` : ''}
Write "beforeExample" and "afterMetricBullet" naturally in ${langName} (keep standard tech keywords clear).

RULES:
- Each "afterMetricBullet" MUST follow Action Verb + Technology/Skill + Measurable Impact (e.g. %, latency ms, user count, time saved) with realistic placeholder numbers inside brackets only where needed.
- Keep bullets concise (1-2 lines max) and ATS-ready.

STRICT JSON OUTPUT:
{
  "bullets": [
    {
      "focusSkill": "Skill Name",
      "beforeExample": "Weak generic bullet",
      "afterMetricBullet": "Strong quantified ATS-ready bullet"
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
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (raw) {
      const cleaned = raw
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.bullets) && parsed.bullets.length > 0) {
        return parsed.bullets.slice(0, 3);
      }
    }
  } catch (err) {
    console.warn('generateTailoredBullets AI fallback:', err);
  }

  const skill1 = focusList[0] || targetRole;
  const skill2 = focusList[1] || 'system performance';
  const skill3 = focusList[2] || 'cross-functional delivery';

  return [
    {
      focusSkill: skill1,
      beforeExample: `Worked on ${skill1} tasks for company projects.`,
      afterMetricBullet: `Implemented ${skill1} workflows for core ${targetRole} features, cutting manual turnaround time by 35% across sprint releases.`,
    },
    {
      focusSkill: skill2,
      beforeExample: `Helped improve ${skill2} in the application.`,
      afterMetricBullet: `Refactored ${skill2} bottlenecks and added automated validation, improving response speed by 28% for 5,000+ monthly sessions.`,
    },
    {
      focusSkill: skill3,
      beforeExample: `Collaborated with team on ${skill3}.`,
      afterMetricBullet: `Partnered across product and QA using ${skill3} standards to ship 4 major milestones on schedule with <1% post-release defects.`,
    },
  ];
}

