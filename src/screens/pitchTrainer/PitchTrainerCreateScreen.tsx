import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StatusBar,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import LinearGradient from '../../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import StepProgressBar from '../../components/StepProgressBar';
import Icon from '../../components/Icon';
import type {Session} from '@supabase/supabase-js';
import {
  PitchSectionKey,
  PitchNotes,
} from '../../types/pitchTrainer';
import {useLanguage} from '../../context/LanguageContext';
import {localizePitchSections} from '../../i18n/helpers';
import {
  validatePitchJobRole,
  createPitchDraft,
  updatePitch,
  getPreviousRoles,
  getLocalNotesDraft,
  saveLocalNotesDraft,
  INITIAL_PITCH_NOTES,
} from '../../services/pitchTrainerService';

interface PitchTrainerCreateScreenProps {
  route: {
    params: {
      language: string;
      returnToRecord?: boolean;
      existingPitchId?: string;
      initialJobRole?: string;
      initialNotes?: PitchNotes;
    };
  };
  navigation: any;
  session: Session;
}

export const PitchTrainerCreateScreen: React.FC<
  PitchTrainerCreateScreenProps
> = ({route, navigation, session}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const localizedSections = localizePitchSections(t);
  const userId = session?.user?.id || 'guest_user';
  const language = route.params?.language || 'en-US';

  const [jobRoleInput, setJobRoleInput] = useState(
    route.params?.initialJobRole || '',
  );
  const [isValidated, setIsValidated] = useState(
    Boolean(route.params?.initialJobRole),
  );
  const [isValidatingRole, setIsValidatingRole] = useState(false);
  const [previousRoles, setPreviousRoles] = useState<string[]>([]);

  const [activeTabKey, setActiveTabKey] =
    useState<PitchSectionKey>('introduction');
  const [notes, setNotes] = useState<PitchNotes>(
    route.params?.initialNotes || {...INITIAL_PITCH_NOTES},
  );
  const [pitchId, setPitchId] = useState<string | null>(
    route.params?.existingPitchId || null,
  );

  const [showPreTipsModal, setShowPreTipsModal] = useState(false);
  const [showLeaveGuardModal, setShowLeaveGuardModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadInitialData = useCallback(async () => {
    const roles = await getPreviousRoles(userId);
    setPreviousRoles(roles);

    if (!route.params?.initialNotes) {
      const local = await getLocalNotesDraft(language);
      setNotes(local);
    }
  }, [userId, language, route.params?.initialNotes]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleRoleChange = (text: string) => {
    setJobRoleInput(text);
    setIsValidated(false);
  };

  const syncDraft = async (role: string, currentNotes: PitchNotes) => {
    if (!pitchId) {
      const draft = await createPitchDraft(userId, role, language, currentNotes);
      setPitchId(draft.id);
      return draft.id;
    }
    await updatePitch(userId, pitchId, {
      jobRole: role,
      notes: currentNotes,
    });
    return pitchId;
  };

  const handleValidateRole = async () => {
    if (!jobRoleInput.trim()) {
      Alert.alert(t('pitch.roleReqTitle'), t('pitch.roleReqMsg'));
      return;
    }

    setIsValidatingRole(true);
    const result = await validatePitchJobRole(jobRoleInput, 'India');
    setIsValidatingRole(false);

    if (result.valid) {
      setJobRoleInput(result.normalizedRole);
      setIsValidated(true);
      await syncDraft(result.normalizedRole, notes);
    } else {
      Alert.alert(
        t('pitch.invalidRoleTitle'),
        result.reason || t('pitch.invalidRoleMsg'),
      );
    }
  };

  const handleSelectPreviousRole = (role: string) => {
    setJobRoleInput(role);
    setIsValidated(false);
  };

  const handleNoteTextChange = (text: string) => {
    const updated = {
      ...notes,
      [activeTabKey]: text,
    };
    setNotes(updated);
    saveLocalNotesDraft(language, updated);
  };

  const handleSaveAndNext = async () => {
    setIsSaving(true);
    await saveLocalNotesDraft(language, notes);
    if (isValidated) {
      await syncDraft(jobRoleInput, notes);
    }
    setIsSaving(false);

    const currentIndex = localizedSections.findIndex(s => s.key === activeTabKey);
    if (currentIndex < localizedSections.length - 1) {
      setActiveTabKey(localizedSections[currentIndex + 1].key);
    } else {
      handleCreatePitch();
    }
  };

  const handleCreatePitch = async () => {
    if (!isValidated) {
      if (!jobRoleInput.trim()) {
        Alert.alert(
          t('pitch.roleReqTitle'),
          t('pitch.roleReqMsg'),
        );
        return;
      }
      setIsValidatingRole(true);
      const res = await validatePitchJobRole(jobRoleInput, 'India');
      setIsValidatingRole(false);
      if (!res.valid) {
        Alert.alert(
          t('pitch.invalidRoleTitle'),
          res.reason || t('pitch.invalidRoleMsg'),
        );
        return;
      }
      setJobRoleInput(res.normalizedRole);
      setIsValidated(true);
      const id = await syncDraft(res.normalizedRole, notes);
      setPitchId(id);
    } else {
      await syncDraft(jobRoleInput, notes);
    }

    setShowPreTipsModal(true);
  };

  const handleProceedToRecord = () => {
    setShowPreTipsModal(false);
    navigation.navigate('PitchTrainerRecord', {
      pitchId: pitchId || `local-pitch-${Date.now()}`,
      jobRole: jobRoleInput,
      notes,
      language,
    });
  };

  const handleBackWithGuard = () => {
    const hasNotes = Object.values(notes).some(n => n.trim().length > 0);
    if (isValidated || hasNotes) {
      setShowLeaveGuardModal(true);
    } else {
      navigation.goBack();
    }
  };

  const handleSaveAndExit = async () => {
    setShowLeaveGuardModal(false);
    await saveLocalNotesDraft(language, notes);
    if (isValidated) {
      await syncDraft(jobRoleInput, notes);
    }
    navigation.goBack();
  };

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const currentSection = localizedSections.find(s => s.key === activeTabKey)!;
  const currentNoteContent = notes[activeTabKey] || '';
  const currentTabIdx = localizedSections.findIndex(
    s => s.key === activeTabKey,
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('pitch.createHeader')}
          subtitle={t('pitch.createHeaderSub')}
          onBack={handleBackWithGuard}
          bottomSlot={
            <StepProgressBar
              steps={[
                {label: t('pitch.stepNotes'), status: 'active'},
                {label: t('pitch.stepRecord'), status: 'pending'},
                {label: t('pitch.stepFeedback'), status: 'pending'},
              ]}
            />
          }
        />

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {/* Step 1: Target Role Card */}
            <View
              style={[
                styles.card,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}>
              <View style={styles.stepTitleRow}>
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                  {t('pitch.targetRoleLabel')}
                </Text>
              </View>
              <Text style={[styles.cardSub, {color: colors.textSecondary}]}>
                {t('pitch.targetRoleSub')}
              </Text>

              <View style={styles.roleInputRow}>
                <TextInput
                  style={[
                    styles.roleInput,
                    {
                      color: colors.textPrimary,
                      backgroundColor: colors.bgInput,
                      borderColor: isValidated ? colors.success : colors.border,
                    },
                  ]}
                  placeholder={t('pitch.rolePlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  value={jobRoleInput}
                  onChangeText={handleRoleChange}
                  onSubmitEditing={handleValidateRole}
                />
                <TouchableOpacity
                  style={[
                    styles.validateBtn,
                    {
                      backgroundColor: isValidated
                        ? colors.success
                        : colors.primaryStart,
                    },
                  ]}
                  onPress={handleValidateRole}
                  disabled={isValidatingRole}
                  activeOpacity={0.82}>
                  {isValidatingRole ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Icon
                      name={isValidated ? 'checkmark' : 'arrow-forward'}
                      size={18}
                      color="#FFFFFF"
                    />
                  )}
                </TouchableOpacity>
              </View>

              {isValidated && (
                <View style={styles.validBadge}>
                  <Icon
                    name="checkmark-circle"
                    size={14}
                    color={colors.success}
                  />
                  <Text style={[styles.validText, {color: colors.success}]}>
                    {t('pitch.validatedTitle')}
                  </Text>
                </View>
              )}

              {previousRoles.length > 0 && (
                <View style={styles.prevRolesWrap}>
                  <Text
                    style={[styles.prevRoleLabel, {color: colors.textMuted}]}>
                    {t('pitch.pastRoles')}
                  </Text>
                  <View style={styles.chipRow}>
                    {previousRoles.map((r, i) => (
                      <TouchableOpacity
                        key={i}
                        style={[
                          styles.roleChip,
                          {
                            borderColor: colors.accentBorder,
                            backgroundColor: colors.accentTint,
                          },
                        ]}
                        onPress={() => handleSelectPreviousRole(r)}>
                        <Text
                          style={[
                            styles.roleChipText,
                            {color: colors.primaryStart},
                          ]}>
                          {r}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Step 2: 6-Part Pitch Notes Card */}
            <View
              style={[
                styles.card,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}>
              <View style={styles.stepTitleRow}>
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                  {t('pitch.outlineNotes')}
                </Text>
              </View>
              <Text style={[styles.cardSub, {color: colors.textSecondary}]}>
                {t('pitch.outlineSub')}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tabsScroll}
                contentContainerStyle={styles.tabsContainer}>
                {localizedSections.map((sec, idx) => {
                  const isActive = sec.key === activeTabKey;
                  const hasContent = (notes[sec.key] || '').trim().length > 0;
                  return (
                    <TouchableOpacity
                      key={sec.key}
                      style={[
                        styles.tabPill,
                        {
                          borderColor: isActive
                            ? colors.primaryStart
                            : colors.border,
                          backgroundColor: isActive
                            ? colors.accentTint
                            : colors.bgInput,
                        },
                      ]}
                      onPress={() => setActiveTabKey(sec.key)}>
                      <Text
                        style={[
                          styles.tabPillText,
                          {
                            color: isActive
                              ? colors.primaryStart
                              : colors.textSecondary,
                            fontFamily: isActive ? FONTS.bold : FONTS.medium,
                          },
                        ]}>
                        {idx + 1}. {sec.title}
                      </Text>
                      {hasContent && (
                        <View
                          style={[
                            styles.dotFilled,
                            {backgroundColor: colors.success},
                          ]}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View
                style={[
                  styles.guidanceBox,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warningBorder,
                  },
                ]}>
                <Icon
                  name="information-circle"
                  size={16}
                  color={colors.warning}
                />
                <Text
                  style={[styles.guidanceText, {color: colors.textPrimary}]}>
                  {currentSection.promptGuidance}
                </Text>
              </View>

              <TextInput
                style={[
                  styles.notesInput,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}
                multiline
                placeholder={currentSection.placeholder}
                placeholderTextColor={colors.textMuted}
                value={currentNoteContent}
                onChangeText={handleNoteTextChange}
              />

              <View style={styles.notesFooterRow}>
                <Text
                  style={[styles.tabCounterText, {color: colors.textMuted}]}>
                  {t('pitch.sectionIndexOf6', {index: currentTabIdx + 1})}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.saveNextBtn,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={handleSaveAndNext}
                  disabled={isSaving}
                  activeOpacity={0.8}>
                  {isSaving ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.primaryStart}
                    />
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.saveNextText,
                          {color: colors.textPrimary},
                        ]}>
                        {currentTabIdx === 5
                          ? t('pitch.finishNotes')
                          : t('pitch.saveAndNext')}
                      </Text>
                      <Icon
                        name="arrow-forward"
                        size={14}
                        color={colors.textPrimary}
                      />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Docked Bottom Bar */}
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
            style={styles.startRecordWrapper}
            onPress={handleCreatePitch}
            activeOpacity={0.88}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={styles.startRecordBtn}>
              <Icon name="videocam" size={19} color="#FFFFFF" />
              <Text style={styles.startRecordText}>
                {t('pitch.createAndRecord')}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </WadhwaniBackdrop>

      {/* Pre-Pitch Tips Modal */}
      <Modal visible={showPreTipsModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.tipsModalContent,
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
              <Icon name="sparkles" size={26} color={colors.primaryStart} />
            </View>
            <Text style={[styles.tipsModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.studioReadyTitle')}
            </Text>
            <Text style={[styles.tipsModalSub, {color: colors.textSecondary}]}>
              {t('pitch.studioReadySub')}
            </Text>

            <View style={styles.tipList}>
              {[
                {
                  label: t('pitch.guideDurationLabel'),
                  val: t('pitch.guideDurationVal'),
                },
                {
                  label: t('pitch.guideCamLabel'),
                  val: t('pitch.guideCamVal'),
                },
                {
                  label: t('pitch.guideTeleLabel'),
                  val: t('pitch.guideTeleVal'),
                },
              ].map(item => (
                <View key={item.label} style={styles.tipItem}>
                  <Icon
                    name="checkmark-circle"
                    size={16}
                    color={colors.success}
                  />
                  <Text style={[styles.tipText, {color: colors.textPrimary}]}>
                    <Text style={styles.tipLead}>{item.label}: </Text>
                    {item.val}
                  </Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.tipsConfirmBtn,
                {backgroundColor: colors.primaryStart},
              ]}
              onPress={handleProceedToRecord}
              activeOpacity={0.88}>
              <Text style={styles.tipsConfirmText}>
                {t('pitch.launchStudio')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Leave Guard Modal */}
      <Modal visible={showLeaveGuardModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.tipsModalContent,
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
            <Text style={[styles.tipsModalTitle, {color: colors.textPrimary}]}>
              {t('pitch.saveLeaveTitle')}
            </Text>
            <Text style={[styles.tipsModalSub, {color: colors.textSecondary}]}>
              {t('pitch.saveLeaveMsg')}
            </Text>
            <View style={styles.leaveModalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.leaveSecondaryBtn,
                  {backgroundColor: colors.bgInput, borderColor: colors.border},
                ]}
                onPress={() => {
                  setShowLeaveGuardModal(false);
                  navigation.goBack();
                }}>
                <Text style={[styles.leaveSecondaryText, {color: colors.error}]}>
                  {t('common.discard')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.leavePrimaryBtn,
                  {backgroundColor: colors.primaryStart},
                ]}
                onPress={handleSaveAndExit}>
                <Text style={styles.leavePrimaryText}>
                  {t('pitch.saveExit')}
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
  flex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
    paddingBottom: SPACING.xl,
  },
  card: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  cardSub: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    marginBottom: SPACING.md - 2,
    lineHeight: 17,
  },
  roleInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  roleInput: {
    flex: 1,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    fontSize: 14,
    fontFamily: FONTS.regular,
  },
  validateBtn: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  validBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  validText: {
    fontSize: 11.5,
    fontFamily: FONTS.semiBold,
  },
  prevRolesWrap: {
    marginTop: SPACING.md - 2,
  },
  prevRoleLabel: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  roleChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  roleChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.medium,
  },
  tabsScroll: {
    marginVertical: 2,
  },
  tabsContainer: {
    gap: 7,
    paddingVertical: 4,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 6,
  },
  tabPillText: {
    fontSize: 12,
  },
  dotFilled: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  guidanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 8,
    marginVertical: SPACING.sm + 2,
  },
  guidanceText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.medium,
    lineHeight: 17,
  },
  notesInput: {
    minHeight: 130,
    maxHeight: 190,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    fontSize: 13.5,
    fontFamily: FONTS.regular,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  notesFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm + 4,
  },
  tabCounterText: {
    fontSize: 12,
    fontFamily: FONTS.medium,
  },
  saveNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 5,
  },
  saveNextText: {
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
  },
  bottomBar: {
    paddingTop: 10,
    paddingHorizontal: SPACING.md + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  startRecordWrapper: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  startRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    gap: 8,
  },
  startRecordText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  tipsModalContent: {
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
  tipsModalTitle: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginTop: 4,
    textAlign: 'center',
  },
  tipsModalSub: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  tipList: {
    width: '100%',
    gap: 10,
    marginBottom: SPACING.lg,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
  tipLead: {
    fontFamily: FONTS.bold,
  },
  tipsConfirmBtn: {
    width: '100%',
    height: 46,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipsConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  leaveModalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: SPACING.sm,
  },
  leaveSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveSecondaryText: {
    fontSize: 13.5,
    fontFamily: FONTS.semiBold,
  },
  leavePrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leavePrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
});

export default PitchTrainerCreateScreen;
