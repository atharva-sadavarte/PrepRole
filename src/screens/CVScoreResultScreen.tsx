import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Share,
  ActivityIndicator,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import LinearGradient from '../components/LinearGradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { RADIUS, SPACING, ICON_SIZES, FONTS } from '../lib/theme';
import { ScoreGauge } from '../components/ScoreGauge';
import { RecommendationCard } from '../components/RecommendationCard';
import { openResumeInViewer } from '../services/resumeService';
import {
  generateTailoredBullets,
  TailoredBulletItem,
} from '../services/aiService';
import { ResumeAnalysisRecord, PriorityLevel } from '../types/resume';
import { useQuota } from '../context/QuotaContext';
import PaywallModal from '../components/PaywallModal';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';

interface CVScoreResultScreenProps {
  route: {
    params: {
      analysis: ResumeAnalysisRecord;
    };
  };
  navigation: any;
}

export const CVScoreResultScreen: React.FC<CVScoreResultScreenProps> = ({
  route,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { language: appLanguage, t } = useLanguage();
  const {
    isPro,
    creditsRemaining,
    refreshQuota,
    showPaywall,
    paywallReason,
    closePaywall,
  } = useQuota();

  const { analysis } = route.params;
  const [activeTab, setActiveTab] = useState<
    'recommendations' | 'skills' | 'strengths'
  >('recommendations');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>(
    'all',
  );
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({});
  const [tailoredBullets, setTailoredBullets] = useState<TailoredBulletItem[]>(
    [],
  );
  const [generatingBullets, setGeneratingBullets] = useState(false);

  const handleGenerateBullets = async () => {
    setGeneratingBullets(true);
    try {
      const items = await generateTailoredBullets({
        targetRole: analysis.target_role,
        missingSkills: analysis.skills_missing || [],
        matchedSkills: analysis.skills_matched || [],
        jobDescription: analysis.job_description,
        language: appLanguage,
      });
      setTailoredBullets(items);
    } finally {
      setGeneratingBullets(false);
    }
  };

  const toggleComplete = (id: string) => {
    setCompletedMap(prev => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: t('cvResult.shareMsg', {
          score: analysis.overall_score,
          role: analysis.target_role,
        }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handlePracticeInterview = () => {
    const routeNames = navigation.getState?.()?.routeNames || [];
    if (routeNames.includes('InterviewCoach')) {
      navigation.navigate('InterviewCoach', { resumeOngoingFromMenu: false });
    } else {
      navigation
        .getParent()
        ?.navigate('HomeTab', {
          screen: 'InterviewCoach',
          params: { resumeOngoingFromMenu: false },
        });
    }
  };

  const improvements = analysis.improvements || [];
  const filteredImprovements =
    priorityFilter === 'all'
      ? improvements
      : improvements.filter(imp => imp.priority === priorityFilter);

  const completedCount = Object.values(completedMap).filter(Boolean).length;
  const totalCount = improvements.length;

  const getPriorityMeta = (p: string) => {
    switch (p) {
      case 'high':
        return { color: colors.error, label: t('cvResult.priorityHigh') };
      case 'medium':
        return { color: colors.warning, label: t('cvResult.priorityMedium') };
      case 'low':
        return { color: colors.success, label: t('cvResult.priorityLow') };
      default:
        return { color: colors.textSecondary, label: t('cvResult.priorityAll') };
    }
  };

  const pillars = [
    {
      label: t('cvResult.roleFit'),
      val: analysis.breakdown?.relevance || 0,
      icon: 'compass-outline',
      color: colors.accent,
    },
    {
      label: t('cvResult.skillsMetric'),
      val: analysis.breakdown?.skills || 0,
      icon: 'hardware-chip-outline',
      color: colors.primaryStart,
    },
    {
      label: t('cvResult.impactMetric'),
      val: analysis.breakdown?.impact || 0,
      icon: 'trending-up-outline',
      color: colors.success,
    },
    {
      label: t('cvResult.atsMetric'),
      val: analysis.breakdown?.ats || 0,
      icon: 'document-text-outline',
      color: colors.warning,
    },
  ];

  const { cardSurface, cardBorder, cardShadowStyle } = getWadhwaniSurface(
    colors,
    isDark,
  );

  const shareButton = (
    <TouchableOpacity
      onPress={handleShare}
      style={[
        styles.headerIconBtn,
        cardShadowStyle,
        {
          backgroundColor: cardSurface,
          borderColor: cardBorder,
        },
      ]}
      activeOpacity={0.75}
      accessibilityLabel="Share score report">
      <Icon name="share-outline" size={18} color={colors.textPrimary} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bgDark }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('cvResult.headerTitle')}
          onBack={() => navigation.goBack()}
          rightSlot={shareButton}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + SPACING.lg },
          ]}>
          {/* Minimalist Hero Scorecard */}
          <View
            style={[
              styles.heroCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            <View
              style={[
                styles.roleBadgePill,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <Icon name="briefcase-outline" size={11} color={colors.accent} />
              <Text style={[styles.roleLabel, { color: colors.accent }]}>
                {t('cvResult.targetBenchmark')}
              </Text>
            </View>

            <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>
              {analysis.target_role}
            </Text>

            {analysis.file_name ? (
              <View style={styles.sourceContainer}>
                <Icon
                  name="document-text-outline"
                  size={14}
                  color={colors.textSecondary}
                />
                <Text
                  style={[styles.fileSub, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  ellipsizeMode="middle">
                  {analysis.file_name}
                </Text>
                {analysis.file_url ? (
                  <TouchableOpacity
                    onPress={() => openResumeInViewer(analysis.file_url!)}
                    style={[
                      styles.previewBadgeBtn,
                      {
                        backgroundColor: colors.accentTint,
                        borderColor: colors.accentBorder,
                      },
                    ]}
                    activeOpacity={0.75}>
                    <Icon name="eye-outline" size={12} color={colors.accent} />
                    <Text
                      style={[styles.previewBadgeText, { color: colors.accent }]}>
                      {t('cvResult.viewPdf')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            <ScoreGauge
              score={analysis.overall_score}
              tier={analysis.score_tier}
              size={168}
            />

            {/* 4 Score Pillars with visual progress bar */}
            <View style={styles.breakdownGrid}>
              {pillars.map(p => (
                <View
                  key={p.label}
                  style={[
                    styles.breakdownItem,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Icon name={p.icon} size={17} color={p.color} />
                  <Text
                    style={[styles.breakdownScore, { color: colors.textPrimary }]}>
                    {p.val}%
                  </Text>
                  <Text
                    style={[
                      styles.breakdownLabel,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}>
                    {p.label}
                  </Text>
                  <View
                    style={[
                      styles.miniTrack,
                      { backgroundColor: colors.border },
                    ]}>
                    <View
                      style={[
                        styles.miniFill,
                        {
                          width: `${Math.min(100, Math.max(0, p.val))}%`,
                          backgroundColor: p.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            {/* AI Executive Summary */}
            <View
              style={[
                styles.summaryBox,
                {
                  backgroundColor: colors.bgInput,
                  borderColor: colors.border,
                },
              ]}>
              <View style={styles.summaryHeader}>
                <Icon name="sparkles" size={13} color={colors.primaryStart} />
                <Text style={[styles.summaryTitle, { color: colors.primaryStart }]}>
                  {t('cvResult.aiSummary')}
                </Text>
              </View>
              <Text style={[styles.summaryText, { color: colors.textPrimary }]}>
                {analysis.summary}
              </Text>
            </View>
          </View>

          {/* Minimalist Underlined Tabs */}
          <View
            style={[
              styles.tabsContainer,
              { borderBottomColor: colors.border },
            ]}>
            {(
              [
                {
                  key: 'recommendations',
                  label: t('cvResult.tabRoadmap', { count: improvements.length }),
                  icon: 'bulb-outline',
                  activeIcon: 'bulb-outline',
                },
                {
                  key: 'skills',
                  label: t('cvResult.tabSkills'),
                  icon: 'flash-outline',
                  activeIcon: 'flash-outline',
                },
                {
                  key: 'strengths',
                  label: t('drills.strengths'),
                  icon: 'star-outline',
                  activeIcon: 'star-outline',
                },
              ] as const
            ).map(tab => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.tabButton,
                    active && { borderBottomColor: colors.primaryStart },
                  ]}
                  onPress={() => setActiveTab(tab.key)}>
                  <Icon
                    name={active ? tab.activeIcon : tab.icon}
                    size={15}
                    color={active ? colors.primaryStart : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: active ? colors.textPrimary : colors.textSecondary,
                        fontFamily: active ? FONTS.bold : FONTS.medium,
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* TAB 1: RECOMMENDATIONS */}
          {activeTab === 'recommendations' && (
            <View style={styles.sectionContainer}>
              <View
                style={[
                  styles.actionPlanBarCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.progressLabelRow}>
                  <Text
                    style={[styles.progressText, { color: colors.textPrimary }]}>
                    {t('cvResult.actionPlanProgress')}
                  </Text>
                  <Text style={[styles.progressCount, { color: colors.accent }]}>
                    {t('cvResult.doneProgress', {
                      completed: completedCount,
                      total: totalCount,
                    })}
                  </Text>
                </View>
                <View
                  style={[
                    styles.progressBarBg,
                    { backgroundColor: colors.bgInput },
                  ]}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        backgroundColor: colors.success,
                        width:
                          totalCount > 0
                            ? `${(completedCount / totalCount) * 100}%`
                            : '0%',
                      },
                    ]}
                  />
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filtersRow}>
                {(['all', 'high', 'medium', 'low'] as const).map(p => {
                  const meta = getPriorityMeta(p);
                  const isSelected = priorityFilter === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: isSelected
                            ? colors.accent
                            : colors.bgCard,
                          borderColor: isSelected
                            ? colors.accent
                            : colors.border,
                        },
                      ]}
                      onPress={() => setPriorityFilter(p)}
                      activeOpacity={0.75}>
                      {p !== 'all' && (
                        <View
                          style={[
                            styles.filterDot,
                            {
                              backgroundColor: isSelected
                                ? '#FFFFFF'
                                : meta.color,
                            },
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: isSelected
                              ? '#FFFFFF'
                              : colors.textSecondary,
                            fontFamily: isSelected
                              ? FONTS.bold
                              : FONTS.semiBold,
                          },
                        ]}>
                        {meta.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {filteredImprovements.map(imp => (
                <RecommendationCard
                  key={imp.id}
                  item={{
                    ...imp,
                    completed: Boolean(completedMap[imp.id]),
                  }}
                  onToggleComplete={toggleComplete}
                />
              ))}
            </View>
          )}

          {/* TAB 2: SKILLS MATRIX */}
          {activeTab === 'skills' && (
            <View style={styles.sectionContainer}>
              <View
                style={[
                  styles.skillsCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.skillsHeader}>
                  <Icon
                    name="checkmark-circle"
                    size={ICON_SIZES.md}
                    color={colors.success}
                  />
                  <Text style={[styles.skillsTitle, { color: colors.success }]}>
                    {t('cvResult.matchedCountTitle', {
                      count: analysis.skills_matched?.length || 0,
                    })}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.skillsSubtitle,
                    { color: colors.textSecondary },
                  ]}>
                  {t('cvResult.matchedSub')}
                </Text>
                <View style={styles.skillsChips}>
                  {analysis.skills_matched?.length ? (
                    analysis.skills_matched.map((skill, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.skillBadge,
                          {
                            backgroundColor: colors.successSoft,
                            borderColor: colors.successBorder,
                          },
                        ]}>
                        <Icon
                          name="checkmark"
                          size={ICON_SIZES.xs}
                          color={colors.success}
                        />
                        <Text
                          style={[styles.skillText, { color: colors.success }]}>
                          {skill}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                      {t('cvResult.noMatched')}
                    </Text>
                  )}
                </View>
              </View>

              <View
                style={[
                  styles.skillsCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.skillsHeader}>
                  <Icon
                    name="alert-circle"
                    size={ICON_SIZES.md}
                    color={colors.warning}
                  />
                  <Text style={[styles.skillsTitle, { color: colors.warning }]}>
                    {t('cvResult.missingCountTitle', {
                      count: analysis.skills_missing?.length || 0,
                    })}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.skillsSubtitle,
                    { color: colors.textSecondary },
                  ]}>
                  {t('cvResult.missingForRoleSub', {
                    role: analysis.target_role,
                  })}
                </Text>
                <View style={styles.skillsChips}>
                  {analysis.skills_missing?.length ? (
                    analysis.skills_missing.map((skill, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.skillBadge,
                          {
                            backgroundColor: colors.warningSoft,
                            borderColor: colors.warningBorder,
                          },
                        ]}>
                        <Icon
                          name="add"
                          size={ICON_SIZES.xs}
                          color={colors.warning}
                        />
                        <Text
                          style={[styles.skillText, { color: colors.warning }]}>
                          {skill}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                      {t('cvResult.noMissing')}
                    </Text>
                  )}
                </View>
              </View>

              {/* JD Metric Bullet Tailor (Before -> After) */}
              <View
                style={[
                  styles.skillsCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <View style={styles.bulletToolHeader}>
                  <View style={styles.bulletToolTitleRow}>
                    <Icon
                      name="sparkles"
                      size={ICON_SIZES.sm}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.bulletToolTitle,
                        { color: colors.textPrimary },
                      ]}>
                      {t('cvResult.bulletRewriterTitle')}
                    </Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.skillsSubtitle,
                    { color: colors.textSecondary },
                  ]}>
                  {t('cvResult.bulletRewriterRoleSub', {
                    role: analysis.target_role,
                  })}
                </Text>

                <TouchableOpacity
                  onPress={handleGenerateBullets}
                  disabled={generatingBullets}
                  activeOpacity={0.85}
                  style={[
                    styles.generateBulletsBtn,
                    { backgroundColor: colors.primaryStart },
                  ]}>
                  {generatingBullets ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Icon name="create-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.generateBulletsBtnText}>
                        {tailoredBullets.length > 0
                          ? t('cvResult.regenerateBullets')
                          : t('cvResult.generateBullets')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {tailoredBullets.map((item, idx) => (
                  <View
                    key={`${item.focusSkill}-${idx}`}
                    style={[
                      styles.tailoredBulletCard,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View style={styles.tailoredBulletTop}>
                      <View
                        style={[
                          styles.tailoredSkillPill,
                          { backgroundColor: colors.accentTint },
                        ]}>
                        <Text
                          style={[
                            styles.tailoredSkillText,
                            { color: colors.primaryStart },
                          ]}>
                          +{item.focusSkill}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          Share.share({ message: item.afterMetricBullet })
                        }
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <Icon
                          name="share-outline"
                          size={15}
                          color={colors.primaryStart}
                        />
                      </TouchableOpacity>
                    </View>
                    <Text
                      style={[
                        styles.beforeBulletText,
                        { color: colors.textMuted },
                      ]}>
                      {t('cvResult.beforeColon')} {item.beforeExample}
                    </Text>
                    <Text
                      style={[
                        styles.afterBulletText,
                        { color: colors.textPrimary },
                      ]}>
                      {t('cvResult.afterColon')} {item.afterMetricBullet}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* TAB 3: STRENGTHS */}
          {activeTab === 'strengths' && (
            <View style={styles.sectionContainer}>
              <View
                style={[
                  styles.strengthsCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.strengthsHeader}>
                  <View
                    style={[
                      styles.strengthsIconBadge,
                      { backgroundColor: colors.accentTint },
                    ]}>
                    <Icon name="star" size={14} color={colors.accent} />
                  </View>
                  <Text
                    style={[
                      styles.strengthsTitle,
                      { color: colors.textPrimary },
                    ]}>
                    {t('cvResult.whatStoodOut')}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.strengthsSubtitle,
                    { color: colors.textSecondary },
                  ]}>
                  {t('cvResult.keepIntact')}
                </Text>
                {analysis.strengths?.map((str, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.strengthItem,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.strengthBulletPill,
                        { backgroundColor: colors.accentSoft },
                      ]}>
                      <Icon name="checkmark" size={12} color={colors.accent} />
                    </View>
                    <Text
                      style={[
                        styles.strengthText,
                        { color: colors.textPrimary },
                      ]}>
                      {str}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Bottom Actions */}
          <View style={styles.bottomActions}>
            <TouchableOpacity
              onPress={handlePracticeInterview}
              activeOpacity={0.88}
              style={styles.interviewButtonWrapper}>
              <LinearGradient
                colors={[colors.primaryStart, colors.primaryEnd]}
                style={styles.interviewButton}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}>
                <Icon name="chatbubbles" size={18} color="#FFFFFF" />
                <Text style={styles.interviewButtonText}>
                  {t('cvResult.practiceRole')}
                </Text>
                <Icon name="arrow-forward" size={17} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>

            <View style={styles.secondaryActionRow}>
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={[
                  styles.secondaryActionBtn,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}
                activeOpacity={0.8}>
                <Icon name="refresh" size={16} color={colors.textPrimary} />
                <Text
                  style={[
                    styles.secondaryActionText,
                    { color: colors.textPrimary },
                  ]}>
                  {t('cvResult.scanUpdated')}
                </Text>
              </TouchableOpacity>

              {analysis.file_url ? (
                <TouchableOpacity
                  onPress={() => openResumeInViewer(analysis.file_url!)}
                  style={[
                    styles.secondaryActionBtn,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}
                  activeOpacity={0.8}>
                  <Icon name="eye-outline" size={16} color={colors.accent} />
                  <Text
                    style={[
                      styles.secondaryActionText,
                      { color: colors.accent },
                    ]}>
                    {t('cvResult.viewPdf')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </ScrollView>
      </WadhwaniBackdrop>

      <PaywallModal
        visible={showPaywall}
        currentCredits={creditsRemaining}
        isPro={isPro}
        reason={paywallReason}
        onClose={closePaywall}
        onSuccess={refreshQuota}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    borderWidth: 1.25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
  },
  heroCard: {
    borderRadius: RADIUS.lg + 2,
    padding: SPACING.lg - 2,
    alignItems: 'center',
    borderWidth: 1.5,
    marginBottom: SPACING.md + 2,
  },
  roleBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 5,
    marginBottom: 8,
  },
  roleLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  roleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  sourceContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 4,
  },
  fileSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    flexShrink: 1,
    maxWidth: 170,
  },
  previewBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  previewBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  breakdownGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
    marginTop: SPACING.sm,
  },
  breakdownItem: {
    flex: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  breakdownScore: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    marginTop: 5,
    marginBottom: 1,
    fontVariant: ['tabular-nums'],
  },
  breakdownLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
    textAlign: 'center',
    marginBottom: 6,
  },
  miniTrack: {
    width: '100%',
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  miniFill: {
    height: '100%',
    borderRadius: 2,
  },
  summaryBox: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    width: '100%',
    marginTop: SPACING.md,
    borderWidth: 1,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  summaryTitle: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
  },
  summaryText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 20,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: SPACING.md + 2,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    textAlign: 'center',
  },
  sectionContainer: {
    marginBottom: SPACING.md,
  },
  actionPlanBarCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  progressCount: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 6,
  },
  filterDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  filterChipText: {
    fontSize: 12,
  },
  skillsCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md + 2,
    marginBottom: SPACING.md,
    borderWidth: 1,
  },
  skillsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 7,
  },
  skillsTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  skillsSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  skillsChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  skillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  emptyText: {
    fontFamily: FONTS.italic,
    fontSize: 12.5,
  },
  bulletToolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  bulletToolTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bulletToolTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  generateBulletsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.sm + 2,
  },
  generateBulletsBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  tailoredBulletCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm + 4,
    marginTop: SPACING.xs + 2,
    gap: 4,
  },
  tailoredBulletTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  tailoredSkillPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  tailoredSkillText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  beforeBulletText: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    lineHeight: 16,
  },
  afterBulletText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    lineHeight: 18,
  },
  strengthsCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md + 2,
    borderWidth: 1,
  },
  strengthsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  strengthsIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  strengthsTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  strengthsSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  strengthItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.sm,
  },
  strengthBulletPill: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    marginTop: 1,
  },
  strengthText: {
    fontFamily: FONTS.medium,
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  bottomActions: {
    marginTop: SPACING.sm,
    gap: SPACING.sm + 2,
  },
  interviewButtonWrapper: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  interviewButton: {
    flexDirection: 'row',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  interviewButtonText: {
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
    fontSize: 15,
  },
  secondaryActionRow: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
});

export default CVScoreResultScreen;
