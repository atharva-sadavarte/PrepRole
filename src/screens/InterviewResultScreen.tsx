import React, {useState, useRef, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Share,
  Animated,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import LinearGradient from '../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../lib/theme';
import {ScoreGauge} from '../components/ScoreGauge';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';
import {InterviewSessionRecord} from '../types/interview';
import {useLanguage} from '../context/LanguageContext';
import {
  localizeDrillCategory,
  localizePriorityCode,
} from '../i18n/helpers';

interface InterviewResultScreenProps {
  route: {
    params: {
      analysis: InterviewSessionRecord;
    };
  };
  navigation: any;
}

export const InterviewResultScreen: React.FC<InterviewResultScreenProps> = ({
  route,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const {analysis} = route.params;

  const [activeTab, setActiveTab] = useState<
    'recommendations' | 'rewrite' | 'strengths' | 'metrics'
  >('recommendations');
  const [priorityFilter, setPriorityFilter] = useState<
    'all' | 'high' | 'medium' | 'low'
  >('all');

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 380,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: t('drills.shareResultMsg', {
          score: analysis.overall_score,
          role: analysis.target_role,
        }),
      });
    } catch (e) {
      console.warn(e);
    }
  };

  const handleCopyRewrite = () => {
    Share.share({
      title: t('drills.goldScriptHeading'),
      message: analysis.ideal_script_rewrite,
    });
  };

  const handlePracticeAgain = () => {
    navigation.navigate('InterviewSetup');
  };

  const improvements = analysis.improvements || [];
  const filteredImprovements =
    priorityFilter === 'all'
      ? improvements
      : improvements.filter(imp => imp.priority === priorityFilter);

  const getPriorityMeta = (priority: string) => {
    switch (priority) {
      case 'high':
        return {color: colors.error, soft: colors.errorSoft};
      case 'medium':
        return {color: colors.warning, soft: colors.warningSoft};
      case 'low':
        return {color: colors.success, soft: colors.successSoft};
      default:
        return {color: colors.primaryStart, soft: colors.accentTint};
    }
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m > 0 ? `${m}m ` : ''}${s}s`;
  };

  const isSweetSpot =
    analysis.duration_seconds >= 60 && analysis.duration_seconds <= 90;

  const shareButton = (
    <TouchableOpacity
      onPress={handleShare}
      style={[
        styles.headerIconBtn,
        {backgroundColor: colors.bgCard, borderColor: colors.border},
      ]}
      activeOpacity={0.75}>
      <Icon name="share-outline" size={18} color={colors.textPrimary} />
    </TouchableOpacity>
  );

  const pillars = [
    {
      icon: 'layers-outline',
      color: colors.primaryStart,
      score: analysis.breakdown.structure,
      title: t('drills.structure'),
      desc: t('drills.subStruct'),
    },
    {
      icon: 'checkmark-circle-outline',
      color: colors.success,
      score: analysis.breakdown.relevance,
      title: t('drills.relevance'),
      desc:
        analysis.experience_level === 'fresher'
          ? t('drills.subRelFresher')
          : t('drills.subRelExp'),
    },
    {
      icon: 'volume-high-outline',
      color: colors.warning,
      score: analysis.breakdown.delivery,
      title: t('drills.delivery'),
      desc: t('drills.subDeliv'),
    },
    {
      icon: 'timer-outline',
      color: colors.accent,
      score: analysis.breakdown.timing,
      title: t('drills.timing'),
      desc: t('drills.sweetSpotChip'),
    },
  ];

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('drills.resultHeader')}
          subtitle={analysis.target_role}
          onBack={() => navigation.navigate('DashboardMain')}
          backIcon="close"
          rightSlot={shareButton}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          <Animated.View style={{opacity: fadeAnim}}>
            {/* Metadata Pills */}
            <View style={styles.roleBadgeRow}>
              <View
                style={[
                  styles.profilePill,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon
                  name={
                    analysis.experience_level === 'fresher'
                      ? 'school-outline'
                      : 'briefcase-outline'
                  }
                  size={13}
                  color={colors.primaryStart}
                />
                <Text
                  style={[
                    styles.profilePillText,
                    {color: colors.primaryStart},
                  ]}>
                  {analysis.experience_level === 'fresher'
                    ? t('drills.fresherPitchTag')
                    : t('drills.expPitchTag')}
                </Text>
              </View>

              <View
                style={[
                  styles.profilePill,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                  },
                ]}>
                <Icon
                  name={
                    analysis.recording_mode === 'video'
                      ? 'videocam-outline'
                      : 'mic-outline'
                  }
                  size={13}
                  color={colors.textSecondary}
                />
                <Text
                  style={[
                    styles.profilePillText,
                    {color: colors.textSecondary},
                  ]}>
                  {analysis.recording_mode === 'video'
                    ? t('drills.videoAudioTag')
                    : t('drills.audioOnlyTag')}
                </Text>
              </View>

              <View
                style={[
                  styles.profilePill,
                  {
                    backgroundColor: isSweetSpot
                      ? colors.successSoft
                      : colors.warningSoft,
                    borderColor: isSweetSpot
                      ? colors.successBorder
                      : colors.warningBorder,
                  },
                ]}>
                <Icon
                  name="time-outline"
                  size={13}
                  color={isSweetSpot ? colors.success : colors.warning}
                />
                <Text
                  style={[
                    styles.profilePillText,
                    {color: isSweetSpot ? colors.success : colors.warning},
                  ]}>
                  {formatDuration(analysis.duration_seconds)}
                  {isSweetSpot ? ` ${t('drills.sweetSpot')}` : ''}
                </Text>
              </View>
            </View>

            {/* Score Hero Card */}
            <View
              style={[
                styles.heroCard,
                cardShadowStyle,
                {
                  backgroundColor: cardSurface,
                  borderColor: cardBorder,
                },
              ]}>
              <ScoreGauge
                score={analysis.overall_score}
                tier={
                  analysis.overall_score >= 85
                    ? 'Strong Match'
                    : analysis.overall_score >= 70
                    ? 'Competitive'
                    : analysis.overall_score >= 50
                    ? 'Developing'
                    : 'Needs Work'
                }
                size={168}
              />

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
                  <Text
                    style={[
                      styles.summaryLabel,
                      {color: colors.primaryStart},
                    ]}>
                    {t('drills.coachEvalLabel')}
                  </Text>
                </View>
                <Text style={[styles.summaryText, {color: colors.textPrimary}]}>
                  {analysis.summary}
                </Text>
              </View>
            </View>

            {/* 4 Pillars Grid */}
            <View style={styles.pillarsGrid}>
              {pillars.map(p => (
                <View
                  key={p.title}
                  style={[
                    styles.pillarCard,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    },
                  ]}>
                  <View style={styles.pillarTop}>
                    <Icon name={p.icon} size={17} color={p.color} />
                    <Text
                      style={[styles.pillarScore, {color: colors.textPrimary}]}>
                      {p.score}
                    </Text>
                  </View>
                  <Text
                    style={[styles.pillarTitle, {color: colors.textPrimary}]}>
                    {p.title}
                  </Text>
                  <Text
                    style={[styles.pillarDesc, {color: colors.textSecondary}]}>
                    {p.desc}
                  </Text>
                </View>
              ))}
            </View>

            {/* Minimalist Underlined Tab Switcher */}
            <View
              style={[
                styles.tabsContainer,
                {borderBottomColor: colors.border},
              ]}>
              {(
                [
                  {
                    key: 'recommendations',
                    label: t('drills.tabCoaching', {count: improvements.length}),
                  },
                  {key: 'rewrite', label: t('drills.tabGoldScript')},
                  {key: 'strengths', label: t('drills.strengths')},
                  {key: 'metrics', label: t('drills.speechTab')},
                ] as const
              ).map(tab => {
                const active = activeTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[
                      styles.tabButton,
                      active && {borderBottomColor: colors.primaryStart},
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setActiveTab(tab.key)}>
                    <Text
                      style={[
                        styles.tabButtonText,
                        {
                          color: active
                            ? colors.textPrimary
                            : colors.textSecondary,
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

            {/* TAB 1: COACHING */}
            {activeTab === 'recommendations' && (
              <View style={styles.tabContentSection}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsRow}>
                  {(['all', 'high', 'medium', 'low'] as const).map(p => {
                    const active = priorityFilter === p;
                    return (
                      <TouchableOpacity
                        key={p}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: active
                              ? colors.primaryStart
                              : colors.bgCard,
                            borderColor: active
                              ? colors.primaryStart
                              : colors.border,
                          },
                        ]}
                        activeOpacity={0.75}
                        onPress={() => setPriorityFilter(p)}>
                        <Text
                          style={[
                            styles.filterPillText,
                            {
                              color: active ? '#FFFFFF' : colors.textSecondary,
                              fontFamily: active ? FONTS.bold : FONTS.medium,
                            },
                          ]}>
                          {p === 'all'
                            ? t('drills.allPriorities')
                            : t('drills.priorityChip', {
                                priority: localizePriorityCode(p, t),
                              })}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {filteredImprovements.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text
                      style={[styles.emptyText, {color: colors.textSecondary}]}>
                      {t('drills.noRecsFilter')}
                    </Text>
                  </View>
                ) : (
                  filteredImprovements.map((imp, idx) => {
                    const pMeta = getPriorityMeta(imp.priority);
                    return (
                      <View
                        key={imp.id || idx}
                        style={[
                          styles.recCard,
                          {
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          },
                        ]}>
                        <View style={styles.recBadges}>
                          <View
                            style={[
                              styles.categoryBadge,
                              {backgroundColor: colors.bgInput},
                            ]}>
                            <Text
                              style={[
                                styles.categoryBadgeText,
                                {color: colors.textPrimary},
                              ]}>
                              {localizeDrillCategory(imp.category, t)}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.priorityBadge,
                              {backgroundColor: pMeta.soft},
                            ]}>
                            <Text
                              style={[
                                styles.priorityBadgeText,
                                {color: pMeta.color},
                              ]}>
                              {localizePriorityCode(imp.priority, t)}
                            </Text>
                          </View>
                        </View>

                        <Text
                          style={[
                            styles.recTitle,
                            {color: colors.textPrimary},
                          ]}>
                          {imp.title}
                        </Text>

                        <Text
                          style={[
                            styles.recCritique,
                            {color: colors.textSecondary},
                          ]}>
                          {imp.critique}
                        </Text>

                        <View
                          style={[
                            styles.recAdviceBox,
                            {
                              backgroundColor: colors.bgInput,
                              borderColor: colors.border,
                            },
                          ]}>
                          <View style={styles.adviceHeader}>
                            <Icon
                              name="bulb"
                              size={13}
                              color={colors.primaryStart}
                            />
                            <Text
                              style={[
                                styles.adviceHeaderText,
                                {color: colors.primaryStart},
                              ]}>
                              {t('drills.actionableTip')}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.adviceBodyText,
                              {color: colors.textPrimary},
                            ]}>
                            {imp.recommendation}
                          </Text>
                        </View>

                        {imp.exampleScript && (
                          <View
                            style={[
                              styles.exampleScriptBox,
                              {
                                backgroundColor: colors.successSoft,
                                borderColor: colors.successBorder,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.exampleScriptLabel,
                                {color: colors.success},
                              ]}>
                              {t('drills.trySaying')}
                            </Text>
                            <Text
                              style={[
                                styles.exampleScriptText,
                                {color: colors.textPrimary},
                              ]}>
                              "{imp.exampleScript}"
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 2: GOLD SCRIPT */}
            {activeTab === 'rewrite' && (
              <View style={styles.tabContentSection}>
                <View
                  style={[
                    styles.scriptCard,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    },
                  ]}>
                  <View style={styles.scriptHeader}>
                    <View style={styles.scriptBadge}>
                      <Icon
                        name="trophy-outline"
                        size={15}
                        color={colors.primaryStart}
                      />
                      <Text
                        style={[
                          styles.scriptBadgeText,
                          {color: colors.primaryStart},
                        ]}>
                        {t('drills.goldScriptTitle')}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={handleCopyRewrite}
                      style={[
                        styles.copyBtn,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor: colors.border,
                        },
                      ]}
                      activeOpacity={0.75}>
                      <Icon
                        name="share-social-outline"
                        size={14}
                        color={colors.textPrimary}
                      />
                      <Text
                        style={[
                          styles.copyBtnText,
                          {color: colors.textPrimary},
                        ]}>
                        {t('common.share')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text
                    style={[styles.scriptText, {color: colors.textPrimary}]}>
                    {analysis.ideal_script_rewrite}
                  </Text>

                  <View
                    style={[
                      styles.scriptFooterTip,
                      {borderTopColor: colors.border},
                    ]}>
                    <Icon
                      name="mic-outline"
                      size={15}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.scriptFooterText,
                        {color: colors.textSecondary},
                      ]}>
                      {t('drills.readAloudHint')}
                    </Text>
                  </View>
                </View>

                {analysis.key_takeaways &&
                  analysis.key_takeaways.length > 0 && (
                    <View
                      style={[
                        styles.takeawaysCard,
                        {
                          backgroundColor: colors.bgCard,
                          borderColor: colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.takeawaysTitle,
                          {color: colors.textPrimary},
                        ]}>
                        {t('drills.keyTakeaways')}
                      </Text>
                      {analysis.key_takeaways.map((takeaway, idx) => (
                        <View key={idx} style={styles.takeawayItem}>
                          <View
                            style={[
                              styles.takeawayDot,
                              {backgroundColor: colors.primaryStart},
                            ]}
                          />
                          <Text
                            style={[
                              styles.takeawayText,
                              {color: colors.textSecondary},
                            ]}>
                            {takeaway}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
              </View>
            )}

            {/* TAB 3: STRENGTHS */}
            {activeTab === 'strengths' && (
              <View style={styles.tabContentSection}>
                {analysis.strengths && analysis.strengths.length > 0 ? (
                  analysis.strengths.map((str, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.strengthCard,
                        {
                          backgroundColor: colors.bgCard,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View
                        style={[
                          styles.strengthIconWrap,
                          {backgroundColor: colors.successSoft},
                        ]}>
                        <Icon
                          name="checkmark"
                          size={15}
                          color={colors.success}
                        />
                      </View>
                      <Text
                        style={[
                          styles.strengthText,
                          {color: colors.textPrimary},
                        ]}>
                        {str}
                      </Text>
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyCard}>
                    <Text
                      style={[styles.emptyText, {color: colors.textSecondary}]}>
                      {t('drills.solidFoundations')}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* TAB 4: SPEECH METRICS */}
            {activeTab === 'metrics' && (
              <View style={styles.tabContentSection}>
                <View
                  style={[
                    styles.metricCard,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    },
                  ]}>
                  <View style={styles.metricCardHeader}>
                    <Icon
                      name="speedometer-outline"
                      size={19}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.metricCardTitle,
                        {color: colors.textPrimary},
                      ]}>
                      {t('drills.cadenceTitle')}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.metricValueLarge,
                      {color: colors.primaryStart},
                    ]}>
                    ~{analysis.pacing_wpm_estimate || 135} WPM
                  </Text>
                  <Text
                    style={[
                      styles.metricDesc,
                      {color: colors.textSecondary},
                    ]}>
                    {t('drills.cadenceIdeal')}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricCard,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    },
                  ]}>
                  <View style={styles.metricCardHeader}>
                    <Icon
                      name="chatbubble-ellipses-outline"
                      size={19}
                      color={colors.warning}
                    />
                    <Text
                      style={[
                        styles.metricCardTitle,
                        {color: colors.textPrimary},
                      ]}>
                      {t('drills.fillerTitle')}
                    </Text>
                  </View>

                  {analysis.filler_words && analysis.filler_words.length > 0 ? (
                    <View style={styles.fillerChipsRow}>
                      {analysis.filler_words.map((fw, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.fillerChip,
                            {
                              backgroundColor: colors.bgInput,
                              borderColor: colors.border,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.fillerChipWord,
                              {color: colors.textPrimary},
                            ]}>
                            "{fw.word}"
                          </Text>
                          <View
                            style={[
                              styles.fillerCountBadge,
                              {backgroundColor: colors.warningSoft},
                            ]}>
                            <Text
                              style={[
                                styles.fillerCountText,
                                {color: colors.warning},
                              ]}>
                              {fw.count}x
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.noFillerText,
                        {color: colors.success},
                      ]}>
                      {t('drills.noFillers')}
                    </Text>
                  )}
                </View>
              </View>
            )}
          </Animated.View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: colors.bgDark,
              borderTopColor: colors.border,
            },
          ]}>
          <TouchableOpacity
            style={styles.practiceBtn}
            activeOpacity={0.88}
            onPress={handlePracticeAgain}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              style={styles.practiceBtnGradient}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}>
              <Icon name="refresh-circle" size={21} color="#FFFFFF" />
              <Text style={styles.practiceBtnText}>
                {t('drills.practiceAnotherIntro')}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </WadhwaniBackdrop>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
    paddingBottom: SPACING.xl,
  },
  roleBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  profilePillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  heroCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  summaryBox: {
    width: '100%',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginTop: SPACING.sm,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  summaryLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
  },
  summaryText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  pillarsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: SPACING.md + 2,
  },
  pillarCard: {
    flex: 1,
    minWidth: '47%',
    padding: SPACING.md - 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  pillarTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  pillarScore: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  pillarTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    marginBottom: 2,
  },
  pillarDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    lineHeight: 15,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: SPACING.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabButtonText: {
    fontSize: 12,
  },
  tabContentSection: {
    gap: SPACING.sm + 2,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11.5,
  },
  recCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  recBadges: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  categoryBadgeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  priorityBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
  },
  recTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    marginBottom: 4,
  },
  recCritique: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 10,
  },
  recAdviceBox: {
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  adviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  adviceHeaderText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  adviceBodyText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 17,
  },
  exampleScriptBox: {
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  exampleScriptLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  exampleScriptText: {
    fontFamily: FONTS.italic,
    fontSize: 12.5,
    lineHeight: 17,
  },
  scriptCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
  },
  scriptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  scriptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scriptBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.6,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  copyBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  scriptText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 14,
  },
  scriptFooterTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  scriptFooterText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  takeawaysCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  takeawaysTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    marginBottom: 10,
  },
  takeawayItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  takeawayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    marginRight: 9,
  },
  takeawayText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  strengthCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md - 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  strengthIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  strengthText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    lineHeight: 18,
  },
  metricCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  metricCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  metricCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
  },
  metricValueLarge: {
    fontFamily: FONTS.bold,
    fontSize: 28,
    marginBottom: 6,
    fontVariant: ['tabular-nums'],
  },
  metricDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  fillerChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  fillerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 6,
  },
  fillerChipWord: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  fillerCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  fillerCountText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  noFillerText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginTop: 4,
  },
  emptyCard: {
    padding: SPACING.md,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  footer: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  practiceBtn: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  practiceBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
  },
  practiceBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
});

export default InterviewResultScreen;
