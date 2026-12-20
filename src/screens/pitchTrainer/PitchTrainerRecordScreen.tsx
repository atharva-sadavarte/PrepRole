import React, {useState, useRef, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Animated,
  Alert,
  Modal,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import StepProgressBar from '../../components/StepProgressBar';
import Icon from '../../components/Icon';
import type {Session} from '@supabase/supabase-js';
import {
  PitchNotes,
  MIN_PITCH_DURATION_SECONDS,
  MAX_PITCH_DURATION_SECONDS,
} from '../../types/pitchTrainer';
import {useLanguage} from '../../context/LanguageContext';
import {localizePitchSections} from '../../i18n/helpers';
import {updatePitch} from '../../services/pitchTrainerService';
import {recordDailyPracticeActivity} from '../../services/readinessService';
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
} from '../../services/interviewMediaService';
import {
  transcribeUserAudioWithGemini,
  isValidSpokenSpeech,
} from '../../services/interviewCoachService';

interface PitchTrainerRecordScreenProps {
  route: {
    params: {
      pitchId: string;
      jobRole: string;
      notes: PitchNotes;
      language: string;
    };
  };
  navigation: any;
  session: Session;
}

export const PitchTrainerRecordScreen: React.FC<
  PitchTrainerRecordScreenProps
> = ({route, navigation, session}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const localizedSections = localizePitchSections(t);
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const userId = session?.user?.id || 'guest_user';
  const {pitchId, jobRole, notes, language} = route.params;

  const [recordingMode, setRecordingMode] = useState<'video' | 'audio'>(
    'video',
  );
  const [isRecording, setIsRecording] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedBase64, setRecordedBase64] = useState<string | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<
    'audio/mp4' | 'video/mp4'
  >('audio/mp4');
  const [transcript, setTranscript] = useState('');
  const [activeToast, setActiveToast] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const secondsElapsedRef = useRef(0);
  const [showNotesDrawer, setShowNotesDrawer] = useState(true);

  const [showAudioNotDetectedModal, setShowAudioNotDetectedModal] =
    useState(false);
  const [audioNotDetectedReason, setAudioNotDetectedReason] = useState<
    string | null
  >(null);
  const [showRestartModal, setShowRestartModal] = useState(false);
  const [showLeaveGuardModal, setShowLeaveGuardModal] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const timerRef = useRef<any>(null);
  const previewTimerRef = useRef<any>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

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
    let mounted = true;
    checkCameraAvailable().then(available => {
      if (mounted && !available) {
        setRecordingMode('audio');
      }
    });

    return () => {
      mounted = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
      stopNativeAudio();
      cancelNativeAudioRecording();
    };
  }, []);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const resetCaptureState = useCallback(() => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    setIsPlayingPreview(false);
    setSecondsElapsed(0);
    secondsElapsedRef.current = 0;
    setRecordedUri(null);
    setRecordedBase64(null);
    setTranscript('');
    setActiveToast(null);
  }, []);

  const finalizeRecordedTake = useCallback(
    async (result: MediaRecordingResult) => {
      if (result.durationSeconds < MIN_PITCH_DURATION_SECONDS) {
        resetCaptureState();
        Alert.alert(
          t('drills.tooShortTitle'),
          t('pitch.tooShortDoneMsg', {sec: MIN_PITCH_DURATION_SECONDS}),
        );
        return;
      }

      setRecordedUri(result.uri);
      setRecordedMimeType(result.mimeType);
      setSecondsElapsed(result.durationSeconds);
      secondsElapsedRef.current = result.durationSeconds;
      setIsTranscribing(true);

      let b64 = result.base64;
      if (!b64 && result.uri) {
        b64 = await readMediaFileAsBase64(result.uri);
      }

      if (!b64 || b64.length <= 50) {
        setIsTranscribing(false);
        resetCaptureState();
        setAudioNotDetectedReason(getNoAudioSignalHint());
        setShowAudioNotDetectedModal(true);
        return;
      }

      if (result.hasAudioSignal === false) {
        setIsTranscribing(false);
        resetCaptureState();
        setAudioNotDetectedReason(getNoAudioSignalHint());
        setShowAudioNotDetectedModal(true);
        return;
      }

      setRecordedBase64(b64);

      try {
        const transcribed = await transcribeUserAudioWithGemini(
          b64,
          language || 'en-US',
          result.mimeType,
        );
        if (isValidSpokenSpeech(transcribed)) {
          setAudioNotDetectedReason(null);
          setTranscript(transcribed.trim());
        } else {
          resetCaptureState();
          setAudioNotDetectedReason(null);
          setShowAudioNotDetectedModal(true);
        }
      } catch (err) {
        console.warn('Pitch speech transcription error:', err);
        setTranscript('');
        setActiveToast(t('pitch.voiceFallbackToast'));
      } finally {
        setIsTranscribing(false);
      }
    },
    [language, resetCaptureState, t],
  );

  const handleToggleMode = async () => {
    if (isRecording || isTranscribing) return;
    if (recordingMode === 'audio') {
      const cameraReady = await checkCameraAvailable();
      if (!cameraReady) {
        Alert.alert(
          t('drills.cameraUnavailableTitle'),
          t('pitch.noCamSwitchMsg'),
        );
        return;
      }
      const hasCam = await requestCameraPermission();
      const hasMic = await requestAudioPermission();
      if (hasCam && hasMic) {
        setRecordingMode('video');
      } else {
        Alert.alert(
          t('pitch.camPermDeniedTitle'),
          t('pitch.camPermStudioMsg'),
        );
      }
    } else {
      setRecordingMode('audio');
    }
  };

  const handleStopRecordingInternal = useCallback(
    async (elapsedOverride?: number) => {
      const elapsed = elapsedOverride ?? secondsElapsedRef.current;

      if (elapsed < MIN_PITCH_DURATION_SECONDS) {
        Alert.alert(
          t('drills.tooShortTitle'),
          t('pitch.tooShortLiveMsg', {sec: MIN_PITCH_DURATION_SECONDS}),
        );
        return;
      }

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsRecording(false);
      setActiveToast(null);

      try {
        const result = await stopNativeAudioRecording(elapsed);
        await finalizeRecordedTake(result);
      } catch (err: any) {
        setIsTranscribing(false);
        Alert.alert(
          t('pitch.recordingErrorTitle'),
          err?.message || t('pitch.finalizeAudioErr'),
        );
      }
    },
    [finalizeRecordedTake, t],
  );

  const handleStopRecording = () =>
    handleStopRecordingInternal(secondsElapsedRef.current);

  const handleStartRecording = async () => {
    const hasMic = await requestAudioPermission();
    if (!hasMic) {
      Alert.alert(
        t('pitch.micRequiredTitle'),
        t('pitch.micRequiredMsg'),
      );
      return;
    }

    if (recordingMode === 'video') {
      const cameraReady = await checkCameraAvailable();
      if (!cameraReady) {
        Alert.alert(
          t('drills.cameraUnavailableTitle'),
          t('pitch.camUnavailSwitchMsg'),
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

      const hasCam = await requestCameraPermission();
      if (!hasCam) {
        Alert.alert(
          t('pitch.camPermDeniedTitle'),
          t('pitch.camPermDeniedMsg'),
        );
        return;
      }

      try {
        const videoRes = await captureNativeVideo(MAX_PITCH_DURATION_SECONDS);
        await finalizeRecordedTake(videoRes);
      } catch (err: any) {
        if (err?.message === 'USER_CANCELLED') {
          return;
        }
        if (err?.message === 'CAMERA_UNAVAILABLE') {
          Alert.alert(
            t('drills.cameraUnavailableTitle'),
            t('pitch.noCamSwitchLiveMsg'),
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
          t('pitch.videoErrTitle'),
          err?.message || t('pitch.videoErrMsg'),
        );
      }
      return;
    }

    const ok = await startNativeAudioRecording();
    if (!ok) {
      Alert.alert(t('common.error'), t('pitch.initAudioErr'));
      return;
    }

    resetCaptureState();
    setIsRecording(true);
    setIsTranscribing(false);

    timerRef.current = setInterval(() => {
      const next = secondsElapsedRef.current + 1;
      secondsElapsedRef.current = next;
      setSecondsElapsed(next);

      if (next === 10) {
        setActiveToast(t('pitch.strongOpening'));
      } else if (next === 105) {
        setActiveToast(t('pitch.greatMomentum'));
      } else if (next === 165) {
        setActiveToast(t('pitch.final15Sec'));
      } else if (next >= MAX_PITCH_DURATION_SECONDS) {
        handleStopRecordingInternal(next);
      }
    }, 1000);
  };

  const handleConfirmRestart = async () => {
    setShowRestartModal(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    resetCaptureState();
    await stopNativeAudio();
    await cancelNativeAudioRecording();
  };

  const handleTogglePreviewAudio = async () => {
    if (!recordedUri) return;
    if (isPlayingPreview) {
      if (previewTimerRef.current) {
        clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      await stopNativeAudio();
      setIsPlayingPreview(false);
    } else {
      const playback = await startNativeAudioPlayback(recordedUri);
      if (!playback.playing) {
        Alert.alert(
          t('pitch.playbackErrTitle'),
          t('pitch.playbackErrMsg'),
        );
        return;
      }
      setIsPlayingPreview(true);
      const resetAfterMs =
        playback.durationMs > 0
          ? playback.durationMs + 250
          : Math.max(2000, secondsElapsed * 1000);
      previewTimerRef.current = setTimeout(() => {
        setIsPlayingPreview(false);
        previewTimerRef.current = null;
      }, resetAfterMs);
    }
  };

  const handleRetryTranscription = async () => {
    if (!recordedBase64 || isTranscribing) return;
    setIsTranscribing(true);
    setActiveToast(null);
    try {
      const transcribed = await transcribeUserAudioWithGemini(
        recordedBase64,
        language || 'en-US',
        recordedMimeType,
      );
      if (isValidSpokenSpeech(transcribed)) {
        setTranscript(transcribed.trim());
        setAudioNotDetectedReason(null);
      } else {
        setShowAudioNotDetectedModal(true);
      }
    } catch {
      setActiveToast(t('pitch.offlineTranscriptToast'));
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAnalyzePitch = async () => {
    const hasTranscript = transcript.trim().length > 0;
    const hasMedia =
      Boolean(recordedBase64) && (recordedBase64?.length || 0) > 50;

    if (!hasTranscript && !hasMedia) {
      setShowAudioNotDetectedModal(true);
      return;
    }

    try {
      await updatePitch(userId, pitchId, {
        status: 'submitted',
        jobRole,
        notes,
        language,
        transcript: transcript.trim(),
        durationSeconds: secondsElapsed || 15,
        recordingMode,
        audioUri: recordedUri || undefined,
      });
      recordDailyPracticeActivity(userId);

      navigation.navigate('PitchTrainerFeedback', {
        pitchId,
        jobRole,
        mediaBase64: recordedBase64 || undefined,
        mediaMimeType: recordedMimeType,
      });
    } catch {
      Alert.alert(t('pitch.submitErrTitle'), t('pitch.submitErrMsg'));
    }
  };

  const modeToggleButton = (
    <TouchableOpacity
      onPress={handleToggleMode}
      disabled={isRecording}
      style={[
        styles.modeToggleBtn,
        {backgroundColor: colors.bgCard, borderColor: colors.border},
      ]}
      activeOpacity={0.75}>
      <Icon
        name={recordingMode === 'video' ? 'videocam-outline' : 'mic-outline'}
        size={15}
        color={colors.primaryStart}
      />
      <Text style={[styles.modeToggleText, {color: colors.textPrimary}]}>
        {language.split('-')[0].toUpperCase()}
      </Text>
    </TouchableOpacity>
  );

  const progressRatio = Math.min(1, secondsElapsed / MAX_PITCH_DURATION_SECONDS);

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('pitch.createHeader')}
          subtitle={t('pitch.audioStudioSuffix', {
            mode:
              recordingMode === 'video' ? t('common.video') : t('common.audio'),
          })}
          onBack={() => setShowLeaveGuardModal(true)}
          rightSlot={modeToggleButton}
          bottomSlot={
            <StepProgressBar
              steps={[
                {label: t('pitch.stepNotes'), status: 'done'},
                {label: t('pitch.stepRecord'), status: 'active'},
                {label: t('pitch.stepFeedback'), status: 'pending'},
              ]}
            />
          }
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom, 16) + SPACING.xl},
          ]}
          showsVerticalScrollIndicator={false}>
          {/* Soft-tinted Pitch Guidelines Banner (Wadhwani ss_4 style) */}
          <View
            style={[
              styles.tipsBanner,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <Icon name="bulb-outline" size={18} color={colors.primaryStart} />
            <View style={styles.tipsBulletCol}>
              <Text style={[styles.tipBullet, {color: colors.textPrimary}]}>
                {t('pitch.ruleUnder2Min')}
              </Text>
              <Text style={[styles.tipBullet, {color: colors.textPrimary}]}>
                {t('pitch.ruleMin15Sec')}
              </Text>
              <Text style={[styles.tipBullet, {color: colors.textPrimary}]}>
                {t('pitch.ruleMax3Min')}
              </Text>
            </View>
          </View>

          {/* Record Your Personal Pitch Card (Wadhwani ss_4 style) */}
          <View
            style={[
              styles.recordCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: isRecording
                  ? colors.errorBorder
                  : cardBorder,
              },
            ]}>
            <View style={styles.recordCardHeader}>
              <Text style={[styles.recordCardTitle, {color: colors.textPrimary}]}>
                {t('pitch.recordYourPitch')}
              </Text>
              <TouchableOpacity
                onPress={handleToggleMode}
                disabled={isRecording}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon
                  name={recordingMode === 'video' ? 'videocam-outline' : 'mic-outline'}
                  size={13}
                  color={colors.primaryStart}
                />
                <Text style={[styles.modeChipText, {color: colors.primaryStart}]}>
                  {recordingMode === 'video'
                    ? t('common.video')
                    : t('common.audio')}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.studioStageRow}>
              <View
                style={[
                  styles.stageThumb,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: isRecording
                      ? colors.errorBorder
                      : colors.border,
                  },
                ]}>
                <Animated.View
                  style={[
                    styles.thumbPulse,
                    {
                      transform: [{scale: isRecording ? pulseAnim : 1}],
                    },
                  ]}>
                  <Icon
                    name={
                      recordingMode === 'video'
                        ? recordedUri
                          ? 'videocam'
                          : 'videocam-outline'
                        : isRecording
                        ? 'mic'
                        : 'mic-outline'
                    }
                    size={28}
                    color={
                      isRecording
                        ? colors.error
                        : recordedUri
                        ? colors.success
                        : colors.primaryStart
                    }
                  />
                </Animated.View>
                <Text style={[styles.thumbLabel, {color: colors.textSecondary}]}>
                  {isRecording
                    ? t('pitch.recording')
                    : recordedUri
                    ? t('pitch.captured')
                    : t('pitch.ready')}
                </Text>
              </View>

              <View style={styles.scrubberCol}>
                <View style={styles.scrubberLabels}>
                  <Text
                    style={[
                      styles.timeLabel,
                      {color: isRecording ? colors.error : colors.textPrimary},
                    ]}>
                    {formatTime(secondsElapsed)}
                  </Text>
                  <Text style={[styles.timeLabel, {color: colors.textMuted}]}>
                    03:00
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
                        width: `${progressRatio * 100}%`,
                        backgroundColor: isRecording
                          ? colors.error
                          : colors.primaryStart,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.optimalTick,
                      {left: `${(120 / MAX_PITCH_DURATION_SECONDS) * 100}%`},
                    ]}>
                    <View
                      style={[
                        styles.optimalTickLine,
                        {backgroundColor: colors.error},
                      ]}
                    />
                  </View>
                </View>

                <Text style={[styles.optimalText, {color: colors.textMuted}]}>
                  {t('pitch.targetMark')}
                </Text>
              </View>
            </View>

            {activeToast && (
              <View
                style={[
                  styles.toastInline,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon name="sparkles" size={13} color={colors.primaryStart} />
                <Text style={[styles.toastInlineText, {color: colors.textPrimary}]}>
                  {activeToast}
                </Text>
              </View>
            )}

            {/* Side-by-side Action Buttons */}
            {!recordedUri && !isTranscribing ? (
              <View style={styles.actionPillRow}>
                <TouchableOpacity
                  onPress={
                    isRecording ? handleStopRecording : handleStartRecording
                  }
                  style={[
                    styles.actionPillPrimaryOutline,
                    {
                      borderColor: isRecording
                        ? colors.error
                        : colors.primaryStart,
                      backgroundColor: isRecording
                        ? colors.errorSoft
                        : 'transparent',
                    },
                  ]}
                  activeOpacity={0.85}>
                  <Icon
                    name={
                      isRecording
                        ? 'stop'
                        : recordingMode === 'video'
                        ? 'videocam-outline'
                        : 'mic-outline'
                    }
                    size={17}
                    color={isRecording ? colors.error : colors.primaryStart}
                  />
                  <Text
                    style={[
                      styles.actionPillText,
                      {
                        color: isRecording
                          ? colors.error
                          : colors.primaryStart,
                      },
                    ]}>
                    {isRecording ? t('common.finish') : t('pitch.record')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowRestartModal(true)}
                  disabled={!isRecording && secondsElapsed === 0}
                  style={[
                    styles.actionPillMuted,
                    {
                      borderColor: colors.border,
                      opacity: !isRecording && secondsElapsed === 0 ? 0.5 : 1,
                    },
                  ]}
                  activeOpacity={0.8}>
                  <Icon name="refresh" size={16} color={colors.textSecondary} />
                  <Text
                    style={[
                      styles.actionPillText,
                      {color: colors.textSecondary},
                    ]}>
                    {t('pitch.restart')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.capturedActionsBlock}>
                <View style={styles.actionPillRow}>
                  <TouchableOpacity
                    onPress={handleTogglePreviewAudio}
                    disabled={isTranscribing}
                    style={[
                      styles.actionPillMuted,
                      {borderColor: colors.border},
                    ]}>
                    <Icon
                      name={isPlayingPreview ? 'pause' : 'play'}
                      size={15}
                      color={colors.textPrimary}
                    />
                    <Text
                      style={[
                        styles.actionPillText,
                        {color: colors.textPrimary},
                      ]}>
                      {isPlayingPreview ? t('common.pause') : t('common.preview')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setShowRestartModal(true)}
                    disabled={isTranscribing}
                    style={[
                      styles.actionPillMuted,
                      {borderColor: colors.border},
                    ]}>
                    <Icon name="refresh" size={15} color={colors.error} />
                    <Text
                      style={[styles.actionPillText, {color: colors.error}]}>
                      {t('pitch.restart')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {!isTranscribing &&
                  !transcript.trim() &&
                  Boolean(recordedBase64) && (
                    <TouchableOpacity
                      onPress={handleRetryTranscription}
                      activeOpacity={0.8}
                      style={[
                        styles.retrySttPill,
                        {
                          backgroundColor: colors.accentTint,
                          borderColor: colors.accentBorder,
                        },
                      ]}>
                      <Icon
                        name="refresh-outline"
                        size={14}
                        color={colors.primaryStart}
                      />
                      <Text
                        style={[
                          styles.retrySttText,
                          {color: colors.primaryStart},
                        ]}>
                        {t('pitch.retryTranscript')}
                      </Text>
                    </TouchableOpacity>
                  )}

                {!isTranscribing && transcript.trim().length > 0 && (
                  <View
                    style={[
                      styles.transcriptPreviewBox,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.transcriptPreviewLabel,
                        {color: colors.textMuted},
                      ]}>
                      {t('pitch.spokenTranscript')}
                    </Text>
                    <Text
                      style={[
                        styles.transcriptPreviewText,
                        {color: colors.textSecondary},
                      ]}
                      numberOfLines={3}>
                      {transcript}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.analyzeSubmitBtn,
                    {
                      backgroundColor: isTranscribing
                        ? colors.textMuted
                        : colors.primaryStart,
                    },
                  ]}
                  onPress={handleAnalyzePitch}
                  disabled={isTranscribing}
                  activeOpacity={0.88}>
                  {isTranscribing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Icon name="sparkles" size={17} color="#FFFFFF" />
                  )}
                  <Text style={styles.analyzeSubmitText}>
                    {isTranscribing
                      ? t('pitch.processingAudio')
                      : t('pitch.analyseMyPitch')}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Pitch Outline Card (Wadhwani ss_4 style) */}
          <View
            style={[
              styles.outlineCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            <View style={styles.outlineHeaderRow}>
              <View style={styles.outlineTitleLeft}>
                <Icon
                  name="documents-outline"
                  size={18}
                  color={colors.primaryStart}
                />
                <Text style={[styles.outlineTitle, {color: colors.textPrimary}]}>
                  {t('pitch.pitchOutline')}
                </Text>
              </View>
              <View
                style={[
                  styles.roleBadgePill,
                  {backgroundColor: colors.accentTint},
                ]}>
                <Text
                  style={[styles.roleBadgeText, {color: colors.primaryStart}]}
                  numberOfLines={1}>
                  {jobRole}
                </Text>
              </View>
            </View>

            <View style={styles.outlineSubRow}>
              <Text
                style={[styles.outlineSub, {color: colors.textSecondary}]}>
                {t('pitch.talkAboutPoints')}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('PitchTrainerCreate', {
                    language,
                    initialJobRole: jobRole,
                    initialNotes: notes,
                    existingPitchId: pitchId,
                  })
                }>
                <Text
                  style={[styles.editNotesLink, {color: colors.primaryStart}]}>
                  {t('pitch.editNotes')}
                </Text>
              </TouchableOpacity>
            </View>

            {showNotesDrawer ? (
              <View style={styles.outlineSectionsList}>
                {localizedSections.map((s, idx) => {
                  const val = notes[s.key]?.trim();
                  return (
                    <View key={s.key} style={styles.outlineItem}>
                      <Text
                        style={[
                          styles.outlineItemTitle,
                          {color: colors.textPrimary},
                        ]}>
                        {idx + 1}. {s.title}
                      </Text>
                      <Text
                        style={[
                          styles.outlineItemBody,
                          {color: colors.textSecondary},
                        ]}>
                        {val || s.promptGuidance}
                      </Text>
                    </View>
                  );
                })}
                <TouchableOpacity
                  onPress={() => setShowNotesDrawer(false)}
                  style={styles.collapseOutlineBtn}>
                  <Text
                    style={[
                      styles.collapseOutlineText,
                      {color: colors.textMuted},
                    ]}>
                    {t('pitch.hideOutline')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setShowNotesDrawer(true)}
                style={[
                  styles.expandOutlineBtn,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.expandOutlineText,
                    {color: colors.primaryStart},
                  ]}>
                  {t('pitch.showOutline')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </WadhwaniBackdrop>

      {/* Audio Not Detected Modal */}
      <Modal
        visible={showAudioNotDetectedModal}
        transparent
        animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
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
              {audioNotDetectedReason || t('pitch.clearSpeechError')}
            </Text>
            <TouchableOpacity
              style={[
                styles.modalPrimaryBtnFull,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={() => {
                setShowAudioNotDetectedModal(false);
                handleConfirmRestart();
              }}>
              <Text style={styles.modalPrimaryBtnText}>
                {t('coach.recordAgain')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Restart Confirmation Modal */}
      <Modal visible={showRestartModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.promptModal,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View
              style={[
                styles.promptIconCircle,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <Icon
                name="refresh-circle-outline"
                size={28}
                color={colors.warning}
              />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.discardTakeTitle')}
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              {t('pitch.discardTakeMsg')}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecondaryBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={() => setShowRestartModal(false)}>
                <Text
                  style={[
                    styles.modalSecondaryBtnText,
                    {color: colors.textSecondary},
                  ]}>
                  {t('pitch.keepTake')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  {backgroundColor: colors.error},
                ]}
                onPress={handleConfirmRestart}>
                <Text style={styles.modalPrimaryBtnText}>
                  {t('common.discard')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Leave Guard Modal */}
      <Modal visible={showLeaveGuardModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.promptModal,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View
              style={[
                styles.promptIconCircle,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <Icon name="save-outline" size={26} color={colors.warning} />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.leaveStudioTitle')}
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              {t('pitch.leaveStudioMsg')}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecondaryBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={() => setShowLeaveGuardModal(false)}>
                <Text
                  style={[
                    styles.modalSecondaryBtnText,
                    {color: colors.textSecondary},
                  ]}>
                  {t('common.stay')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  {backgroundColor: colors.primaryStart},
                ]}
                onPress={() => {
                  setShowLeaveGuardModal(false);
                  navigation.goBack();
                }}>
                <Text style={styles.modalPrimaryBtnText}>
                  {t('pitch.exitStudio')}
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
  gradient: {
    flex: 1,
  },
  modeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  modeToggleText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md,
  },
  tipsBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  tipsBulletCol: {
    flex: 1,
    gap: 3,
  },
  tipBullet: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  recordCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md + 2,
    marginBottom: SPACING.md,
  },
  recordCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    gap: 8,
  },
  recordCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    flex: 1,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  modeChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  studioStageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  stageThumb: {
    width: 82,
    height: 82,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  thumbPulse: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
  },
  scrubberCol: {
    flex: 1,
  },
  scrubberLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  timeLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  scrubberTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'visible',
    position: 'relative',
  },
  scrubberFill: {
    height: '100%',
    borderRadius: 3,
  },
  optimalTick: {
    position: 'absolute',
    top: -4,
  },
  optimalTickLine: {
    width: 2,
    height: 14,
    borderRadius: 1,
  },
  optimalText: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    marginTop: 7,
  },
  toastInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  toastInlineText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  actionPillRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionPillPrimaryOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
  },
  actionPillMuted: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  actionPillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  capturedActionsBlock: {
    gap: 10,
  },
  retrySttPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  retrySttText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  transcriptPreviewBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.xs + 4,
    gap: 3,
  },
  transcriptPreviewLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  transcriptPreviewText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 17,
  },
  analyzeSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: RADIUS.full,
    gap: 8,
  },
  analyzeSubmitText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: FONTS.bold,
  },
  outlineCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md + 2,
  },
  outlineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  outlineTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  outlineTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
  },
  roleBadgePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    maxWidth: '50%',
  },
  roleBadgeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  outlineSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm + 4,
  },
  outlineSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    flex: 1,
  },
  editNotesLink: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    marginLeft: 8,
  },
  outlineSectionsList: {
    gap: 10,
  },
  outlineItem: {
    gap: 2,
  },
  outlineItemTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  outlineItemBody: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  collapseOutlineBtn: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  collapseOutlineText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  expandOutlineBtn: {
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandOutlineText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  modalOverlay: {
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
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecondaryBtnText: {
    fontSize: 13.5,
    fontFamily: FONTS.semiBold,
  },
  modalPrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnFull: {
    width: '100%',
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
});

export default PitchTrainerRecordScreen;
