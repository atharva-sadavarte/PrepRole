import React, {useState, useRef, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Animated,
  Alert,
  ActivityIndicator,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import LinearGradient from '../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../lib/theme';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';
import {
  ExperienceLevel,
  InterviewMode,
  DrillTopic,
} from '../types/interview';
import {useLanguage} from '../context/LanguageContext';
import {localizeDrillTopics} from '../i18n/helpers';
import {recordDailyPracticeActivity} from '../services/readinessService';
import {
  checkCameraAvailable,
  requestAudioPermission,
  requestCameraPermission,
  startNativeAudioRecording,
  stopNativeAudioRecording,
  cancelNativeAudioRecording,
  startNativeAudioPlayback,
  stopNativeAudio,
  captureNativeVideo,
  readMediaFileAsBase64,
  getNoAudioSignalHint,
  MediaRecordingResult,
} from '../services/interviewMediaService';
import {analyzeInterviewIntro} from '../services/interviewAiService';
import {saveInterviewSession} from '../services/interviewSessionService';
import type {Session} from '@supabase/supabase-js';

const MAX_DURATION_SECONDS = 90;
const MIN_DURATION_SECONDS = 60;

interface InterviewRecordingScreenProps {
  route: {
    params: {
      experienceLevel: ExperienceLevel;
      recordingMode: InterviewMode;
      targetRole: string;
      drillTopic?: DrillTopic;
      projectContext?: string;
    };
  };
  navigation: any;
  session: Session;
}

export const InterviewRecordingScreen: React.FC<
  InterviewRecordingScreenProps
> = ({route, navigation, session}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {language: appLanguage, t} = useLanguage();
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const analyzingSteps = [
    t('drills.evalStep1'),
    t('drills.evalStep2'),
    t('drills.evalStep3'),
    t('drills.evalStep4'),
    t('drills.evalStep5'),
  ];

  const {
    experienceLevel,
    recordingMode: initialRecordingMode,
    targetRole,
    drillTopic = 'intro',
    projectContext,
  } = route.params;

  const localizedTopics = localizeDrillTopics(t);
  const drillOption =
    localizedTopics.find(d => d.key === drillTopic) || localizedTopics[0];

  const [recordingMode, setRecordingMode] =
    useState<InterviewMode>(initialRecordingMode);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedResult, setRecordedResult] =
    useState<MediaRecordingResult | null>(null);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);

  const timerIntervalRef = useRef<any>(null);
  const playbackTimerRef = useRef<any>(null);
  const secondsElapsedRef = useRef(0);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const waveAnims = useRef([
    new Animated.Value(0.35),
    new Animated.Value(0.7),
    new Animated.Value(0.45),
    new Animated.Value(0.9),
    new Animated.Value(0.55),
    new Animated.Value(0.8),
    new Animated.Value(0.35),
  ]).current;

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

      const barInterval = setInterval(() => {
        waveAnims.forEach(anim => {
          Animated.timing(anim, {
            toValue: Math.random() * 0.7 + 0.3,
            duration: 180,
            useNativeDriver: true,
          }).start();
        });
      }, 200);

      return () => {
        loop?.stop();
        clearInterval(barInterval);
      };
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording, pulseAnim, waveAnims]);

  useEffect(() => {
    let mounted = true;
    if (initialRecordingMode === 'video') {
      checkCameraAvailable().then(available => {
        if (mounted && !available) {
          setRecordingMode('audio');
          Alert.alert(
            t('drills.switchedAudioTitle'),
            t('drills.cameraUnavailableMsg'),
          );
        }
      });
    }

    return () => {
      mounted = false;
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
      if (playbackTimerRef.current) {
        clearTimeout(playbackTimerRef.current);
      }
      stopNativeAudio();
      cancelNativeAudioRecording();
    };
  }, [initialRecordingMode, t]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const getCoachingCue = () => {
    if (!isRecording && !recordedResult) {
      return drillTopic === 'intro'
        ? t('drills.readyPrompt')
        : drillOption.promptHint;
    }
    const cuesByTopic: Record<
      DrillTopic,
      {s1: string; s2Fresher: string; s2Exp: string; s3: string}
    > = {
      intro: {
        s1: t('drills.cueIntroS1'),
        s2Fresher: t('drills.cueIntroS2Fresher'),
        s2Exp: t('drills.cueIntroS2Exp'),
        s3: t('drills.cueIntroS3'),
      },
      project: {
        s1: t('drills.cueProjectS1'),
        s2Fresher: t('drills.cueProjectS2Fresher'),
        s2Exp: t('drills.cueProjectS2Exp'),
        s3: t('drills.cueProjectS3'),
      },
      hr_why_hire: {
        s1: t('drills.cueHrS1'),
        s2Fresher: t('drills.cueHrS2Fresher'),
        s2Exp: t('drills.cueHrS2Exp'),
        s3: t('drills.cueHrS3'),
      },
      salary_negotiation: {
        s1: t('drills.cueSalaryS1'),
        s2Fresher: t('drills.cueSalaryS2Fresher'),
        s2Exp: t('drills.cueSalaryS2Exp'),
        s3: t('drills.cueSalaryS3'),
      },
    };
    const cues = cuesByTopic[drillTopic] || cuesByTopic.intro;
    if (secondsElapsed < 20) {
      return cues.s1;
    }
    if (secondsElapsed < 60) {
      return experienceLevel === 'fresher' ? cues.s2Fresher : cues.s2Exp;
    }
    if (secondsElapsed < 80) {
      return cues.s3;
    }
    return t('drills.cueWrappingUp');
  };

  const handleStopRecording = useCallback(async () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecording(false);

    try {
      const result = await stopNativeAudioRecording(secondsElapsedRef.current);
      setRecordedResult(result);
    } catch (err: any) {
      Alert.alert(
        t('drills.recordingErrorTitle'),
        err?.message || t('drills.finishRecordErr'),
      );
    }
  }, [t]);

  const handleStartAudioRecording = async () => {
    const hasPermission = await requestAudioPermission();
    if (!hasPermission) {
      Alert.alert(
        t('drills.micNeededTitle'),
        t('drills.micIntroNeededMsg'),
      );
      return;
    }

    setRecordedResult(null);
    setSecondsElapsed(0);
    secondsElapsedRef.current = 0;

    const started = await startNativeAudioRecording();
    if (!started) {
      Alert.alert(t('common.error'), t('drills.initRecorderErr'));
      return;
    }

    setIsRecording(true);

    timerIntervalRef.current = setInterval(() => {
      const next = secondsElapsedRef.current + 1;
      secondsElapsedRef.current = next;
      setSecondsElapsed(next);
      if (next >= MAX_DURATION_SECONDS) {
        handleStopRecording();
      }
    }, 1000);
  };

  const handleLaunchVideoRecording = async () => {
    const cameraReady = await checkCameraAvailable();
    if (!cameraReady) {
      Alert.alert(
        t('drills.cameraUnavailableTitle'),
        t('drills.camSwitchPrompt'),
        [
          {text: t('common.cancel'), style: 'cancel'},
          {
            text: t('drills.useAudioStudio'),
            onPress: () => setRecordingMode('audio'),
          },
        ],
      );
      return;
    }

    const hasCamera = await requestCameraPermission();
    const hasAudio = await requestAudioPermission();

    if (!hasCamera || !hasAudio) {
      Alert.alert(
        t('drills.permissionsNeededTitle'),
        t('drills.videoPermMsg'),
      );
      return;
    }

    try {
      const result = await captureNativeVideo(MAX_DURATION_SECONDS);
      setRecordedResult(result);
      setSecondsElapsed(result.durationSeconds || 1);
      secondsElapsedRef.current = result.durationSeconds || 1;
    } catch (err: any) {
      if (err.message === 'USER_CANCELLED') {
        return;
      }
      if (err.message === 'CAMERA_UNAVAILABLE') {
        Alert.alert(
          t('drills.cameraUnavailableTitle'),
          t('drills.noCamMsg'),
          [
            {text: t('common.cancel'), style: 'cancel'},
            {
              text: t('drills.useAudioStudio'),
              onPress: () => setRecordingMode('audio'),
            },
          ],
        );
        return;
      }
      Alert.alert(
        t('drills.videoCaptureTitle'),
        err?.message || t('drills.videoRecordErr'),
      );
    }
  };

  const handleTogglePlayback = async () => {
    if (!recordedResult?.uri) return;

    if (isPlayingAudio) {
      if (playbackTimerRef.current) {
        clearTimeout(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      await stopNativeAudio();
      setIsPlayingAudio(false);
    } else {
      const playback = await startNativeAudioPlayback(recordedResult.uri);
      if (!playback.playing) {
        setIsPlayingAudio(false);
        Alert.alert(
          t('drills.playbackUnavailableTitle'),
          t('drills.playbackUnavailableMsg'),
        );
        return;
      }
      setIsPlayingAudio(true);
      const resetAfterMs =
        playback.durationMs > 0
          ? playback.durationMs + 250
          : Math.max(2000, (recordedResult.durationSeconds || 10) * 1000);
      playbackTimerRef.current = setTimeout(() => {
        setIsPlayingAudio(false);
        playbackTimerRef.current = null;
      }, resetAfterMs);
    }
  };

  const handleRetake = () => {
    if (playbackTimerRef.current) {
      clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    stopNativeAudio();
    setIsPlayingAudio(false);
    setRecordedResult(null);
    setSecondsElapsed(0);
    secondsElapsedRef.current = 0;
  };

  const handleSubmitAnalysis = async () => {
    const duration = recordedResult?.durationSeconds ?? secondsElapsed;
    if (!recordedResult || duration < 15) {
      Alert.alert(
        t('drills.tooShortTitle'),
        t('drills.tooShortMsg'),
      );
      return;
    }

    if (recordedResult.hasAudioSignal === false) {
      Alert.alert(t('drills.audioSilentTitle'), getNoAudioSignalHint());
      return;
    }

    let mediaBase64 = recordedResult.base64;
    if (!mediaBase64 && recordedResult.uri) {
      mediaBase64 = await readMediaFileAsBase64(recordedResult.uri);
    }

    if (!mediaBase64 || mediaBase64.length <= 50) {
      Alert.alert(
        t('drills.recordingMissingTitle'),
        t('drills.noAudioCapturedMsg'),
      );
      return;
    }

    setAnalyzing(true);
    setAnalysisStep(0);

    const stepInterval = setInterval(() => {
      setAnalysisStep(prev => (prev + 1) % analyzingSteps.length);
    }, 2200);

    try {
      const mimeType =
        recordedResult.mimeType ||
        (recordingMode === 'video' ? 'video/mp4' : 'audio/mp4');

      const analysis = await analyzeInterviewIntro({
        experienceLevel,
        recordingMode,
        targetRole,
        durationSeconds: duration,
        mediaBase64,
        mimeType,
        drillTopic,
        projectContext,
        language: appLanguage,
      });

      clearInterval(stepInterval);

      const userId = session?.user?.id || 'guest-user';
      const displayRole =
        drillTopic === 'intro'
          ? targetRole
          : `${targetRole} • ${drillOption.title}`;
      const savedSession = await saveInterviewSession(userId, {
        ...analysis,
        target_role: displayRole,
      });
      await recordDailyPracticeActivity(userId);

      setAnalyzing(false);

      navigation.replace('InterviewResult', {
        analysis: savedSession,
      });
    } catch (error: any) {
      clearInterval(stepInterval);
      setAnalyzing(false);
      Alert.alert(
        t('drills.analysisFailedTitle'),
        error?.message || t('drills.analysisFailedMsg'),
      );
    }
  };

  const handleBack = () => {
    if (isRecording) {
      Alert.alert(
        t('drills.cancelRecordTitle'),
        t('drills.cancelRecordMsg'),
        [
          {text: t('drills.keepRecording'), style: 'cancel'},
          {
            text: t('common.discard'),
            style: 'destructive',
            onPress: () => {
              cancelNativeAudioRecording();
              navigation.goBack();
            },
          },
        ],
      );
    } else {
      navigation.goBack();
    }
  };

  const progressRatio = Math.min(1, secondsElapsed / MAX_DURATION_SECONDS);

  const getTimerColor = () => {
    if (secondsElapsed < MIN_DURATION_SECONDS) return colors.warning;
    if (secondsElapsed <= 85) return colors.success;
    return colors.error;
  };

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={
            drillTopic === 'intro'
              ? targetRole
              : `${drillOption.title} • ${targetRole}`
          }
          subtitle={`${drillOption.badge} • ${
            experienceLevel === 'fresher'
              ? t('drills.fresherShort')
              : t('drills.expShort')
          } • ${
            recordingMode === 'video'
              ? t('drills.videoPitchLabel')
              : t('drills.audioPitchLabel')
          }`}
          onBack={handleBack}
          backIcon="close"
        />

        {/* Studio Body */}
        <View style={styles.body}>
          {/* Timer & Progress Card */}
          <View
            style={[
              styles.timerCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            <View style={styles.timerContainer}>
              <Text style={[styles.timerValue, {color: getTimerColor()}]}>
                {formatTime(secondsElapsed)}
              </Text>
              <Text style={[styles.timerLimit, {color: colors.textMuted}]}>
                / 01:30
              </Text>
            </View>

            <View
              style={[styles.progressTrack, {backgroundColor: colors.bgInput}]}>
              <View
                style={[
                  styles.progressBar,
                  {
                    width: `${progressRatio * 100}%`,
                    backgroundColor: getTimerColor(),
                  },
                ]}
              />
              <View
                style={[
                  styles.targetTick,
                  {
                    left: `${
                      (MIN_DURATION_SECONDS / MAX_DURATION_SECONDS) * 100
                    }%`,
                  },
                ]}>
                <View
                  style={[
                    styles.tickLine,
                    {backgroundColor: colors.primaryStart},
                  ]}
                />
                <Text
                  style={[styles.tickLabel, {color: colors.primaryStart}]}>
                  {t('drills.targetMark')}
                </Text>
              </View>
            </View>
          </View>

          {/* Prompt Cue Box */}
          <View
            style={[
              styles.cueBox,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <View style={styles.cueHeader}>
              <Icon name="bulb-outline" size={15} color={colors.accent} />
              <Text style={[styles.cueLabel, {color: colors.accent}]}>
                {t('drills.liveCueLabel')}
              </Text>
            </View>
            <Text style={[styles.cueText, {color: colors.textPrimary}]}>
              {getCoachingCue()}
            </Text>
          </View>

          {/* Recording Stage */}
          <View style={styles.centerInteraction}>
            {recordingMode === 'video' ? (
              recordedResult ? (
                <View
                  style={[
                    styles.videoPreviewCard,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.successBorder,
                    },
                  ]}>
                  <View
                    style={[
                      styles.videoIconCircle,
                      {backgroundColor: colors.successSoft},
                    ]}>
                    <Icon name="videocam" size={34} color={colors.success} />
                  </View>
                  <Text
                    style={[
                      styles.previewReadyTitle,
                      {color: colors.textPrimary},
                    ]}>
                    {t('drills.videoCapturedTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.previewReadyDesc,
                      {color: colors.textSecondary},
                    ]}>
                    {t('drills.durationLabel', {
                      sec: recordedResult.durationSeconds,
                    })}
                    {recordedResult.durationSeconds >= MIN_DURATION_SECONDS
                      ? ` ${t('drills.optimalAchieved')}`
                      : ` ${t('drills.under1Min')}`}
                  </Text>
                </View>
              ) : (
                <View style={styles.videoReadyBox}>
                  <TouchableOpacity
                    style={styles.cameraLaunchBtn}
                    activeOpacity={0.88}
                    onPress={handleLaunchVideoRecording}>
                    <LinearGradient
                      colors={[colors.primaryStart, colors.primaryEnd]}
                      style={styles.cameraLaunchGradient}
                      start={{x: 0, y: 0}}
                      end={{x: 1, y: 1}}>
                      <Icon name="videocam" size={40} color="#FFFFFF" />
                      <Text style={styles.cameraLaunchText}>
                        {t('drills.openCameraBtn')}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                  <Text
                    style={[
                      styles.cameraHint,
                      {color: colors.textSecondary},
                    ]}>
                    {t('drills.cameraHint')}
                  </Text>
                </View>
              )
            ) : (
              <View style={styles.audioModeContainer}>
                {isRecording && (
                  <View style={styles.waveformContainer}>
                    {waveAnims.map((anim, idx) => (
                      <Animated.View
                        key={idx}
                        style={[
                          styles.waveBar,
                          {
                            backgroundColor: colors.primaryStart,
                            transform: [{scaleY: anim}],
                          },
                        ]}
                      />
                    ))}
                  </View>
                )}

                <View style={styles.micButtonWrap}>
                  {isRecording && (
                    <Animated.View
                      style={[
                        styles.pulseRing,
                        {
                          borderColor: colors.error,
                          transform: [{scale: pulseAnim}],
                        },
                      ]}
                    />
                  )}

                  <TouchableOpacity
                    style={[
                      styles.micMainBtn,
                      {
                        backgroundColor: isRecording
                          ? colors.error
                          : colors.primaryStart,
                      },
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      if (isRecording) {
                        handleStopRecording();
                      } else {
                        handleStartAudioRecording();
                      }
                    }}>
                    <Icon
                      name={isRecording ? 'stop' : 'mic'}
                      size={34}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                </View>

                <Text
                  style={[
                    styles.micStatusText,
                    {
                      color: isRecording
                        ? colors.primaryStart
                        : colors.textPrimary,
                    },
                  ]}>
                  {isRecording
                    ? t('drills.recordingFinishBtn')
                    : recordedResult
                    ? t('drills.recordingCompletedToast')
                    : t('drills.tapMicBtn')}
                </Text>

                {recordedResult && !isRecording && (
                  <TouchableOpacity
                    style={[
                      styles.playbackBtn,
                      {
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                      },
                    ]}
                    activeOpacity={0.75}
                    onPress={handleTogglePlayback}>
                    <Icon
                      name={isPlayingAudio ? 'pause' : 'play'}
                      size={16}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.playbackBtnText,
                        {color: colors.textPrimary},
                      ]}>
                      {isPlayingAudio
                        ? t('drills.pausePlayback')
                        : t('drills.listenTake')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </View>

        {/* Footer */}
        <View
          style={[
            styles.footer,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: colors.bgDark,
              borderTopColor: colors.border,
            },
          ]}>
          {recordedResult ? (
            <View style={styles.reviewActionsRow}>
              <TouchableOpacity
                style={[
                  styles.retakeBtn,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                  },
                ]}
                activeOpacity={0.8}
                onPress={handleRetake}>
                <Icon name="refresh" size={17} color={colors.textSecondary} />
                <Text style={[styles.retakeText, {color: colors.textPrimary}]}>
                  {t('drills.retake')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.submitBtn}
                activeOpacity={0.88}
                onPress={handleSubmitAnalysis}>
                <LinearGradient
                  colors={[colors.primaryStart, colors.primaryEnd]}
                  style={styles.submitBtnGradient}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}>
                  <Icon name="sparkles" size={17} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>
                    {t('drills.analyzeBtn')}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : isRecording ? (
            <TouchableOpacity
              style={[styles.stopBottomBtn, {backgroundColor: colors.error}]}
              activeOpacity={0.88}
              onPress={handleStopRecording}>
              <Icon name="stop-circle" size={21} color="#FFFFFF" />
              <Text style={styles.stopBottomBtnText}>
                {t('drills.finishReviewBtn')}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.hintFooter}>
              <Text
                style={[styles.hintFooterText, {color: colors.textSecondary}]}>
                {t('drills.targetHint')}
              </Text>
            </View>
          )}
        </View>

        {analyzing && (
          <View
            style={[styles.analyzingOverlay, {backgroundColor: colors.overlay}]}>
            <View
              style={[
                styles.analyzingCard,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                },
              ]}>
              <ActivityIndicator
                size="large"
                color={colors.primaryStart}
                style={styles.analyzingSpinnerWrap}
              />
              <Text
                style={[styles.analyzingTitle, {color: colors.textPrimary}]}>
                {t('drills.evaluatingTitle')}
              </Text>
              <Text
                style={[
                  styles.analyzingStepText,
                  {color: colors.textSecondary},
                ]}>
                {analyzingSteps[analysisStep]}
              </Text>
              <View
                style={[
                  styles.analyzingProgressTrack,
                  {backgroundColor: colors.bgInput},
                ]}>
                <View
                  style={[
                    styles.analyzingProgressBar,
                    {
                      width: `${
                        ((analysisStep + 1) / analyzingSteps.length) * 100
                      }%`,
                      backgroundColor: colors.primaryStart,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        )}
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
  body: {
    flex: 1,
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
    alignItems: 'center',
  },
  timerCard: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md + 2,
    paddingBottom: SPACING.lg + 4,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: SPACING.sm + 4,
  },
  timerValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 42,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  timerLimit: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    marginLeft: 6,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'visible',
    position: 'relative',
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  targetTick: {
    position: 'absolute',
    top: -3,
    alignItems: 'center',
    transform: [{translateX: -24}],
  },
  tickLine: {
    width: 2,
    height: 14,
    borderRadius: 1,
  },
  tickLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 10,
    marginTop: 3,
  },
  cueBox: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  cueLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
  },
  cueText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    lineHeight: 19,
  },
  centerInteraction: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoReadyBox: {
    width: '100%',
    alignItems: 'center',
  },
  cameraLaunchBtn: {
    width: '100%',
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  cameraLaunchGradient: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  cameraLaunchText: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  cameraHint: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: SPACING.md,
  },
  videoPreviewCard: {
    width: '100%',
    padding: SPACING.lg,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  videoIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  previewReadyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    marginBottom: 4,
  },
  previewReadyDesc: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  audioModeContainer: {
    alignItems: 'center',
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    marginBottom: SPACING.md,
  },
  waveBar: {
    width: 6,
    height: 36,
    borderRadius: 3,
  },
  micButtonWrap: {
    width: 106,
    height: 106,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pulseRing: {
    position: 'absolute',
    width: 106,
    height: 106,
    borderRadius: 53,
    borderWidth: 2,
  },
  micMainBtn: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micStatusText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    marginBottom: 12,
  },
  playbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    marginTop: 4,
  },
  playbackBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  footer: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reviewActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  retakeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  retakeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  submitBtn: {
    flex: 2,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  submitBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
  },
  submitBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  stopBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: RADIUS.lg,
  },
  stopBottomBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  hintFooter: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  hintFooterText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  analyzingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  analyzingCard: {
    width: '100%',
    maxWidth: 340,
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  analyzingSpinnerWrap: {
    marginBottom: 16,
  },
  analyzingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    marginBottom: 6,
  },
  analyzingStepText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    textAlign: 'center',
    minHeight: 38,
    marginBottom: 16,
  },
  analyzingProgressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  analyzingProgressBar: {
    height: '100%',
    borderRadius: 3,
  },
});

export default InterviewRecordingScreen;
