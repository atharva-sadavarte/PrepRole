import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
  Modal,
  Share,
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
  PersonalPitch,
  PitchSectionKey,
} from '../../types/pitchTrainer';
import {
  getPersonalPitches,
  updatePitch,
  deletePitch,
  analyzePersonalPitch,
  getPitchShareUrl,
} from '../../services/pitchTrainerService';
import {useLanguage} from '../../context/LanguageContext';
import {localizePitchSections, localizeScoreTier} from '../../i18n/helpers';

interface PitchTrainerFeedbackScreenProps {
  route: {
    params: {
      pitchId: string;
      jobRole: string;
      isView?: boolean;
      initialPitch?: PersonalPitch;
      mediaBase64?: string;
      mediaMimeType?: 'audio/mp4' | 'video/mp4';
    };
  };
  navigation: any;
  session: Session;
}

export const PitchTrainerFeedbackScreen: React.FC<
  PitchTrainerFeedbackScreenProps
> = ({route, navigation, session}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const localizedSections = localizePitchSections(t);
  const userId = session?.user?.id || 'guest_user';
  const {pitchId, isView, initialPitch, mediaBase64, mediaMimeType} =
    route.params;

  const [pitch, setPitch] = useState<PersonalPitch | null>(
    initialPitch || null,
  );
  const [isAnalyzing, setIsAnalyzing] = useState(
    !initialPitch || initialPitch.status === 'submitted',
  );
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [scriptViewMode, setScriptViewMode] = useState<'ideal' | 'spoken'>(
    'ideal',
  );

  const reattemptsRef = useRef(0);

  const startAnalysisProcess = useCallback(async () => {
    setIsAnalyzing(true);
    const all = await getPersonalPitches(userId);
    let target = all.find(p => p.id === pitchId);

    if (target) {
      if (!target.analysis) {
        try {
          const analysisRes = await analyzePersonalPitch(
            target,
            mediaBase64
              ? {mediaBase64, mimeType: mediaMimeType}
              : undefined,
          );
          target = await updatePitch(userId, pitchId, {
            status: 'analyzed',
            analysis: analysisRes,
          });
        } catch (e) {
          console.warn('AI analysis error, retrying:', e);
          if (reattemptsRef.current < 3) {
            reattemptsRef.current += 1;
            setTimeout(startAnalysisProcess, 3000);
            return;
          }
        }
      }
      setPitch(target);
      setIsAnalyzing(false);
    } else {
      setIsAnalyzing(false);
    }
  }, [userId, pitchId, mediaBase64, mediaMimeType]);

  useEffect(() => {
    if (!initialPitch || initialPitch.status === 'submitted') {
      startAnalysisProcess();
    }
  }, [initialPitch, startAnalysisProcess]);

  const handleSavePitch = async () => {
    if (!pitch) return;
    try {
      const saved = await updatePitch(userId, pitch.id, {status: 'saved'});
      setPitch(saved);
      setShowSavedModal(true);
    } catch {
      Alert.alert(t('common.error'), t('pitch.saveErrorMsg'));
    }
  };

  const handleConfirmDiscard = async () => {
    setShowDiscardModal(false);
    if (!pitch) return;
    await deletePitch(userId, pitch.id);
    navigation.navigate('PitchTrainerMain');
  };

  const handleSharePitch = async () => {
    if (!pitch) return;
    const url = getPitchShareUrl(pitch.id, pitch.language);
    try {
      await Share.share({
        message: t('pitch.shareMsg', {role: pitch.jobRole, url}),
        url,
      });
    } catch {}
  };

  if (isAnalyzing) {
    return (
      <View style={[styles.loadingContainer, {backgroundColor: colors.bgDark}]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View
          style={[
            styles.intermittentCard,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            },
          ]}>
          <ActivityIndicator size="large" color={colors.primaryStart} />
          <Text style={[styles.intermittentTitle, {color: colors.textPrimary}]}>
            {t('pitch.analyzingTitle')}
          </Text>
          <Text
            style={[styles.intermittentSub, {color: colors.textSecondary}]}>
            {t('pitch.analyzingSub')}
          </Text>
          <View style={[styles.pulseBar, {backgroundColor: colors.bgInput}]}>
            <View
              style={[
                styles.pulseBarFill,
                {backgroundColor: colors.primaryStart},
              ]}
            />
          </View>
        </View>
      </View>
    );
  }

  if (!pitch || !pitch.analysis) {
    return (
      <View style={[styles.loadingContainer, {backgroundColor: colors.bgDark}]}>
        <Text style={[styles.errorText, {color: colors.textPrimary}]}>
          {t('pitch.evalUnavailable')}
        </Text>
        <TouchableOpacity
          style={[styles.retryBtn, {backgroundColor: colors.primaryStart}]}
          onPress={() => navigation.goBack()}>
          <Text style={styles.btnTextWhite}>{t('pitch.returnBtn')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const analysis = pitch.analysis;

  const shareButton = isView ? (
    <TouchableOpacity
      onPress={handleSharePitch}
      style={[
        styles.headerIconBtn,
        cardShadowStyle,
        {backgroundColor: cardSurface, borderColor: cardBorder},
      ]}>
      <Icon
        name="share-social-outline"
        size={18}
        color={colors.primaryStart}
      />
    </TouchableOpacity>
  ) : undefined;

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('pitch.evalTitle')}
          subtitle={pitch.jobRole}
          onBack={() => navigation.navigate('PitchTrainerMain')}
          rightSlot={shareButton}
          bottomSlot={
            !isView ? (
              <StepProgressBar
                steps={[
                  {label: t('pitch.stepNotes'), status: 'done'},
                  {label: t('pitch.stepRecord'), status: 'done'},
                  {label: t('pitch.stepFeedback'), status: 'active'},
                ]}
              />
            ) : undefined
          }
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom: isView
                ? Math.max(insets.bottom, 20) + 24
                : SPACING.xl,
            },
          ]}
          showsVerticalScrollIndicator={false}>
          {/* Overall Score Summary Card */}
          <View
            style={[
              styles.scoreHeroCard,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <View style={styles.scoreTopRow}>
              <View>
                <Text
                  style={[styles.scoreHeroLabel, {color: colors.primaryStart}]}>
                  {t('pitch.overallRating')}
                </Text>
                <View style={styles.scoreNumRow}>
                  <Text
                    style={[
                      styles.scoreHeroNumber,
                      {color: colors.textPrimary},
                    ]}>
                    {analysis.overallRating.toFixed(1)}
                  </Text>
                  <Text
                    style={[styles.scoreHeroScale, {color: colors.textMuted}]}>
                    {' '}
                    / 5.0
                  </Text>
                </View>
              </View>
              <View
                style={[styles.emojiBadge, {backgroundColor: colors.bgCard}]}>
                <Text style={styles.emojiText}>{analysis.scoreBandEmoji}</Text>
              </View>
            </View>
            <Text style={[styles.scoreBandLabel, {color: colors.textPrimary}]}>
              {localizeScoreTier(analysis.scoreBandLabel, t)}
            </Text>

            {(analysis.pacingWpm ||
              (analysis.fillerWords && analysis.fillerWords.length > 0)) && (
              <View style={styles.telemetryChipsRow}>
                {analysis.pacingWpm ? (
                  <View
                    style={[
                      styles.telemetryChip,
                      {
                        backgroundColor: colors.bgCard,
                        borderColor: colors.accentBorder,
                      },
                    ]}>
                    <Icon
                      name="speedometer-outline"
                      size={13}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.telemetryChipText,
                        {color: colors.textPrimary},
                      ]}>
                      {t('pitch.wpmSuffix', {wpm: analysis.pacingWpm})}{' '}
                      {analysis.pacingWpm >= 115 && analysis.pacingWpm <= 155
                        ? t('pitch.paceIdeal')
                        : analysis.pacingWpm < 115
                        ? t('pitch.paceCalm')
                        : t('pitch.paceFast')}
                    </Text>
                  </View>
                ) : null}
                {analysis.fillerWords && analysis.fillerWords.length > 0 ? (
                  <View
                    style={[
                      styles.telemetryChip,
                      {
                        backgroundColor: colors.warningSoft,
                        borderColor: colors.warningBorder,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.telemetryChipText,
                        {color: colors.warning},
                      ]}>
                      {t('pitch.fillersPrefix', {
                        list: analysis.fillerWords
                          .slice(0, 3)
                          .map(f => `${f.word} (${f.count})`)
                          .join(', '),
                      })}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          {/* 6 Pitch Sections */}
          <View
            style={[
              styles.card,
              cardShadowStyle,
              {backgroundColor: cardSurface, borderColor: cardBorder},
            ]}>
            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
              {t('pitch.sectionScoring')}
            </Text>
            <Text style={[styles.cardSub, {color: colors.textSecondary}]}>
              {t('pitch.sectionScoringSub')}
            </Text>

            <View style={styles.sectionsList}>
              {localizedSections.map((sec, idx) => {
                const secScore =
                  analysis.sectionScores?.[sec.key as PitchSectionKey];
                const isCovered = secScore?.covered ?? true;
                return (
                  <View
                    key={sec.key}
                    style={[
                      styles.sectionItemCard,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View style={styles.sectionItemTop}>
                      <Text
                        style={[
                          styles.sectionName,
                          {color: colors.textPrimary},
                        ]}>
                        {idx + 1}. {sec.title}
                      </Text>
                      {isCovered ? (
                        <View
                          style={[
                            styles.secScoreBadge,
                            {backgroundColor: colors.accentTint},
                          ]}>
                          <Text
                            style={[
                              styles.secScoreText,
                              {color: colors.primaryStart},
                            ]}>
                            {secScore?.score?.toFixed(1) || '3.5'} / 5.0
                          </Text>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.naBadge,
                            {backgroundColor: colors.bgCardLight},
                          ]}>
                          <Text
                            style={[styles.naText, {color: colors.textMuted}]}>
                            {t('pitch.notApplicable')}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={[
                        styles.secFeedbackText,
                        {color: colors.textSecondary},
                      ]}>
                      {secScore?.feedback ||
                        t('pitch.solidPresentation', {section: sec.title})}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Coaching Highlights */}
          <View
            style={[
              styles.card,
              cardShadowStyle,
              {backgroundColor: cardSurface, borderColor: cardBorder},
            ]}>
            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
              {t('pitch.highlights')}
            </Text>

            <View style={styles.subPillSection}>
              <Text style={[styles.subPillHeader, {color: colors.success}]}>
                {t('pitch.strengthsHeader')}
              </Text>
              {analysis.strengths.map((str, i) => (
                <View key={i} style={styles.bulletRow}>
                  <Icon
                    name="checkmark-circle"
                    size={16}
                    color={colors.success}
                  />
                  <Text
                    style={[styles.bulletText, {color: colors.textPrimary}]}>
                    {str}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.subPillSection}>
              <Text style={[styles.subPillHeader, {color: colors.warning}]}>
                {t('pitch.improvementsHeader')}
              </Text>
              {analysis.improvements.map((imp, i) => (
                <View key={i} style={styles.bulletRow}>
                  <Icon
                    name="arrow-forward-circle"
                    size={16}
                    color={colors.warning}
                  />
                  <Text
                    style={[styles.bulletText, {color: colors.textPrimary}]}>
                    {imp}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Gold Standard Script Rewrite + Spoken Comparison */}
          {analysis.idealPitchScript && (
            <View
              style={[
                styles.card,
                cardShadowStyle,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <View style={styles.goldHeaderRow}>
                <View style={styles.goldHeader}>
                  <Icon name="sparkles" size={17} color={colors.accent} />
                  <Text style={[styles.goldTitle, {color: colors.textPrimary}]}>
                    {scriptViewMode === 'ideal'
                      ? t('pitch.goldScriptTitle')
                      : t('pitch.yourSpokenTitle')}
                  </Text>
                </View>

                {Boolean(pitch.transcript?.trim()) && (
                  <View
                    style={[
                      styles.scriptSwitchPill,
                      {
                        backgroundColor: cardSurface,
                        borderColor: colors.accentBorder,
                      },
                    ]}>
                    <TouchableOpacity
                      onPress={() => setScriptViewMode('ideal')}
                      style={[
                        styles.scriptSwitchBtn,
                        scriptViewMode === 'ideal' && {
                          backgroundColor: colors.primaryStart,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.scriptSwitchText,
                          {
                            color:
                              scriptViewMode === 'ideal'
                                ? '#FFFFFF'
                                : colors.textSecondary,
                          },
                        ]}>
                        {t('pitch.scriptIdeal')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setScriptViewMode('spoken')}
                      style={[
                        styles.scriptSwitchBtn,
                        scriptViewMode === 'spoken' && {
                          backgroundColor: colors.primaryStart,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.scriptSwitchText,
                          {
                            color:
                              scriptViewMode === 'spoken'
                                ? '#FFFFFF'
                                : colors.textSecondary,
                          },
                        ]}>
                        {t('pitch.scriptYouSaid')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
              <Text
                style={[styles.goldScriptBody, {color: colors.textPrimary}]}>
                "
                {scriptViewMode === 'spoken' && pitch.transcript?.trim()
                  ? pitch.transcript.trim()
                  : analysis.idealPitchScript}
                "
              </Text>
            </View>
          )}
        </ScrollView>

        {/* Docked Bottom Action Bar */}
        {!isView && (
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.bgDark,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}>
            <TouchableOpacity
              style={[
                styles.discardBtn,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.errorBorder,
                },
              ]}
              onPress={() => setShowDiscardModal(true)}
              activeOpacity={0.8}>
              <Icon name="trash-outline" size={16} color={colors.error} />
              <Text style={[styles.discardBtnText, {color: colors.error}]}>
                {t('common.discard')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, {backgroundColor: colors.primaryStart}]}
              onPress={handleSavePitch}
              activeOpacity={0.88}>
              <Icon name="bookmark" size={17} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>{t('pitch.savePitch')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </WadhwaniBackdrop>

      {/* Saved Success Modal */}
      <Modal visible={showSavedModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.savedModalBox,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View
              style={[
                styles.promptIconCircle,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.successBorder,
                },
              ]}>
              <Icon
                name="checkmark-circle"
                size={32}
                color={colors.success}
              />
            </View>
            <Text style={[styles.savedModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.savedModalTitle')}
            </Text>
            <Text style={[styles.savedModalSub, {color: colors.textSecondary}]}>
              {t('pitch.savedModalSub')}
            </Text>

            <TouchableOpacity
              style={[
                styles.shareModalBtn,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}
              onPress={handleSharePitch}>
              <Icon
                name="share-social-outline"
                size={16}
                color={colors.primaryStart}
              />
              <Text
                style={[styles.shareModalText, {color: colors.primaryStart}]}>
                {t('pitch.shareLink')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.savedModalDoneBtn,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={() => {
                setShowSavedModal(false);
                navigation.navigate('PitchTrainerMain');
              }}>
              <Text style={styles.savedModalDoneText}>
                {t('pitch.backToHub')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Discard Confirmation Modal */}
      <Modal visible={showDiscardModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.savedModalBox,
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
              <Icon
                name="alert-circle-outline"
                size={30}
                color={colors.error}
              />
            </View>
            <Text style={[styles.savedModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.discardPitchTitle')}
            </Text>
            <Text style={[styles.savedModalSub, {color: colors.textSecondary}]}>
              {t('pitch.discardPitchMsg')}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={() => setShowDiscardModal(false)}>
                <Text
                  style={[styles.modalSecText, {color: colors.textSecondary}]}>
                  {t('common.cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalPriBtn, {backgroundColor: colors.error}]}
                onPress={handleConfirmDiscard}>
                <Text style={styles.modalPriText}>{t('common.discard')}</Text>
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
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  intermittentCard: {
    width: '100%',
    maxWidth: 340,
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  intermittentTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  intermittentSub: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: SPACING.lg,
  },
  pulseBar: {
    width: '100%',
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  pulseBarFill: {
    width: '70%',
    height: '100%',
    borderRadius: 3,
  },
  errorText: {
    fontSize: 14,
    fontFamily: FONTS.medium,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    marginTop: 12,
  },
  btnTextWhite: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
  },
  scoreHeroCard: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  scoreTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scoreHeroLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  scoreNumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreHeroNumber: {
    fontSize: 36,
    fontFamily: FONTS.extraBold,
    fontVariant: ['tabular-nums'],
  },
  scoreHeroScale: {
    fontSize: 16,
    fontFamily: FONTS.semiBold,
  },
  emojiBadge: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 26,
  },
  scoreBandLabel: {
    fontSize: 15,
    fontFamily: FONTS.semiBold,
    marginTop: 6,
  },
  card: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  cardSub: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    marginTop: 2,
    marginBottom: SPACING.sm + 4,
  },
  sectionsList: {
    gap: 8,
  },
  sectionItemCard: {
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  sectionItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionName: {
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
  secScoreBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  secScoreText: {
    fontSize: 11.5,
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
  },
  naBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  naText: {
    fontSize: 10.5,
    fontFamily: FONTS.medium,
  },
  secFeedbackText: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  subPillSection: {
    marginTop: SPACING.sm + 2,
  },
  subPillHeader: {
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
  goldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  goldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  scriptSwitchPill: {
    flexDirection: 'row',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    padding: 2,
  },
  scriptSwitchBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  scriptSwitchText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  telemetryChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  telemetryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  telemetryChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  goldTitle: {
    fontSize: 14.5,
    fontFamily: FONTS.bold,
  },
  goldScriptBody: {
    fontSize: 13.5,
    fontFamily: FONTS.italic,
    lineHeight: 20,
  },
  bottomBar: {
    flexDirection: 'row',
    paddingTop: 10,
    paddingHorizontal: SPACING.md + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  discardBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 6,
  },
  discardBtnText: {
    fontSize: 13.5,
    fontFamily: FONTS.semiBold,
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: RADIUS.lg,
    gap: 7,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: FONTS.bold,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  savedModalBox: {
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
  savedModalTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginTop: 4,
    textAlign: 'center',
  },
  savedModalSub: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 18,
  },
  shareModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 7,
    marginVertical: SPACING.md,
  },
  shareModalText: {
    fontSize: 13,
    fontFamily: FONTS.semiBold,
  },
  savedModalDoneBtn: {
    width: '100%',
    height: 46,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedModalDoneText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: SPACING.md,
  },
  modalSecBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecText: {
    fontSize: 13.5,
    fontFamily: FONTS.semiBold,
  },
  modalPriBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPriText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
});

export default PitchTrainerFeedbackScreen;
