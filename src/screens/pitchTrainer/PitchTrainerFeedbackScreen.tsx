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
  PITCH_SECTIONS,
} from '../../types/pitchTrainer';
import {
  getPersonalPitches,
  updatePitch,
  deletePitch,
  analyzePersonalPitch,
  getPitchShareUrl,
} from '../../services/pitchTrainerService';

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
      Alert.alert('Error', 'Could not save pitch.');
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
        message: `Check out my elevator pitch for ${pitch.jobRole} on PrepRole: ${url}`,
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
            Analyzing Your Response...
          </Text>
          <Text
            style={[styles.intermittentSub, {color: colors.textSecondary}]}>
            Our AI Speech Coach is scoring all 6 pitch pillars, vocal presence, and drafting a custom rewrite.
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
          Pitch evaluation unavailable.
        </Text>
        <TouchableOpacity
          style={[styles.retryBtn, {backgroundColor: colors.primaryStart}]}
          onPress={() => navigation.goBack()}>
          <Text style={styles.btnTextWhite}>Return</Text>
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
          title="Pitch Evaluation"
          subtitle={pitch.jobRole}
          onBack={() => navigation.navigate('PitchTrainerMain')}
          rightSlot={shareButton}
          bottomSlot={
            !isView ? (
              <StepProgressBar
                steps={[
                  {label: 'Target Job & Notes', status: 'done'},
                  {label: 'Record Pitch', status: 'done'},
                  {label: 'Feedback', status: 'active'},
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
                  OVERALL PITCH RATING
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
              {analysis.scoreBandLabel}
            </Text>
          </View>

          {/* 6 Pitch Sections */}
          <View
            style={[
              styles.card,
              cardShadowStyle,
              {backgroundColor: cardSurface, borderColor: cardBorder},
            ]}>
            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
              Section-by-Section Scoring
            </Text>
            <Text style={[styles.cardSub, {color: colors.textSecondary}]}>
              Evaluation of the 6 core pillars of an executive pitch
            </Text>

            <View style={styles.sectionsList}>
              {PITCH_SECTIONS.map((sec, idx) => {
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
                            Not Applicable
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
                        `Solid presentation of your ${sec.title}.`}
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
              Coaching Highlights
            </Text>

            <View style={styles.subPillSection}>
              <Text style={[styles.subPillHeader, {color: colors.success}]}>
                STRENGTHS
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
                KEY IMPROVEMENT AREAS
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

          {/* Gold Standard Script Rewrite */}
          {analysis.idealPitchScript && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <View style={styles.goldHeader}>
                <Icon name="sparkles" size={17} color={colors.accent} />
                <Text style={[styles.goldTitle, {color: colors.textPrimary}]}>
                  Gold Standard Rewrite Script
                </Text>
              </View>
              <Text
                style={[styles.goldScriptBody, {color: colors.textPrimary}]}>
                "{analysis.idealPitchScript}"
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
                Discard
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, {backgroundColor: colors.primaryStart}]}
              onPress={handleSavePitch}
              activeOpacity={0.88}>
              <Icon name="bookmark" size={17} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>Save Pitch</Text>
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
              Pitch Saved!
            </Text>
            <Text style={[styles.savedModalSub, {color: colors.textSecondary}]}>
              Your pitch and AI scorecard are stored in your library and ready to share.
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
                Share Public Pitch Link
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
              <Text style={styles.savedModalDoneText}>Back to Pitch Hub</Text>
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
              Discard This Pitch?
            </Text>
            <Text style={[styles.savedModalSub, {color: colors.textSecondary}]}>
              This permanently deletes this recording and evaluation.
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
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalPriBtn, {backgroundColor: colors.error}]}
                onPress={handleConfirmDiscard}>
                <Text style={styles.modalPriText}>Discard</Text>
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
    marginBottom: 8,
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
