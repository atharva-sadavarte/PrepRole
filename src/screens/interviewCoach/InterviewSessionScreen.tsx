import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Animated,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {useLanguage} from '../../context/LanguageContext';
import {localizeRoundLevel} from '../../i18n/helpers';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import Icon from '../../components/Icon';
import type {Session} from '@supabase/supabase-js';
import {
  InterviewJourney,
  JourneyRound,
  InterviewAttempt,
} from '../../types/interviewCoach';
import {
  getJourneyById,
  saveInterviewJourney,
  saveInterviewAttempt,
  checkR1Skippable,
  gradeInterviewAttempt,
  setAutoResumeSuppressed,
  transcribeUserAudioWithGemini,
  translateJourneyRoundsIfNeeded,
  isValidSpokenSpeech,
} from '../../services/interviewCoachService';
import {recordDailyPracticeActivity} from '../../services/readinessService';
import {
  requestAudioPermission,
  startNativeAudioRecording,
  stopNativeAudioRecording,
  cancelNativeAudioRecording,
  stopNativeAudio,
  speakQuestionText,
  stopQuestionSpeech,
  readMediaFileAsBase64,
  getNoAudioSignalHint,
} from '../../services/interviewMediaService';

interface InterviewSessionScreenProps {
  route: {
    params: {
      journeyId: string;
      jobRole: string;
      isFirstTimeJobRole?: boolean;
    };
  };
  navigation: any;
  session: Session;
}

export const InterviewSessionScreen: React.FC<InterviewSessionScreenProps> = ({
  route,
  navigation,
  session,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {language: appLanguage, t} = useLanguage();
  const userId = session?.user?.id || 'guest_user';
  const {journeyId, isFirstTimeJobRole} = route.params;

  const [journey, setJourney] = useState<InterviewJourney | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeView, setActiveView] = useState<'dashboard' | 'practice'>(
    'dashboard',
  );
  const [selectedRound, setSelectedRound] = useState<JourneyRound | null>(null);

  const [hasPlayedQuestion, setHasPlayedQuestion] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioPromptToast, setAudioPromptToast] = useState<string | null>(null);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);

  const [showTranscriptModal, setShowTranscriptModal] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordedBase64, setRecordedBase64] = useState<string | null>(null);
  const [isSubmittingAttempt, setIsSubmittingAttempt] = useState(false);

  const [canSkipWarmup, setCanSkipWarmup] = useState(false);
  const [showDropOffModal, setShowDropOffModal] = useState(false);
  const [showAudioNotDetectedModal, setShowAudioNotDetectedModal] =
    useState(false);
  const [audioNotDetectedReason, setAudioNotDetectedReason] = useState<
    string | null
  >(null);

  const timerRef = useRef<any>(null);
  const recordingSecondsRef = useRef(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const loadJourney = useCallback(async () => {
    setLoading(true);
    const data = await getJourneyById(userId, journeyId);
    if (data) {
      const localized = await translateJourneyRoundsIfNeeded(
        data,
        appLanguage,
      );
      setJourney(localized);
      setSelectedRound(prev =>
        prev
          ? localized.rounds.find(r => r.roundNumber === prev.roundNumber) ||
            prev
          : null,
      );
    }
    setLoading(false);
  }, [userId, journeyId, appLanguage]);

  const checkWarmupEligibility = useCallback(async () => {
    const eligible = await checkR1Skippable(userId);
    setCanSkipWarmup(eligible);
  }, [userId]);

  useEffect(() => {
    loadJourney();
    checkWarmupEligibility();
  }, [loadJourney, checkWarmupEligibility]);

  useEffect(() => {
    let loop: Animated.CompositeAnimation;
    if (isRecording) {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.24,
            duration: 750,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 750,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    } else {
      pulseAnim.setValue(1);
    }
    return () => loop?.stop();
  }, [isRecording, pulseAnim]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopNativeAudio();
      cancelNativeAudioRecording();
      stopQuestionSpeech();
    };
  }, []);

  const handleBackPress = () => {
    if (activeView === 'practice') {
      if (isRecording) {
        cancelNativeAudioRecording();
        setIsRecording(false);
      }
      stopQuestionSpeech();
      setActiveView('dashboard');
      return;
    }

    const q1NotAttempted = journey?.rounds[0]?.attemptsCount === 0;
    if (isFirstTimeJobRole && q1NotAttempted) {
      setShowDropOffModal(true);
      return;
    }

    setAutoResumeSuppressed(true);
    navigation.goBack();
  };

  const handleSkipWarmup = async () => {
    if (!journey) return;
    const updatedRounds = journey.rounds.map(r => {
      if (r.roundNumber === 1) {
        return {...r, status: 'skipped' as const, isSkipped: true};
      }
      if (r.roundNumber === 2 && r.status === 'locked') {
        return {...r, status: 'inProgress' as const};
      }
      return r;
    });

    const updatedJourney: InterviewJourney = {
      ...journey,
      currentRoundNumber: 2,
      rounds: updatedRounds,
    };

    setJourney(updatedJourney);
    await saveInterviewJourney(updatedJourney);
    Alert.alert(
      t('coach.warmupSkippedTitle'),
      t('coach.warmupSkippedMsg'),
    );
  };

  const handleRoundPress = (round: JourneyRound) => {
    if (round.status === 'locked') {
      Alert.alert(
        t('coach.roundLockedTitle'),
        t('coach.roundLockedMsg'),
      );
      return;
    }

    setSelectedRound(round);
    setHasPlayedQuestion(false);
    setRecordedUri(null);
    setTranscriptText('');
    setActiveView('practice');
  };

  const handlePlayQuestion = async () => {
    if (!selectedRound) return;
    setIsPlayingAudio(true);
    try {
      await speakQuestionText(
        selectedRound.question,
        appLanguage || journey?.language || 'en-IN',
      );
      setHasPlayedQuestion(true);
    } catch (e) {
      console.warn('TTS play error:', e);
      setHasPlayedQuestion(true);
    } finally {
      setIsPlayingAudio(false);
    }
  };

  const handleStartRecording = async () => {
    if (!hasPlayedQuestion) {
      Alert.alert(
        t('coach.listenFirst'),
        t('coach.listenFirstAlertMsg'),
      );
      return;
    }

    const hasMic = await requestAudioPermission();
    if (!hasMic) {
      Alert.alert(
        t('pitch.micRequiredTitle'),
        t('drills.micNeededMsg'),
      );
      return;
    }

    const started = await startNativeAudioRecording();
    if (!started) {
      Alert.alert(
        t('pitch.recordingErrorTitle'),
        t('coach.micInitErr'),
      );
      return;
    }

    setIsRecording(true);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    setAudioPromptToast(null);

    timerRef.current = setInterval(() => {
      const next = recordingSecondsRef.current + 1;
      recordingSecondsRef.current = next;
      setRecordingSeconds(next);

      if (next === 30) {
        setAudioPromptToast(t('coach.keepGoingHint'));
      } else if (next === 105) {
        setAudioPromptToast(t('coach.almostDoneHint'));
      } else if (next >= 120) {
        handleStopRecordingInternal(next);
      }
    }, 1000);
  };

  const handleStopRecordingInternal = async (elapsedOverride?: number) => {
    const elapsed = elapsedOverride ?? recordingSecondsRef.current;
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRecording(false);
    setAudioPromptToast(null);

    const result = await stopNativeAudioRecording(elapsed);
    setRecordedUri(result.uri);

    setIsTranscribing(true);
    setShowTranscriptModal(true);
    setTranscriptText('');

    let b64 = result.base64;
    if (!b64 && result.uri) {
      b64 = await readMediaFileAsBase64(result.uri);
    }
    setRecordedBase64(b64 || null);

    if (result.hasAudioSignal === false) {
      setIsTranscribing(false);
      setTranscriptText('');
      setShowTranscriptModal(false);
      setAudioNotDetectedReason(getNoAudioSignalHint());
      setShowAudioNotDetectedModal(true);
      return;
    }

    try {
      if (b64 && b64.length > 50) {
        const transcribed = await transcribeUserAudioWithGemini(
          b64,
          appLanguage || journey?.language || 'en-IN',
        );
        if (transcribed && isValidSpokenSpeech(transcribed)) {
          setAudioNotDetectedReason(null);
          setTranscriptText(transcribed.trim());
        } else {
          setTranscriptText('');
          setAudioNotDetectedReason(null);
          setShowTranscriptModal(false);
          setShowAudioNotDetectedModal(true);
        }
      } else {
        setTranscriptText('');
        setAudioNotDetectedReason(getNoAudioSignalHint());
        setShowTranscriptModal(false);
        setShowAudioNotDetectedModal(true);
      }
    } catch (e: any) {
      console.warn('Speech transcription error:', e);
      setTranscriptText('');
      setAudioNotDetectedReason(null);
      setShowTranscriptModal(false);
      setShowAudioNotDetectedModal(true);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleStopRecording = () =>
    handleStopRecordingInternal(recordingSeconds);

  const handleConfirmRestart = async () => {
    setShowAudioNotDetectedModal(false);
    setShowTranscriptModal(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    setRecordedUri(null);
    setRecordedBase64(null);
    setTranscriptText('');
    setAudioPromptToast(null);
    setIsTranscribing(false);
    await cancelNativeAudioRecording();
  };

  const handleRetryTranscription = async () => {
    if (!recordedBase64 || isTranscribing) return;
    setIsTranscribing(true);
    try {
      const transcribed = await transcribeUserAudioWithGemini(
        recordedBase64,
        appLanguage || journey?.language || 'en-IN',
      );
      if (transcribed && isValidSpokenSpeech(transcribed)) {
        setTranscriptText(transcribed.trim());
      } else {
        setShowTranscriptModal(false);
        setShowAudioNotDetectedModal(true);
      }
    } catch {
      setShowTranscriptModal(false);
      setShowAudioNotDetectedModal(true);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSubmitAttempt = async () => {
    if (!selectedRound || !journey) return;
    if (!transcriptText.trim() || !isValidSpokenSpeech(transcriptText.trim())) {
      setShowTranscriptModal(false);
      setShowAudioNotDetectedModal(true);
      return;
    }

    setIsSubmittingAttempt(true);

    try {
      const evaluation = await gradeInterviewAttempt(
        journey.jobRole,
        selectedRound.roundNumber,
        selectedRound.question,
        transcriptText.trim(),
        recordingSeconds || 60,
        recordedBase64 || undefined,
        appLanguage || journey.language || 'en-IN',
      );

      const attempt: InterviewAttempt = {
        id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        journeyId: journey.id,
        roundNumber: selectedRound.roundNumber,
        question: selectedRound.question,
        userResponseText: transcriptText.trim(),
        audioUri: recordedUri || undefined,
        durationSeconds: recordingSeconds || 60,
        score: evaluation.score,
        passed: evaluation.passed,
        ratings: evaluation.ratings,
        feedback: evaluation.feedback,
        strengths: evaluation.strengths,
        improvements: evaluation.improvements,
        sampleAnswer: evaluation.sampleAnswer,
        audioMetrics: evaluation.audioMetrics,
        createdAt: new Date().toISOString(),
      };

      await saveInterviewAttempt(userId, attempt);
      recordDailyPracticeActivity(userId);

      const passed = evaluation.passed;
      const nextRounds = journey.rounds.map(r => {
        if (r.roundNumber === selectedRound.roundNumber) {
          return {
            ...r,
            status: passed ? ('completed' as const) : ('failed' as const),
            score: evaluation.score,
            attemptsCount: r.attemptsCount + 1,
          };
        }
        if (
          passed &&
          r.roundNumber === selectedRound.roundNumber + 1 &&
          r.status === 'locked'
        ) {
          return {...r, status: 'inProgress' as const};
        }
        return r;
      });

      const allCompleted = nextRounds.every(
        r => r.status === 'completed' || r.status === 'skipped',
      );

      const updatedJourney: InterviewJourney = {
        ...journey,
        currentRoundNumber: passed
          ? Math.min(10, selectedRound.roundNumber + 1)
          : selectedRound.roundNumber,
        status: allCompleted ? 'completed' : 'inProgress',
        rounds: nextRounds,
      };

      setJourney(updatedJourney);
      await saveInterviewJourney(updatedJourney);

      setIsSubmittingAttempt(false);
      setShowTranscriptModal(false);
      setActiveView('dashboard');

      navigation.navigate('InterviewFeedback', {
        journeyId: journey.id,
        roundNumber: selectedRound.roundNumber,
        attempt,
        jobRole: journey.jobRole,
      });
    } catch {
      setIsSubmittingAttempt(false);
      Alert.alert(
        t('coach.gradingErrorTitle'),
        t('coach.gradingErrorMsg'),
      );
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (loading || !journey) {
    return (
      <View style={[styles.loadingContainer, {backgroundColor: colors.bgDark}]}>
        <ActivityIndicator size="large" color={colors.primaryStart} />
        <Text style={[styles.loadingText, {color: colors.textSecondary}]}>
          {t('coach.sessionLoading')}
        </Text>
      </View>
    );
  }

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const closePracticeBtn =
    activeView === 'practice' ? (
      <TouchableOpacity
        onPress={() => setActiveView('dashboard')}
        style={[
          styles.headerIconBtn,
          cardShadowStyle,
          {backgroundColor: cardSurface, borderColor: cardBorder},
        ]}>
        <Icon name="close" size={18} color={colors.textPrimary} />
      </TouchableOpacity>
    ) : undefined;

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('coach.title')}
          subtitle={
            activeView === 'dashboard'
              ? `${journey.jobRole} • ${t('coach.roundCounter', {
                  current: journey.currentRoundNumber,
                })}`
              : t('coach.questionHeader', {
                  num: selectedRound?.roundNumber || 1,
                  level: localizeRoundLevel(
                    selectedRound?.level,
                    selectedRound?.roundNumber,
                    t,
                  ),
                })
          }
          onBack={handleBackPress}
          rightSlot={closePracticeBtn}
        />

        {/* ROADMAP VIEW (Wadhwani Interview Coach layout) */}
        {activeView === 'dashboard' && (() => {
          const completedCount = journey.rounds.filter(
            r => r.status === 'completed' || r.status === 'skipped',
          ).length;

          return (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.scrollContent,
                {paddingBottom: Math.max(insets.bottom, 20) + 32},
              ]}
              showsVerticalScrollIndicator={false}>
              {/* Soft-tinted Preparation Summary Banner */}
              <View
                style={[
                  styles.journeyStatusCard,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <View style={styles.statusHeaderRow}>
                  <View style={styles.statusCopy}>
                    <Text
                      style={[
                        styles.statusEyebrow,
                        {color: colors.textSecondary},
                      ]}>
                      {t('coach.preparingFor')}
                    </Text>
                    <Text
                      style={[
                        styles.statusTitle,
                        {color: colors.textPrimary},
                      ]}
                      numberOfLines={2}>
                      {journey.jobRole}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.progressPillCard,
                      cardShadowStyle,
                      {
                        backgroundColor: cardSurface,
                        borderColor: cardBorder,
                      },
                    ]}>
                    <View
                      style={[
                        styles.progressRingCircle,
                        {borderColor: colors.primaryStart},
                      ]}>
                      <Text
                        style={[
                          styles.progressRingNum,
                          {color: colors.primaryStart},
                        ]}>
                        {completedCount}
                      </Text>
                    </View>
                    <View>
                      <Text
                        style={[
                          styles.progressPillSub,
                          {color: colors.textMuted},
                        ]}>
                        {t('history.statusCompleted')}
                      </Text>
                      <Text
                        style={[
                          styles.progressPillMain,
                          {color: colors.primaryStart},
                        ]}>
                        {t('coach.completedRoundsRatio', {count: completedCount})}
                      </Text>
                    </View>
                  </View>
                </View>

                {canSkipWarmup && journey.rounds[0]?.status === 'inProgress' && (
                  <TouchableOpacity
                    onPress={handleSkipWarmup}
                    style={[
                      styles.skipWarmupBtn,
                      {
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                      },
                    ]}
                    activeOpacity={0.8}>
                    <Text
                      style={[
                        styles.skipWarmupText,
                        {color: colors.textSecondary},
                      ]}>
                      {t('coach.skipWarmup')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Vertical Timeline Roadmap */}
              <View style={styles.timelineContainer}>
                {journey.rounds.map((round, idx) => {
                  const isLocked = round.status === 'locked';
                  const isPassed = round.status === 'completed';
                  const isFailed = round.status === 'failed';
                  const isSkipped = round.status === 'skipped';
                  const isInProgress = round.status === 'inProgress';
                  const isActionable = isInProgress || isFailed;

                  let levelBg = colors.bgInput;
                  let levelTextColor = colors.textSecondary;
                  if (isPassed) {
                    levelBg = colors.successSoft;
                    levelTextColor = colors.success;
                  } else if (isFailed) {
                    levelBg = colors.errorSoft;
                    levelTextColor = colors.error;
                  } else if (isInProgress) {
                    levelBg = colors.accentTint;
                    levelTextColor = colors.primaryStart;
                  }

                  return (
                    <View key={round.roundNumber} style={styles.timelineRow}>
                      {/* Left Node & Vertical Connector */}
                      <View style={styles.roundNumCol}>
                        {isPassed ? (
                          <View
                            style={[
                              styles.nodeCompleted,
                              {backgroundColor: colors.success},
                            ]}>
                            <Icon name="checkmark" size={14} color="#FFFFFF" />
                          </View>
                        ) : isActionable ? (
                          <View
                            style={[
                              styles.nodeActiveRing,
                              {
                                borderColor: isFailed
                                  ? colors.error
                                  : colors.primaryStart,
                                backgroundColor: colors.bgCard,
                              },
                            ]}>
                            <View
                              style={[
                                styles.nodeActiveDot,
                                {
                                  backgroundColor: isFailed
                                    ? colors.error
                                    : colors.primaryStart,
                                },
                              ]}
                            />
                          </View>
                        ) : (
                          <View
                            style={[
                              styles.nodeMuted,
                              {
                                backgroundColor: colors.bgInput,
                                borderColor: colors.border,
                              },
                            ]}>
                            <Icon
                              name={
                                isSkipped
                                  ? 'play-skip-forward'
                                  : 'lock-closed'
                              }
                              size={12}
                              color={colors.textMuted}
                            />
                          </View>
                        )}
                        {idx < 9 && (
                          <View
                            style={[
                              styles.timelineConnector,
                              {
                                backgroundColor: isPassed
                                  ? colors.successBorder
                                  : colors.border,
                              },
                            ]}
                          />
                        )}
                      </View>

                      {/* Right Round Card */}
                      <View style={styles.roundCardOuter}>
                        <TouchableOpacity
                          disabled={isLocked}
                          onPress={() => handleRoundPress(round)}
                          style={[
                            styles.roundRowCard,
                            !isLocked && cardShadowStyle,
                            {
                              backgroundColor: cardSurface,
                              borderColor: isActionable
                                ? isFailed
                                  ? colors.errorBorder
                                  : colors.primaryStart
                                : cardBorder,
                              opacity: isLocked ? 0.62 : 1,
                            },
                          ]}
                          activeOpacity={0.85}>
                          {isActionable && (
                            <View
                              style={[
                                styles.upNextPill,
                                {
                                  backgroundColor: isFailed
                                    ? colors.error
                                    : colors.primaryStart,
                                  borderColor: cardBorder,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.upNextText,
                                  {
                                    color: '#FFFFFF',
                                  },
                                ]}>
                                {isFailed
                                  ? t('coach.retryRound')
                                  : t('coach.upNext')}
                              </Text>
                            </View>
                          )}

                          <View style={styles.roundLevelRow}>
                            <Text
                              style={[
                                styles.questionTitleText,
                                {color: colors.textPrimary},
                              ]}>
                              {t('coach.questionNumOnly', {
                                num: round.roundNumber,
                              })}
                            </Text>
                            <View
                              style={[
                                styles.statusBadge,
                                {backgroundColor: levelBg},
                              ]}>
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  {color: levelTextColor},
                                ]}>
                                {localizeRoundLevel(
                                  round.level,
                                  round.roundNumber,
                                  t,
                                )}
                                {isPassed && round.score
                                  ? ` • ${round.score.toFixed(1)}`
                                  : ''}
                              </Text>
                            </View>
                          </View>

                          <Text
                            style={[
                              styles.roundQuestionSnippet,
                              {color: colors.textSecondary},
                            ]}
                            numberOfLines={2}>
                            {round.question}
                          </Text>

                          {isActionable && (
                            <TouchableOpacity
                              onPress={() => handleRoundPress(round)}
                              activeOpacity={0.85}
                              style={[
                                styles.startRoundBtn,
                                {backgroundColor: colors.primaryStart},
                              ]}>
                              <Text style={styles.startRoundBtnText}>
                                {isFailed
                                  ? t('coach.retryQuestion')
                                  : t('common.start')}
                              </Text>
                              <Icon
                                name="arrow-forward"
                                size={15}
                                color="#FFFFFF"
                              />
                            </TouchableOpacity>
                          )}

                          {isPassed && (
                            <TouchableOpacity
                              onPress={() =>
                                navigation.navigate('InterviewCoachResult', {
                                  journeyId: journey.id,
                                  roundNumber: round.roundNumber,
                                  jobRole: journey.jobRole,
                                })
                              }
                              style={styles.viewFeedbackLink}>
                              <Text
                                style={[
                                  styles.viewFeedbackText,
                                  {color: colors.primaryStart},
                                ]}>
                                {t('common.review')}
                              </Text>
                              <Icon
                                name="arrow-forward"
                                size={13}
                                color={colors.primaryStart}
                              />
                            </TouchableOpacity>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          );
        })()}

        {/* PRACTICE VIEW (Wadhwani Hear & Record layout) */}
        {activeView === 'practice' && selectedRound && (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              {paddingBottom: Math.max(insets.bottom, 20) + 32},
            ]}
            showsVerticalScrollIndicator={false}>
            {/* Hear the question Card */}
            <View
              style={[
                styles.questionCard,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}>
              <View style={styles.hearHeaderRow}>
                <Text
                  style={[styles.hearTitle, {color: colors.textPrimary}]}>
                  {t('coach.hearQuestion')}
                </Text>
                <TouchableOpacity
                  onPress={handlePlayQuestion}
                  disabled={isPlayingAudio}
                  style={[
                    styles.readQuestionBtn,
                    {
                      borderColor: colors.primaryStart,
                      backgroundColor: isPlayingAudio
                        ? colors.accentTint
                        : 'transparent',
                    },
                  ]}
                  activeOpacity={0.8}>
                  {isPlayingAudio ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.primaryStart}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.readQuestionBtnText,
                        {color: colors.primaryStart},
                      ]}>
                      {hasPlayedQuestion
                        ? t('coach.replayAudio')
                        : t('coach.readQuestion')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              <Text
                style={[styles.questionMainText, {color: colors.textPrimary}]}>
                {selectedRound.question}
              </Text>

              {selectedRound.contextHint && (
                <View
                  style={[
                    styles.hintBox,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Icon
                    name="bulb-outline"
                    size={15}
                    color={colors.primaryStart}
                  />
                  <Text
                    style={[styles.hintText, {color: colors.textSecondary}]}>
                    {selectedRound.contextHint}
                  </Text>
                </View>
              )}

              {/* Subtle Waveform Indicator */}
              <View style={styles.waveRow}>
                <TouchableOpacity
                  onPress={handlePlayQuestion}
                  disabled={isPlayingAudio}
                  style={[
                    styles.replayCircleBtn,
                    {backgroundColor: colors.accentTint},
                  ]}>
                  <Icon
                    name={hasPlayedQuestion ? 'refresh' : 'volume-high-outline'}
                    size={16}
                    color={colors.primaryStart}
                  />
                </TouchableOpacity>
                <View style={styles.waveBarsGroup}>
                  {[10, 18, 26, 14, 24, 30, 16, 28, 20, 12, 24, 18, 26, 14, 10].map(
                    (h, i) => (
                      <View
                        key={i}
                        style={[
                          styles.staticWaveBar,
                          {
                            height: h,
                            backgroundColor:
                              isPlayingAudio || hasPlayedQuestion
                                ? colors.primaryStart
                                : colors.borderLight,
                            opacity: isPlayingAudio ? 1 : 0.65,
                          },
                        ]}
                      />
                    ),
                  )}
                </View>
              </View>
            </View>

            {/* Record your answer Card */}
            <View
              style={[
                styles.recordingCard,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}>
              <Text style={[styles.recHeaderTitle, {color: colors.textPrimary}]}>
                {t('coach.recordAnswer')}
              </Text>
              <Text
                style={[styles.recHeaderSub, {color: colors.textSecondary}]}>
                {t('coach.recordSubHint')}
              </Text>

              {/* Horizontal Timer Progress Track */}
              <View style={styles.scrubberWrap}>
                <View style={styles.scrubberTimeRow}>
                  <Text
                    style={[
                      styles.scrubberTimeText,
                      {color: isRecording ? colors.error : colors.textPrimary},
                    ]}>
                    {formatSeconds(recordingSeconds)}
                  </Text>
                  <Text
                    style={[styles.scrubberTimeText, {color: colors.textMuted}]}>
                    02:00
                  </Text>
                </View>
                <View
                  style={[
                    styles.scrubberTrack,
                    {backgroundColor: colors.bgInput},
                  ]}>
                  <View
                    style={[
                      styles.scrubberFill,
                      {
                        width: `${Math.min(100, (recordingSeconds / 120) * 100)}%`,
                        backgroundColor: isRecording
                          ? colors.error
                          : colors.primaryStart,
                      },
                    ]}
                  />
                </View>
              </View>

              {audioPromptToast && (
                <View
                  style={[
                    styles.toastBox,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Icon
                    name="sparkles"
                    size={14}
                    color={colors.primaryStart}
                  />
                  <Text
                    style={[styles.toastText, {color: colors.textPrimary}]}>
                    {audioPromptToast}
                  </Text>
                </View>
              )}

              <View style={styles.recordButtonWrap}>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    {
                      transform: [{scale: pulseAnim}],
                      borderColor: isRecording ? colors.error : 'transparent',
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={
                    isRecording ? handleStopRecording : handleStartRecording
                  }
                  style={[
                    styles.recordButton,
                    {
                      backgroundColor: isRecording
                        ? colors.error
                        : hasPlayedQuestion
                        ? colors.primaryStart
                        : colors.textMuted,
                    },
                  ]}
                  activeOpacity={0.85}>
                  <Icon
                    name={isRecording ? 'stop' : 'mic'}
                    size={28}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>
              </View>

              <Text style={[styles.recordHint, {color: colors.textSecondary}]}>
                {isRecording
                  ? t('common.finish')
                  : hasPlayedQuestion
                  ? t('coach.tapMicAnswer')
                  : t('coach.listenFirstHint')}
              </Text>
            </View>
          </ScrollView>
        )}
      </WadhwaniBackdrop>

      {/* Review & Edit Transcript Modal */}
      <Modal visible={showTranscriptModal} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom, SPACING.lg),
              },
            ]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, {color: colors.textPrimary}]}>
                  {t('coach.reviewEditAnswer')}
                </Text>
                <Text
                  style={[
                    styles.modalSubtitle,
                    {color: colors.textSecondary},
                  ]}>
                  {t('coach.verifyTranscriptHint')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowTranscriptModal(false)}
                hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                <Icon name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {isTranscribing ? (
              <View
                style={[
                  styles.transcribingBanner,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <ActivityIndicator size="small" color={colors.primaryStart} />
                <View style={styles.transcribingCopy}>
                  <Text
                    style={[
                      styles.transcribingTitle,
                      {color: colors.textPrimary},
                    ]}>
                    {t('coach.transcribingTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.transcribingSub,
                      {color: colors.textSecondary},
                    ]}>
                    {t('coach.transcribingSub')}
                  </Text>
                </View>
              </View>
            ) : null}

            {!isTranscribing && !transcriptText.trim() && recordedBase64 ? (
              <View style={styles.retryTranscribeRow}>
                <Text style={[styles.retryHint, {color: colors.textMuted}]}>
                  {t('coach.speechMissingHint')}
                </Text>
                <TouchableOpacity
                  onPress={handleRetryTranscription}
                  style={[
                    styles.retryTranscribeBtn,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}
                  activeOpacity={0.75}>
                  <Icon
                    name="refresh"
                    size={14}
                    color={colors.primaryStart}
                  />
                  <Text
                    style={[
                      styles.retryTranscribeText,
                      {color: colors.primaryStart},
                    ]}>
                    {t('coach.retryTranscribe')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <TextInput
              style={[
                styles.transcriptInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.bgInput,
                  borderColor: colors.border,
                  opacity: isTranscribing ? 0.6 : 1,
                },
              ]}
              editable={!isTranscribing}
              multiline
              value={transcriptText}
              onChangeText={setTranscriptText}
              placeholder={
                isTranscribing
                  ? t('coach.transcribingShort')
                  : t('coach.transcriptPlaceholder')
              }
              placeholderTextColor={colors.textMuted}
            />

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[
                  styles.reRecordBtn,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}
                onPress={handleConfirmRestart}>
                <Text
                  style={[styles.reRecordText, {color: colors.textSecondary}]}>
                  {t('coach.reRecord')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  {
                    backgroundColor:
                      isTranscribing ||
                      isSubmittingAttempt ||
                      !transcriptText.trim()
                        ? colors.textMuted
                        : colors.primaryStart,
                  },
                ]}
                onPress={handleSubmitAttempt}
                disabled={
                  isTranscribing ||
                  isSubmittingAttempt ||
                  !transcriptText.trim()
                }
                activeOpacity={0.85}>
                {isSubmittingAttempt ? (
                  <View style={styles.playInlineRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>{t('coach.grading')}</Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.submitBtnText}>
                      {isTranscribing
                        ? t('coach.transcribingShort')
                        : t('coach.submitGetGraded')}
                    </Text>
                    {!isTranscribing && (
                      <Icon name="checkmark" size={16} color="#FFFFFF" />
                    )}
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Audio Not Detected Modal */}
      <Modal
        visible={showAudioNotDetectedModal}
        transparent
        animationType="fade">
        <View
          style={[styles.promptModalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.promptModal,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View
              style={[
                styles.promptIconCircle,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.errorBorder,
                },
              ]}>
              <Icon name="mic-off-outline" size={28} color={colors.error} />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              {t('coach.audioNotDetected')}
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              {audioNotDetectedReason || t('coach.noClearSpeech')}
            </Text>
            <TouchableOpacity
              style={[
                styles.modalPrimaryBtn,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={handleConfirmRestart}
              activeOpacity={0.85}>
              <Text style={styles.modalPrimaryBtnText}>
                {t('coach.recordAgain')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Drop-off Survey Modal */}
      <Modal visible={showDropOffModal} transparent animationType="fade">
        <View
          style={[styles.promptModalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.promptModal,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View
              style={[
                styles.promptIconCircle,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <Icon
                name="chatbubble-ellipses-outline"
                size={26}
                color={colors.primaryStart}
              />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              {t('coach.leavingBeforeR1')}
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              {t('coach.warmupHint', {role: journey.jobRole})}
            </Text>

            <View style={styles.surveyBtnCol}>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  {backgroundColor: colors.primaryStart},
                ]}
                onPress={() => {
                  setShowDropOffModal(false);
                  if (journey.rounds[0]) handleRoundPress(journey.rounds[0]);
                }}
                activeOpacity={0.85}>
                <Text style={styles.modalPrimaryBtnText}>
                  {t('coach.tryQ1Now')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.surveySecondaryBtn}
                onPress={() => {
                  setShowDropOffModal(false);
                  setAutoResumeSuppressed(true);
                  navigation.goBack();
                }}>
                <Text
                  style={[
                    styles.surveySecondaryText,
                    {color: colors.textMuted},
                  ]}>
                  {t('coach.exitAnyway')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: FONTS.medium,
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
  },
  journeyStatusCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.lg,
  },
  statusHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  statusCopy: {
    flex: 1,
  },
  statusEyebrow: {
    fontSize: 11.5,
    fontFamily: FONTS.medium,
    marginBottom: 2,
  },
  statusTitle: {
    fontSize: 17,
    fontFamily: FONTS.bold,
  },
  progressPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  progressRingCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRingNum: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  progressPillSub: {
    fontFamily: FONTS.regular,
    fontSize: 10,
  },
  progressPillMain: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  skipWarmupBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  skipWarmupText: {
    fontSize: 11.5,
    fontFamily: FONTS.semiBold,
  },
  timelineContainer: {
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  roundNumCol: {
    alignItems: 'center',
    width: 32,
    marginRight: 10,
  },
  nodeCompleted: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  nodeActiveRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  nodeActiveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  nodeMuted: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  timelineConnector: {
    width: 2,
    flex: 1,
    marginTop: 4,
  },
  roundCardOuter: {
    flex: 1,
    paddingBottom: SPACING.md,
  },
  roundRowCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    position: 'relative',
  },
  upNextPill: {
    position: 'absolute',
    top: -10,
    left: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  upNextText: {
    fontSize: 10,
    fontFamily: FONTS.bold,
  },
  roundLevelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  questionTitleText: {
    fontSize: 14.5,
    fontFamily: FONTS.bold,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
  },
  roundQuestionSnippet: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  startRoundBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: RADIUS.full,
    marginTop: 12,
  },
  startRoundBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  viewFeedbackLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 10,
  },
  viewFeedbackText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  questionCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  hearHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm + 4,
  },
  hearTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  readQuestionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm + 2,
    borderWidth: 1,
  },
  readQuestionBtnText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  playInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  questionMainText: {
    fontSize: 16,
    fontFamily: FONTS.bold,
    lineHeight: 23,
    marginBottom: SPACING.md,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 8,
    marginBottom: SPACING.md,
  },
  hintText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.regular,
    lineHeight: 17,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  replayCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveBarsGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 32,
  },
  staticWaveBar: {
    width: 3.5,
    borderRadius: 2,
  },
  recordingCard: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  recHeaderTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  recHeaderSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginTop: 2,
    marginBottom: SPACING.md,
  },
  scrubberWrap: {
    width: '100%',
    marginBottom: SPACING.md + 4,
  },
  scrubberTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  scrubberTimeText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  scrubberTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  scrubberFill: {
    height: '100%',
    borderRadius: 3,
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 6,
    marginBottom: SPACING.md,
  },
  toastText: {
    fontSize: 12,
    fontFamily: FONTS.medium,
  },
  recordButtonWrap: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2.5,
  },
  recordButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  recordHint: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: SPACING.lg,
    maxHeight: '84%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
  },
  modalSubtitle: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    marginTop: 2,
  },
  transcribingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  transcribingCopy: {
    marginLeft: 10,
    flex: 1,
  },
  transcribingTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
  transcribingSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginTop: 2,
    lineHeight: 16,
  },
  retryTranscribeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  retryHint: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
  },
  retryTranscribeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  retryTranscribeText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  transcriptInput: {
    minHeight: 140,
    maxHeight: 220,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    fontSize: 14,
    fontFamily: FONTS.regular,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.lg,
  },
  reRecordBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  reRecordText: {
    fontSize: 13.5,
    fontFamily: FONTS.semiBold,
  },
  submitBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: RADIUS.lg,
    gap: 6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  promptModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  promptModal: {
    width: '100%',
    maxWidth: 340,
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  promptIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  promptModalTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginTop: 4,
    textAlign: 'center',
  },
  promptModalBody: {
    fontSize: 13.5,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    lineHeight: 19,
    marginVertical: SPACING.md,
  },
  modalPrimaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  surveyBtnCol: {
    width: '100%',
    gap: 8,
  },
  surveySecondaryBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  surveySecondaryText: {
    fontSize: 13,
    fontFamily: FONTS.medium,
  },
});

export default InterviewSessionScreen;
