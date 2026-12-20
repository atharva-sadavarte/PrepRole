import {TranslationKey} from './index';
import {
  DRILL_TOPIC_OPTIONS,
  DrillTopicOption,
  InterviewImprovement,
} from '../types/interview';
import {PITCH_SECTIONS, PitchSectionInfo, getScoreBand} from '../types/pitchTrainer';

export type TranslatorFn = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

export function localizeRoundLevel(
  level: string | undefined,
  roundNumber: number | undefined,
  t: TranslatorFn,
): string {
  if (roundNumber === 10) return t('coach.levelReal');
  if (level === 'warmup' || roundNumber === 1) return t('coach.levelWarmup');
  if (level === 'easy') return t('coach.levelEasy');
  if (level === 'medium') return t('coach.levelMedium');
  return t('coach.levelHard');
}

export function localizeScoreTier(tier: string, t: TranslatorFn): string {
  switch (tier) {
    case 'Strong Match':
      return t('history.tierStrong');
    case 'Developing':
      return t('history.tierDeveloping');
    case 'Needs Boost':
      return t('history.tierNeedsBoost');
    case 'Competitive':
      return t('drills.tierCompetitive');
    case 'Needs Work':
      return t('drills.tierNeedsWork');
    case 'Needs Practice':
      return t('pitch.bandNeedsPractice');
    case 'Strong Communicator':
      return t('pitch.bandStrong');
    case 'Executive Ready':
      return t('pitch.bandExecutive');
    case 'World-Class Pitch':
      return t('pitch.bandWorldClass');
    default:
      return tier;
  }
}

export function localizePitchScoreBand(
  score: number,
  t: TranslatorFn,
): {emoji: string; label: string} {
  const base = getScoreBand(score);
  return {
    emoji: base.emoji,
    label: localizeScoreTier(base.label, t),
  };
}

export function localizePitchSections(t: TranslatorFn): PitchSectionInfo[] {
  const map: Record<
    PitchSectionInfo['key'],
    {title: TranslationKey; placeholder: TranslationKey; guidance: TranslationKey}
  > = {
    introduction: {
      title: 'pitch.secIntroductionTitle',
      placeholder: 'pitch.secIntroductionPlaceholder',
      guidance: 'pitch.secIntroductionGuidance',
    },
    goals: {
      title: 'pitch.secGoalsTitle',
      placeholder: 'pitch.secGoalsPlaceholder',
      guidance: 'pitch.secGoalsGuidance',
    },
    workExperience: {
      title: 'pitch.secWorkExperienceTitle',
      placeholder: 'pitch.secWorkExperiencePlaceholder',
      guidance: 'pitch.secWorkExperienceGuidance',
    },
    skills: {
      title: 'pitch.secSkillsTitle',
      placeholder: 'pitch.secSkillsPlaceholder',
      guidance: 'pitch.secSkillsGuidance',
    },
    achievements: {
      title: 'pitch.secAchievementsTitle',
      placeholder: 'pitch.secAchievementsPlaceholder',
      guidance: 'pitch.secAchievementsGuidance',
    },
    conclusion: {
      title: 'pitch.secConclusionTitle',
      placeholder: 'pitch.secConclusionPlaceholder',
      guidance: 'pitch.secConclusionGuidance',
    },
  };

  return PITCH_SECTIONS.map(sec => ({
    key: sec.key,
    title: t(map[sec.key].title),
    placeholder: t(map[sec.key].placeholder),
    promptGuidance: t(map[sec.key].guidance),
  }));
}

export function localizeDrillTopics(t: TranslatorFn): DrillTopicOption[] {
  const map: Record<
    DrillTopicOption['key'],
    {
      title: TranslationKey;
      badge: TranslationKey;
      audience: TranslationKey;
      hint: TranslationKey;
    }
  > = {
    intro: {
      title: 'drills.topicIntroTitle',
      badge: 'drills.topicIntroBadge',
      audience: 'drills.topicIntroAudience',
      hint: 'drills.topicIntroHint',
    },
    project: {
      title: 'drills.topicProjectTitle',
      badge: 'drills.topicProjectBadge',
      audience: 'drills.topicProjectAudience',
      hint: 'drills.topicProjectHint',
    },
    hr_why_hire: {
      title: 'drills.topicHrTitle',
      badge: 'drills.topicHrBadge',
      audience: 'drills.topicHrAudience',
      hint: 'drills.topicHrHint',
    },
    salary_negotiation: {
      title: 'drills.topicSalaryTitle',
      badge: 'drills.topicSalaryBadge',
      audience: 'drills.topicSalaryAudience',
      hint: 'drills.topicSalaryHint',
    },
  };

  return DRILL_TOPIC_OPTIONS.map(opt => ({
    key: opt.key,
    title: t(map[opt.key].title),
    badge: t(map[opt.key].badge),
    audience: t(map[opt.key].audience),
    promptHint: t(map[opt.key].hint),
  }));
}

export function localizeDrillCategory(
  category: InterviewImprovement['category'] | string,
  t: TranslatorFn,
): string {
  switch (category) {
    case 'Structure':
      return t('drills.catStructure');
    case 'Content':
      return t('drills.catContent');
    case 'Delivery':
      return t('drills.catDelivery');
    case 'Pacing':
      return t('drills.catPacing');
    case 'Confidence':
      return t('drills.catConfidence');
    default:
      return category;
  }
}

export function localizePriorityCode(
  priority: 'high' | 'medium' | 'low',
  t: TranslatorFn,
): string {
  if (priority === 'high') return t('drills.priorityHigh');
  if (priority === 'medium') return t('drills.priorityMedium');
  return t('drills.priorityLow');
}
