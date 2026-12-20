import React, {useState, useEffect, useCallback} from 'react';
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
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import LinearGradient from '../../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import Icon from '../../components/Icon';
import type {Session} from '@supabase/supabase-js';
import {
  PersonalPitch,
  MAX_PERSONAL_PITCHES,
} from '../../types/pitchTrainer';
import {
  getPitchDraft,
  getSavedPitches,
  deletePitch,
} from '../../services/pitchTrainerService';
import {AVAILABLE_LANGUAGES} from '../../types/interviewCoach';

interface PersonalPitchTrainerScreenProps {
  navigation: any;
  session: Session;
}

export const PersonalPitchTrainerScreen: React.FC<
  PersonalPitchTrainerScreenProps
> = ({navigation, session}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const userId = session?.user?.id || 'guest_user';

  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  const [showLangModal, setShowLangModal] = useState(false);
  const [draftPitch, setDraftPitch] = useState<PersonalPitch | null>(null);
  const [savedPitches, setSavedPitches] = useState<PersonalPitch[]>([]);
  const [loading, setLoading] = useState(true);

  const [showResumeModal, setShowResumeModal] = useState(false);
  const [showMaxPitchesModal, setShowMaxPitchesModal] = useState(false);
  const [showLangConfirmModal, setShowLangConfirmModal] = useState(false);

  const loadPitches = useCallback(async () => {
    setLoading(true);
    const draft = await getPitchDraft(userId);
    const saved = await getSavedPitches(userId);
    setDraftPitch(draft);
    setSavedPitches(saved);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadPitches();
    });
    loadPitches();
    return unsubscribe;
  }, [navigation, loadPitches]);

  const handleCreatePitchPress = () => {
    if (draftPitch) {
      setShowResumeModal(true);
      return;
    }

    if (savedPitches.length >= MAX_PERSONAL_PITCHES) {
      setShowMaxPitchesModal(true);
      return;
    }

    const pitchesInLang = savedPitches.filter(
      p => p.language === selectedLanguage,
    );
    if (pitchesInLang.length === 0) {
      setShowLangConfirmModal(true);
      return;
    }

    navigation.navigate('PitchTrainerCreate', {
      language: selectedLanguage,
    });
  };

  const handleResumeDraft = () => {
    setShowResumeModal(false);
    if (draftPitch) {
      navigation.navigate('PitchTrainerRecord', {
        pitchId: draftPitch.id,
        jobRole: draftPitch.jobRole,
        notes: draftPitch.notes,
        language: draftPitch.language,
      });
    }
  };

  const handleStartNewDiscardDraft = async () => {
    setShowResumeModal(false);
    if (draftPitch) {
      await deletePitch(userId, draftPitch.id);
      setDraftPitch(null);
    }
    if (savedPitches.length >= MAX_PERSONAL_PITCHES) {
      setShowMaxPitchesModal(true);
      return;
    }
    navigation.navigate('PitchTrainerCreate', {
      language: selectedLanguage,
    });
  };

  const handleDeletePitch = (pitchId: string) => {
    Alert.alert(
      'Delete Pitch',
      'Are you sure you want to delete this saved pitch? This cannot be undone.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deletePitch(userId, pitchId);
            loadPitches();
          },
        },
      ],
    );
  };

  const handleViewPitch = (pitch: PersonalPitch) => {
    navigation.navigate('PitchTrainerFeedback', {
      pitchId: pitch.id,
      jobRole: pitch.jobRole,
      isView: true,
      initialPitch: pitch,
    });
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
    } catch {
      return '';
    }
  };

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const languagePill = (
    <TouchableOpacity
      onPress={() => setShowLangModal(true)}
      style={[
        styles.langPill,
        cardShadowStyle,
        {backgroundColor: cardSurface, borderColor: cardBorder},
      ]}
      activeOpacity={0.75}>
      <Icon name="globe-outline" size={14} color={colors.primaryStart} />
      <Text style={[styles.langPillText, {color: colors.textPrimary}]}>
        {selectedLanguage.split('-')[0].toUpperCase()}
      </Text>
      <Icon name="chevron-down" size={12} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title="Personal Pitch Trainer"
          subtitle="6-Part Elevator Pitch Studio"
          onBack={() => navigation.goBack()}
          rightSlot={languagePill}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {/* Soft-tinted Tip Banner */}
          <View
            style={[
              styles.heroBanner,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <View style={styles.bannerTipRow}>
              <Icon
                name="videocam-outline"
                size={18}
                color={colors.primaryStart}
              />
              <View style={styles.bannerTipCol}>
                <Text style={[styles.bannerTitle, {color: colors.textPrimary}]}>
                  Craft & Deliver Your 90-Second Pitch
                </Text>
                <Text
                  style={[styles.bannerDesc, {color: colors.textSecondary}]}>
                  Structure your narrative across 6 proven pillars and receive AI scoring on delivery, clarity, and impact.
                </Text>
              </View>
            </View>
          </View>

          {/* Draft Card */}
          {draftPitch && (
            <View
              style={[
                styles.draftCard,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <View style={styles.draftTop}>
                <View
                  style={[
                    styles.draftBadge,
                    {backgroundColor: colors.primaryStart},
                  ]}>
                  <Text style={styles.draftBadgeText}>UNFINISHED DRAFT</Text>
                </View>
                <Text style={[styles.draftDate, {color: colors.textMuted}]}>
                  Updated {formatDate(draftPitch.updatedAt)}
                </Text>
              </View>
              <Text style={[styles.draftRole, {color: colors.textPrimary}]}>
                Target Role: {draftPitch.jobRole}
              </Text>
              <Text style={[styles.draftSub, {color: colors.textSecondary}]}>
                You have an active pitch draft ready to record.
              </Text>
              <View style={styles.draftBtnRow}>
                <TouchableOpacity
                  style={[
                    styles.draftResumeBtn,
                    {backgroundColor: colors.primaryStart},
                  ]}
                  onPress={handleResumeDraft}
                  activeOpacity={0.85}>
                  <Icon name="play" size={14} color="#FFFFFF" />
                  <Text style={styles.draftResumeBtnText}>Resume Draft</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.draftDiscardBtn,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={async () => {
                    await deletePitch(userId, draftPitch.id);
                    setDraftPitch(null);
                  }}>
                  <Text
                    style={[
                      styles.draftDiscardBtnText,
                      {color: colors.textSecondary},
                    ]}>
                    Discard
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* 6-Part Formula Blueprint (when no saved pitches) */}
          {savedPitches.length === 0 && (
            <View
              style={[
                styles.sampleCard,
                {backgroundColor: colors.bgCard, borderColor: colors.border},
              ]}>
              <View style={styles.sampleCardHeader}>
                <View
                  style={[
                    styles.sampleIconWell,
                    {backgroundColor: colors.warningSoft},
                  ]}>
                  <Icon name="bulb-outline" size={16} color={colors.warning} />
                </View>
                <Text
                  style={[styles.sampleCardTitle, {color: colors.textPrimary}]}>
                  The 6-Part Pitch Architecture
                </Text>
              </View>
              {[
                {num: '1', label: 'Introduction', desc: 'Who you are and your core focus.'},
                {num: '2', label: 'Goals', desc: 'Your target role and career direction.'},
                {num: '3', label: 'Work Experience', desc: 'Relevant roles and standout projects.'},
                {num: '4', label: 'Skills', desc: 'Top 3 technical and leadership strengths.'},
                {num: '5', label: 'Achievements', desc: 'Quantified outcomes and impact.'},
                {num: '6', label: 'Conclusion', desc: 'Confident closing and call to action.'},
              ].map(part => (
                <View key={part.num} style={styles.formulaRow}>
                  <View
                    style={[
                      styles.formulaNum,
                      {backgroundColor: colors.accentTint},
                    ]}>
                    <Text
                      style={[
                        styles.formulaNumText,
                        {color: colors.primaryStart},
                      ]}>
                      {part.num}
                    </Text>
                  </View>
                  <Text
                    style={[styles.formulaText, {color: colors.textSecondary}]}>
                    <Text
                      style={[styles.formulaBold, {color: colors.textPrimary}]}>
                      {part.label}:{' '}
                    </Text>
                    {part.desc}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Saved Pitches List */}
          <View style={styles.savedSection}>
            <View style={styles.savedSectionHeader}>
              <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                Saved Pitches
              </Text>
              <Text style={[styles.limitCounter, {color: colors.textMuted}]}>
                {savedPitches.length} / {MAX_PERSONAL_PITCHES} Slots
              </Text>
            </View>

            {loading ? (
              <ActivityIndicator
                size="small"
                color={colors.primaryStart}
                style={styles.loader}
              />
            ) : savedPitches.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  cardShadowStyle,
                  {backgroundColor: cardSurface, borderColor: cardBorder},
                ]}>
                <View
                  style={[
                    styles.emptyIconCircle,
                    {backgroundColor: colors.accentTint},
                  ]}>
                  <Icon name="mic-outline" size={28} color={colors.accent} />
                </View>
                <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
                  No saved pitches yet
                </Text>
                <Text
                  style={[styles.emptySub, {color: colors.textSecondary}]}>
                  Tap "Create Pitch" below to script and record your personal elevator pitch.
                </Text>
              </View>
            ) : (
              savedPitches.map(pitch => (
                <View
                  key={pitch.id}
                  style={[
                    styles.pitchCard,
                    cardShadowStyle,
                    {
                      backgroundColor: cardSurface,
                      borderColor: cardBorder,
                    },
                  ]}>
                  <View style={styles.pitchCardTop}>
                    <View style={styles.pitchInfoCol}>
                      <Text
                        style={[
                          styles.pitchRole,
                          {color: colors.textPrimary},
                        ]}>
                        {pitch.jobRole}
                      </Text>
                      <Text
                        style={[styles.pitchDate, {color: colors.textMuted}]}>
                        {formatDate(pitch.createdAt)} • {pitch.durationSeconds}s
                        duration
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.scoreBandPill,
                        {
                          backgroundColor: colors.warningSoft,
                          borderColor: colors.warningBorder,
                        },
                      ]}>
                      <Text style={styles.scoreBandEmoji}>
                        {pitch.analysis?.scoreBandEmoji || '🌟'}
                      </Text>
                      <Text
                        style={[
                          styles.scoreBandScore,
                          {color: colors.warning},
                        ]}>
                        {pitch.analysis?.overallRating.toFixed(1) || '4.0'} / 5
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.pitchCardBottom,
                      {borderTopColor: colors.border},
                    ]}>
                    <Text
                      style={[
                        styles.bandLabelText,
                        {color: colors.textSecondary},
                      ]}>
                      {pitch.analysis?.scoreBandLabel || 'Executive Ready'}
                    </Text>
                    <View style={styles.pitchBtnGroup}>
                      <TouchableOpacity
                        onPress={() => handleDeletePitch(pitch.id)}
                        style={[
                          styles.deleteIconBtn,
                          {backgroundColor: colors.errorSoft},
                        ]}
                        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                        <Icon
                          name="trash-outline"
                          size={16}
                          color={colors.error}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.viewPitchBtn,
                          {backgroundColor: colors.primaryStart},
                        ]}
                        onPress={() => handleViewPitch(pitch)}
                        activeOpacity={0.82}>
                        <Text style={styles.viewPitchBtnText}>View</Text>
                        <Icon name="arrow-forward" size={13} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>

        {/* Docked Bottom CTA */}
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
            style={styles.createCtaWrapper}
            onPress={handleCreatePitchPress}
            activeOpacity={0.88}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={styles.createCtaBtn}>
              <Icon name="add-circle" size={20} color="#FFFFFF" />
              <Text style={styles.createCtaText}>Create Pitch</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </WadhwaniBackdrop>

      {/* Modal 1: Resume Draft */}
      <Modal visible={showResumeModal} transparent animationType="fade">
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
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <Icon
                name="document-text-outline"
                size={26}
                color={colors.primaryStart}
              />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              Existing Draft Found
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              You have an unfinished draft for "{draftPitch?.jobRole}". Resume where you left off or discard it to start fresh?
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecondaryBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={handleStartNewDiscardDraft}>
                <Text
                  style={[styles.modalSecondaryBtnText, {color: colors.error}]}>
                  Start New
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  {backgroundColor: colors.primaryStart},
                ]}
                onPress={handleResumeDraft}>
                <Text style={styles.modalPrimaryBtnText}>Resume Draft</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Max Pitches */}
      <Modal visible={showMaxPitchesModal} transparent animationType="fade">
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
              <Icon
                name="alert-circle-outline"
                size={28}
                color={colors.error}
              />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              Maximum Pitches Reached (5/5)
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              You have stored 5 personal pitches. Please delete an older pitch from your list to create a new one.
            </Text>
            <TouchableOpacity
              style={[
                styles.modalPrimaryBtnFull,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={() => setShowMaxPitchesModal(false)}>
              <Text style={styles.modalPrimaryBtnText}>Understood</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal 3: Language Confirm */}
      <Modal visible={showLangConfirmModal} transparent animationType="fade">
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
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <Icon
                name="globe-outline"
                size={26}
                color={colors.primaryStart}
              />
            </View>
            <Text style={[styles.promptModalTitle, {color: colors.textPrimary}]}>
              Confirm Pitch Language
            </Text>
            <Text
              style={[styles.promptModalBody, {color: colors.textSecondary}]}>
              Speech transcription and AI feedback will be processed in {selectedLanguage}. You can switch languages anytime.
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecondaryBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={() => setShowLangConfirmModal(false)}>
                <Text
                  style={[
                    styles.modalSecondaryBtnText,
                    {color: colors.textSecondary},
                  ]}>
                  Change
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  {backgroundColor: colors.primaryStart},
                ]}
                onPress={() => {
                  setShowLangConfirmModal(false);
                  navigation.navigate('PitchTrainerCreate', {
                    language: selectedLanguage,
                  });
                }}>
                <Text style={styles.modalPrimaryBtnText}>Confirm & Start</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Language Picker Modal */}
      <Modal visible={showLangModal} transparent animationType="fade">
        <TouchableOpacity
          style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}
          activeOpacity={1}
          onPress={() => setShowLangModal(false)}>
          <View
            style={[
              styles.langModalContent,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <Text style={[styles.modalTitle, {color: colors.textPrimary}]}>
              Pitch Language
            </Text>
            {AVAILABLE_LANGUAGES.map(lang => {
              const selected = selectedLanguage === lang.code;
              return (
                <TouchableOpacity
                  key={lang.code}
                  style={[
                    styles.langItem,
                    {borderColor: colors.border},
                    selected && {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.primaryStart,
                    },
                  ]}
                  onPress={() => {
                    setSelectedLanguage(lang.code);
                    setShowLangModal(false);
                  }}>
                  <Text
                    style={[
                      styles.langItemText,
                      {
                        color: selected
                          ? colors.primaryStart
                          : colors.textPrimary,
                        fontFamily: selected ? FONTS.bold : FONTS.medium,
                      },
                    ]}>
                    {lang.label}
                  </Text>
                  {selected && (
                    <Icon
                      name="checkmark"
                      size={18}
                      color={colors.primaryStart}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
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
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 4,
  },
  langPillText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
    paddingBottom: SPACING.xl,
  },
  heroBanner: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md + 2,
  },
  bannerTipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerTipCol: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
    marginBottom: 3,
  },
  bannerDesc: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  draftCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    marginBottom: SPACING.md + 2,
  },
  draftTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  draftBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  draftBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 0.5,
  },
  draftDate: {
    fontSize: 11.5,
    fontFamily: FONTS.medium,
  },
  draftRole: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
    marginBottom: 3,
  },
  draftSub: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    marginBottom: SPACING.md - 2,
  },
  draftBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  draftResumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    height: 40,
    borderRadius: RADIUS.md,
    gap: 6,
  },
  draftResumeBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONTS.bold,
  },
  draftDiscardBtn: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  draftDiscardBtnText: {
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
  },
  sampleCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md + 2,
  },
  sampleCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },
  sampleIconWell: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleCardTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  formulaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 8,
  },
  formulaNum: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  formulaNumText: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
  },
  formulaText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  formulaBold: {
    fontFamily: FONTS.bold,
  },
  savedSection: {
    marginTop: 4,
  },
  savedSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm + 2,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontFamily: FONTS.bold,
  },
  limitCounter: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  loader: {
    marginTop: 24,
  },
  emptyBox: {
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 6,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  emptySub: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  pitchCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.sm + 2,
  },
  pitchCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  pitchInfoCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  pitchRole: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  pitchDate: {
    fontSize: 11.5,
    fontFamily: FONTS.regular,
    marginTop: 2,
  },
  scoreBandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 5,
  },
  scoreBandEmoji: {
    fontSize: 14,
  },
  scoreBandScore: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
  },
  pitchCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bandLabelText: {
    fontSize: 12.5,
    fontFamily: FONTS.medium,
  },
  pitchBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewPitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  viewPitchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  bottomBar: {
    paddingTop: 10,
    paddingHorizontal: SPACING.md + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  createCtaWrapper: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  createCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    gap: 8,
  },
  createCtaText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontFamily: FONTS.bold,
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
    fontSize: 17.5,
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
  langModalContent: {
    width: '100%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginBottom: 8,
  },
  langItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginTop: 8,
  },
  langItemText: {
    fontSize: 14,
  },
});

export default PersonalPitchTrainerScreen;
