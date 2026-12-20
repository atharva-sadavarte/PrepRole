import React, {useState, useRef, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {useLanguage} from '../../context/LanguageContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import Icon from '../../components/Icon';
import {InterviewAttempt} from '../../types/interviewCoach';
import {
  speakQuestionText,
  startNativeAudioPlayback,
  stopNativeAudio,
  stopQuestionSpeech,
} from '../../services/interviewMediaService';

interface InterviewFeedbackScreenProps {
  route: {
    params: {
      journeyId: string;
      roundNumber: number;
      attempt: InterviewAttempt;
      jobRole: string;
    };
  };
  navigation: any;
}

export const InterviewFeedbackScreen: React.FC<
  InterviewFeedbackScreenProps
> = ({route, navigation}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {language: appLanguage, t} = useLanguage();
  const {journeyId, roundNumber, attempt, jobRole} = route.params;

  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [isPlayingUserAudio, setIsPlayingUserAudio] = useState(false);
  const playbackTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
      stopNativeAudio();
      stopQuestionSpeech();
    };
  }, []);

  const passed = attempt.passed;
  const isFinalRound = roundNumber === 10;

  const handleToggleUserAudio = async () => {
    if (!attempt.audioUri) return;
    if (isPlayingUserAudio) {
      if (playbackTimerRef.current) {
        clearTimeout(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      await stopNativeAudio();
      setIsPlayingUserAudio(false);
    } else {
      const res = await startNativeAudioPlayback(attempt.audioUri);
      if (!res.playing) return;
      setIsPlayingUserAudio(true);
      const durationMs =
        res.durationMs > 0
          ? res.durationMs + 250
          : Math.max(2000, (attempt.durationSeconds || 10) * 1000);
      playbackTimerRef.current = setTimeout(() => {
        setIsPlayingUserAudio(false);
        playbackTimerRef.current = null;
      }, durationMs);
    }
  };

  const handlePlaySampleAnswer = async () => {
    if (!attempt.sampleAnswer) return;
    setIsPlayingSample(true);
    try {
      await speakQuestionText(attempt.sampleAnswer, appLanguage);
    } catch {}
    setIsPlayingSample(false);
  };

  const handleRetryQuestion = () => {
    navigation.navigate('InterviewSession', {
      journeyId,
      jobRole,
    });
  };

  const handleTryNextQuestion = () => {
    navigation.navigate('InterviewSession', {
      journeyId,
      jobRole,
    });
  };

  const handleViewAllAttempts = () => {
    navigation.navigate('InterviewCoachResult', {
      journeyId,
      roundNumber,
      jobRole,
    });
  };

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const historyButton = (
    <TouchableOpacity
      onPress={handleViewAllAttempts}
      style={[
        styles.headerIconBtn,
        cardShadowStyle,
        {backgroundColor: cardSurface, borderColor: cardBorder},
      ]}>
      <Icon name="time-outline" size={18} color={colors.primaryStart} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('coach.feedbackTitle', {round: roundNumber})}
          subtitle={jobRole}
          onBack={() =>
            navigation.navigate('InterviewSession', {journeyId, jobRole})
          }
          rightSlot={historyButton}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom, 20) + 32},
          ]}
          showsVerticalScrollIndicator={false}>
          {/* Score Hero Card */}
          <View
            style={[
              styles.heroCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: passed ? colors.successBorder : colors.errorBorder,
              },
            ]}>
            <View style={styles.scoreRow}>
              <View>
                <View
                  style={[
                    styles.statusTagPill,
                    {
                      backgroundColor: passed
                        ? colors.successSoft
                        : colors.errorSoft,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.scoreLabel,
                      {color: passed ? colors.success : colors.error},
                    ]}>
                    {passed
                      ? t('coach.roundPassed')
                      : t('coach.roundNeedsWork')}
                  </Text>
                </View>
                <Text style={[styles.scoreValue, {color: colors.textPrimary}]}>
                  {attempt.score.toFixed(1)}{' '}
                  <Text
                    style={[styles.scoreScale, {color: colors.textSecondary}]}>
                    / 5.0
                  </Text>
                </Text>
              </View>

              <View
                style={[
                  styles.scoreIconCircle,
                  {
                    backgroundColor: passed
                      ? colors.successSoft
                      : colors.errorSoft,
                  },
                ]}>
                <Icon
                  name={passed ? 'checkmark-circle' : 'alert-circle'}
                  size={34}
                  color={passed ? colors.success : colors.error}
                />
              </View>
            </View>

            <Text style={[styles.heroSubText, {color: colors.textSecondary}]}>
              {passed
                ? isFinalRound
                  ? t('coach.passedCongratsFinal')
                  : t('coach.passedUnlockedNext', {next: roundNumber + 1})
                : t('coach.failedThreshold')}
            </Text>
          </View>

          {/* Attribute Breakdown Grid */}
          <View
            style={[
              styles.card,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>
              {t('coach.evalBreakdown')}
            </Text>
            <View style={styles.gridRow}>
              {[
                {
                  label: t('coach.evalStructure'),
                  score: attempt.ratings.structure,
                  desc: t('coach.evalClarity'),
                },
                {
                  label: t('coach.evalRelevance'),
                  score: attempt.ratings.relevance,
                  desc: t('cvResult.roleFit'),
                },
                {
                  label: t('coach.evalDelivery'),
                  score: attempt.ratings.delivery,
                  desc: t('coach.evalPace'),
                },
              ].map(col => (
                <View
                  key={col.label}
                  style={[
                    styles.gridCol,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Text style={[styles.gridLabel, {color: colors.textMuted}]}>
                    {col.label}
                  </Text>
                  <Text
                    style={[styles.gridScore, {color: colors.textPrimary}]}>
                    {col.score.toFixed(1)}
                    <Text
                      style={[
                        styles.gridScoreMax,
                        {color: colors.textSecondary},
                      ]}>
                      /5
                    </Text>
                  </Text>
                  <Text
                    style={[styles.gridDesc, {color: colors.textSecondary}]}
                    numberOfLines={1}>
                    {col.desc}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* AI Audio & Voice Analysis */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.accentBorder,
              },
            ]}>
            <View style={styles.aiBadgeHeader}>
              <View style={styles.aiTitleRow}>
                <Icon name="sparkles" size={16} color={colors.accent} />
                <Text
                  style={[styles.cardHeading, {color: colors.textPrimary}]}>
                  {t('coach.vocalDelivery')}
                </Text>
              </View>
              <View
                style={[
                  styles.geminiTag,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Text style={[styles.geminiTagText, {color: colors.accent}]}>
                  AUDIO AI
                </Text>
              </View>
            </View>
            <Text style={[styles.aiVoiceSub, {color: colors.textSecondary}]}>
              {t('coach.vocalSub')}
            </Text>

            <View style={styles.audioMetricsGrid}>
              {[
                {
                  icon: 'mic',
                  label: t('coach.evalConfidence'),
                  value:
                    attempt.audioMetrics?.vocalConfidence ||
                    (passed ? t('common.great') : t('history.tierDeveloping')),
                },
                {
                  icon: 'speedometer-outline',
                  label: t('coach.paceMetricLabel'),
                  value: attempt.ratings.pacingWpm
                    ? t('coach.wpmValue', {wpm: attempt.ratings.pacingWpm})
                    : attempt.audioMetrics?.speechPace ||
                      t('coach.wpmValue', {wpm: 125}),
                },
                {
                  icon: 'volume-high',
                  label: t('coach.evalClarity'),
                  value: attempt.audioMetrics?.audioClarity || t('common.great'),
                },
              ].map(m => (
                <View
                  key={m.label}
                  style={[
                    styles.metricPillCard,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Icon name={m.icon} size={14} color={colors.accent} />
                  <Text
                    style={[styles.metricPillLabel, {color: colors.textMuted}]}>
                    {m.label}
                  </Text>
                  <Text
                    style={[
                      styles.metricPillValue,
                      {color: colors.textPrimary},
                    ]}
                    numberOfLines={2}>
                    {m.value}
                  </Text>
                </View>
              ))}
            </View>

            {attempt.ratings.fillerWords &&
              attempt.ratings.fillerWords.length > 0 && (
                <View style={styles.fillerSummaryRow}>
                  <Text
                    style={[
                      styles.fillerSummaryLabel,
                      {color: colors.textMuted},
                    ]}>
                    {t('coach.fillerWordsLabel')}
                  </Text>
                  {attempt.ratings.fillerWords.slice(0, 4).map(fw => (
                    <View
                      key={fw.word}
                      style={[
                        styles.fillerTagPill,
                        {
                          backgroundColor: colors.warningSoft,
                          borderColor: colors.warningBorder,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.fillerTagText,
                          {color: colors.warning},
                        ]}>
                        "{fw.word}" ×{fw.count}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
          </View>

          {/* Submitted Answer */}
          <View
            style={[
              styles.card,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View style={styles.submittedAnswerHeader}>
              <Text style={[styles.cardHeading, {color: colors.textPrimary}]}>
                {t('coach.yourAnswer')}
              </Text>
              {attempt.audioUri && (
                <TouchableOpacity
                  onPress={handleToggleUserAudio}
                  style={[
                    styles.listenBtn,
                    {
                      backgroundColor: isPlayingUserAudio
                        ? colors.successSoft
                        : colors.accentTint,
                      borderColor: isPlayingUserAudio
                        ? colors.successBorder
                        : colors.accentBorder,
                    },
                  ]}>
                  <Icon
                    name={isPlayingUserAudio ? 'pause' : 'play'}
                    size={13}
                    color={
                      isPlayingUserAudio ? colors.success : colors.primaryStart
                    }
                  />
                  <Text
                    style={[
                      styles.listenBtnText,
                      {
                        color: isPlayingUserAudio
                          ? colors.success
                          : colors.primaryStart,
                      },
                    ]}>
                    {isPlayingUserAudio
                      ? t('common.pause')
                      : t('coach.playTake')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            <Text
              style={[styles.userAnswerText, {color: colors.textSecondary}]}>
              "{attempt.userResponseText}"
            </Text>
          </View>

          {/* Coach Feedback */}
          <View
            style={[
              styles.card,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View style={styles.cardHeaderWithIcon}>
              <Icon name="sparkles" size={17} color={colors.primaryStart} />
              <Text style={[styles.cardHeading, {color: colors.textPrimary}]}>
                {t('drills.coachEvalLabel')}
              </Text>
            </View>
            <Text
              style={[styles.feedbackBodyText, {color: colors.textSecondary}]}>
              {attempt.feedback}
            </Text>

            {attempt.strengths.length > 0 && (
              <View style={styles.pillListWrap}>
                <Text style={[styles.pillListHeader, {color: colors.success}]}>
                  {t('coach.keyStrengths')}
                </Text>
                {attempt.strengths.map((str, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Icon
                      name="checkmark-circle"
                      size={15}
                      color={colors.success}
                    />
                    <Text
                      style={[styles.bulletText, {color: colors.textPrimary}]}>
                      {str}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {attempt.improvements.length > 0 && (
              <View style={styles.pillListWrap}>
                <Text style={[styles.pillListHeader, {color: colors.warning}]}>
                  {t('coach.needsImprovement')}
                </Text>
                {attempt.improvements.map((imp, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Icon
                      name="arrow-forward-circle"
                      size={15}
                      color={colors.warning}
                    />
                    <Text
                      style={[styles.bulletText, {color: colors.textPrimary}]}>
                      {imp}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Gold Standard Sample Answer */}
          {attempt.sampleAnswer && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <View style={styles.sampleHeaderRow}>
                <View style={styles.aiTitleRow}>
                  <Icon name="star" size={16} color={colors.accent} />
                  <Text
                    style={[styles.sampleTitle, {color: colors.textPrimary}]}>
                    {t('coach.modelAnswer')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handlePlaySampleAnswer}
                  disabled={isPlayingSample}
                  style={[
                    styles.listenBtn,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Icon
                    name={
                      isPlayingSample ? 'volume-high' : 'volume-medium-outline'
                    }
                    size={14}
                    color={colors.accent}
                  />
                  <Text style={[styles.listenBtnText, {color: colors.accent}]}>
                    {isPlayingSample
                      ? t('coach.playing')
                      : t('coach.listenModel')}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text
                style={[styles.sampleAnswerBody, {color: colors.textPrimary}]}>
                {attempt.sampleAnswer}
              </Text>
            </View>
          )}

          {/* Footer Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.retryBtn,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}
              onPress={handleRetryQuestion}
              activeOpacity={0.8}>
              <Icon name="refresh" size={16} color={colors.textPrimary} />
              <Text style={[styles.retryBtnText, {color: colors.textPrimary}]}>
                {t('common.retry')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.nextBtn,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={passed ? handleTryNextQuestion : handleRetryQuestion}
              activeOpacity={0.85}>
              <Text style={styles.nextBtnText}>
                {passed
                  ? isFinalRound
                    ? t('coach.viewDashboard')
                    : t('coach.nextRound')
                  : t('coach.reattemptRound')}
              </Text>
              <Icon name="arrow-forward" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </WadhwaniBackdrop>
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
  },
  heroCard: {
    padding: SPACING.lg - 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  statusTagPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    marginBottom: 6,
  },
  scoreLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.7,
  },
  scoreValue: {
    fontSize: 34,
    fontFamily: FONTS.extraBold,
    fontVariant: ['tabular-nums'],
  },
  scoreScale: {
    fontSize: 16,
    fontFamily: FONTS.semiBold,
  },
  scoreIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubText: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    lineHeight: 19,
  },
  card: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    marginBottom: SPACING.sm + 2,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gridCol: {
    flex: 1,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  gridLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  gridScore: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginVertical: 2,
    fontVariant: ['tabular-nums'],
  },
  gridScoreMax: {
    fontSize: 11,
    fontFamily: FONTS.medium,
  },
  gridDesc: {
    fontSize: 10.5,
    fontFamily: FONTS.regular,
  },
  aiBadgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  aiTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    marginRight: 6,
  },
  cardHeading: {
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  geminiTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  geminiTagText: {
    fontSize: 9.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.6,
  },
  aiVoiceSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    lineHeight: 17,
    marginBottom: SPACING.sm + 4,
  },
  audioMetricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  fillerSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm + 2,
  },
  fillerSummaryLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  fillerTagPill: {
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  fillerTagText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  metricPillCard: {
    flex: 1,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  metricPillLabel: {
    fontSize: 9,
    fontFamily: FONTS.bold,
    letterSpacing: 0.5,
    marginTop: 5,
    marginBottom: 2,
    textAlign: 'center',
  },
  metricPillValue: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    textAlign: 'center',
  },
  submittedAnswerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  cardHeaderWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: SPACING.sm,
  },
  userAnswerText: {
    fontSize: 13.5,
    fontFamily: FONTS.italic,
    lineHeight: 20,
  },
  feedbackBodyText: {
    fontSize: 13.5,
    fontFamily: FONTS.regular,
    lineHeight: 20,
    marginBottom: SPACING.sm,
  },
  pillListWrap: {
    marginTop: SPACING.sm + 2,
  },
  pillListHeader: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginVertical: 3,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  sampleHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sampleTitle: {
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  listenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 5,
  },
  listenBtnText: {
    fontSize: 11.5,
    fontFamily: FONTS.semiBold,
  },
  sampleAnswerBody: {
    fontSize: 13.5,
    fontFamily: FONTS.regular,
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.xs,
  },
  retryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 6,
  },
  retryBtnText: {
    fontSize: 14,
    fontFamily: FONTS.semiBold,
  },
  nextBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: RADIUS.lg,
    gap: 6,
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: FONTS.bold,
  },
});

export default InterviewFeedbackScreen;
