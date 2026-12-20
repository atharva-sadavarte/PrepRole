import React, {useState, useRef, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  TextInput,
  Animated,
  Platform,
  KeyboardAvoidingView,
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
import {ExperienceLevel, InterviewMode} from '../types/interview';

const QUICK_ROLES = [
  'Full Stack Developer',
  'Frontend Engineer',
  'React Native Engineer',
  'Backend Developer',
  'DevOps / Cloud',
  'Data Analyst',
  'Product Manager',
];

interface InterviewSetupScreenProps {
  navigation: any;
}

export const InterviewSetupScreen: React.FC<InterviewSetupScreenProps> = ({
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const [experienceLevel, setExperienceLevel] =
    useState<ExperienceLevel>('fresher');
  const [recordingMode, setRecordingMode] = useState<InterviewMode>('video');
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [focusedRole, setFocusedRole] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 380,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 380,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleStartDrill = () => {
    navigation.navigate('InterviewRecording', {
      experienceLevel,
      recordingMode,
      targetRole: targetRole.trim() || 'Software Engineer',
    });
  };

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title="90-Second Intro Drill"
          subtitle="Tell Me About Yourself Studio"
          onBack={() => navigation.goBack()}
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
            <Animated.View
              style={{
                opacity: fadeAnim,
                transform: [{translateY: slideAnim}],
              }}>
              {/* Soft-tinted Intro Tip Banner */}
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
                    name="bulb-outline"
                    size={18}
                    color={colors.primaryStart}
                  />
                  <View style={styles.bannerTipTextCol}>
                    <Text
                      style={[
                        styles.bannerTitle,
                        {color: colors.textPrimary},
                      ]}>
                      Master the First 90 Seconds
                    </Text>
                    <Text
                      style={[
                        styles.bannerDesc,
                        {color: colors.textSecondary},
                      ]}>
                      Practice your opening pitch, get pacing & delivery feedback, and unlock a Gold Standard rewrite.
                    </Text>
                  </View>
                </View>
              </View>

              {/* Step 1: Experience Level */}
              <View style={styles.sectionHeader}>
                <View
                  style={[styles.stepBadge, {backgroundColor: colors.accentTint}]}>
                  <Text style={[styles.stepBadgeText, {color: colors.accent}]}>
                    1
                  </Text>
                </View>
                <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                  Experience Level
                </Text>
              </View>
              <Text style={[styles.sectionHint, {color: colors.textSecondary}]}>
                Scoring adapts to early-career projects or senior impact metrics.
              </Text>

              <View style={styles.cardsRow}>
                {[
                  {
                    key: 'fresher' as const,
                    icon: 'school-outline',
                    title: 'Fresher / Entry',
                    desc: 'Grads & juniors. Focus on academic foundation, projects & curiosity.',
                  },
                  {
                    key: 'experienced' as const,
                    icon: 'briefcase-outline',
                    title: 'Experienced Pro',
                    desc: 'Industry pros. Focus on business metrics, ownership & leadership.',
                  },
                ].map(item => {
                  const active = experienceLevel === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[
                        styles.optionCard,
                        cardShadowStyle,
                        {
                          backgroundColor: cardSurface,
                          borderColor: active
                            ? colors.primaryStart
                            : cardBorder,
                        },
                      ]}
                      activeOpacity={0.85}
                      onPress={() => setExperienceLevel(item.key)}>
                      <View style={styles.optionCardTop}>
                        <View
                          style={[
                            styles.iconCircle,
                            {
                              backgroundColor: active
                                ? colors.accentTint
                                : colors.bgInput,
                            },
                          ]}>
                          <Icon
                            name={item.icon}
                            size={22}
                            color={
                              active
                                ? colors.primaryStart
                                : colors.textSecondary
                            }
                          />
                        </View>
                        {active && (
                          <View
                            style={[
                              styles.checkBadge,
                              {backgroundColor: colors.primaryStart},
                            ]}>
                            <Icon name="checkmark" size={12} color="#FFFFFF" />
                          </View>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.optionTitle,
                          {color: colors.textPrimary},
                        ]}>
                        {item.title}
                      </Text>
                      <Text
                        style={[
                          styles.optionDesc,
                          {color: colors.textSecondary},
                        ]}>
                        {item.desc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Step 2: Practice Mode */}
              <View style={[styles.sectionHeader, styles.sectionTopGap]}>
                <View
                  style={[styles.stepBadge, {backgroundColor: colors.accentTint}]}>
                  <Text style={[styles.stepBadgeText, {color: colors.accent}]}>
                    2
                  </Text>
                </View>
                <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                  Practice Mode
                </Text>
              </View>
              <Text style={[styles.sectionHint, {color: colors.textSecondary}]}>
                Full video simulation or quick microphone-only voice drill.
              </Text>

              <View style={styles.cardsRow}>
                {[
                  {
                    key: 'video' as const,
                    icon: 'videocam-outline',
                    title: 'Video + Audio',
                    desc: 'Camera eye contact, presence & verbal pitch delivery.',
                  },
                  {
                    key: 'audio' as const,
                    icon: 'mic-outline',
                    title: 'Audio Only',
                    desc: 'Microphone drill focused on clarity, tone & pacing.',
                  },
                ].map(item => {
                  const active = recordingMode === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[
                        styles.optionCard,
                        cardShadowStyle,
                        {
                          backgroundColor: cardSurface,
                          borderColor: active
                            ? colors.primaryStart
                            : cardBorder,
                        },
                      ]}
                      activeOpacity={0.85}
                      onPress={() => setRecordingMode(item.key)}>
                      <View style={styles.optionCardTop}>
                        <View
                          style={[
                            styles.iconCircle,
                            {
                              backgroundColor: active
                                ? colors.accentTint
                                : colors.bgInput,
                            },
                          ]}>
                          <Icon
                            name={item.icon}
                            size={22}
                            color={
                              active
                                ? colors.primaryStart
                                : colors.textSecondary
                            }
                          />
                        </View>
                        {active && (
                          <View
                            style={[
                              styles.checkBadge,
                              {backgroundColor: colors.primaryStart},
                            ]}>
                            <Icon name="checkmark" size={12} color="#FFFFFF" />
                          </View>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.optionTitle,
                          {color: colors.textPrimary},
                        ]}>
                        {item.title}
                      </Text>
                      <Text
                        style={[
                          styles.optionDesc,
                          {color: colors.textSecondary},
                        ]}>
                        {item.desc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Step 3: Target Role */}
              <View style={[styles.sectionHeader, styles.sectionTopGap]}>
                <View
                  style={[styles.stepBadge, {backgroundColor: colors.accentTint}]}>
                  <Text style={[styles.stepBadgeText, {color: colors.accent}]}>
                    3
                  </Text>
                </View>
                <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                  Target Job Role
                </Text>
              </View>

              <View
                style={[
                  styles.inputWrapper,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: focusedRole
                      ? colors.primaryStart
                      : cardBorder,
                  },
                ]}>
                <Icon
                  name="briefcase-outline"
                  size={18}
                  color={focusedRole ? colors.primaryStart : colors.textMuted}
                  style={styles.inputIcon}
                />
                <TextInput
                  value={targetRole}
                  onFocus={() => setFocusedRole(true)}
                  onBlur={() => setFocusedRole(false)}
                  onChangeText={setTargetRole}
                  placeholder="e.g. React Native Engineer"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {color: colors.textPrimary}]}
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillsContainer}>
                {QUICK_ROLES.map(role => {
                  const selected = targetRole === role;
                  return (
                    <TouchableOpacity
                      key={role}
                      style={[
                        styles.rolePill,
                        {
                          backgroundColor: selected
                            ? colors.primaryStart
                            : colors.bgCard,
                          borderColor: selected
                            ? colors.primaryStart
                            : colors.border,
                        },
                      ]}
                      activeOpacity={0.75}
                      onPress={() => setTargetRole(role)}>
                      <Text
                        style={[
                          styles.rolePillText,
                          {
                            color: selected ? '#FFFFFF' : colors.textSecondary,
                            fontFamily: selected ? FONTS.bold : FONTS.medium,
                          },
                        ]}>
                        {role}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Formula Blueprint */}
              <View
                style={[
                  styles.guideCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.guideCardHeader}>
                  <View
                    style={[
                      styles.guideIconWell,
                      {backgroundColor: colors.accentTint},
                    ]}>
                    <Icon
                      name="timer-outline"
                      size={16}
                      color={colors.primaryStart}
                    />
                  </View>
                  <Text
                    style={[styles.guideCardTitle, {color: colors.textPrimary}]}>
                    60–90 Second Blueprint
                  </Text>
                </View>

                {[
                  {
                    title: '1. The Hook (15–20s)',
                    body: 'Who you are, current background or degree, and core specialty.',
                  },
                  {
                    title: '2. The Impact (35–45s)',
                    body:
                      experienceLevel === 'fresher'
                        ? 'Highlight 1 standout project, tech stack used, and the problem solved.'
                        : 'Share 1 key career achievement with quantifiable metrics & ownership.',
                  },
                  {
                    title: '3. Forward Pitch (15–20s)',
                    body: 'Why this role excites you and how you will create immediate value.',
                  },
                ].map(step => (
                  <View key={step.title} style={styles.guideItem}>
                    <View
                      style={[
                        styles.guideItemDot,
                        {backgroundColor: colors.primaryStart},
                      ]}
                    />
                    <Text
                      style={[
                        styles.guideItemText,
                        {color: colors.textSecondary},
                      ]}>
                      <Text
                        style={[
                          styles.guideItemLead,
                          {color: colors.textPrimary},
                        ]}>
                        {step.title}:{' '}
                      </Text>
                      {step.body}
                    </Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Bottom Footer */}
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
            style={styles.startButton}
            activeOpacity={0.88}
            onPress={handleStartDrill}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              style={styles.startButtonGradient}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}>
              <Icon
                name={recordingMode === 'video' ? 'videocam' : 'mic'}
                size={19}
                color="#FFFFFF"
              />
              <Text style={styles.startButtonText}>
                Enter Recording Studio
              </Text>
              <Icon name="arrow-forward" size={18} color="#FFFFFF" />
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
  heroBanner: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.lg,
  },
  bannerTipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerTipTextCol: {
    flex: 1,
  },
  bannerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    lineHeight: 21,
    marginBottom: 3,
  },
  bannerDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTopGap: {
    marginTop: SPACING.lg,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  stepBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
  },
  sectionHint: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginBottom: SPACING.sm + 4,
    marginLeft: 33,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
  },
  optionCard: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: SPACING.md - 2,
    minHeight: 136,
  },
  optionCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    marginBottom: 4,
  },
  optionDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    lineHeight: 16,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 4,
    height: 48,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs + 2,
  },
  inputIcon: {
    marginRight: 9,
  },
  input: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 14,
    padding: 0,
  },
  pillsContainer: {
    paddingVertical: 6,
    gap: 8,
    marginBottom: SPACING.sm,
  },
  rolePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  rolePillText: {
    fontSize: 12,
  },
  guideCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    marginTop: SPACING.md,
  },
  guideCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.xs + 2,
  },
  guideIconWell: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    marginLeft: 9,
  },
  guideItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 9,
  },
  guideItemDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    marginRight: 9,
  },
  guideItemText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  guideItemLead: {
    fontFamily: FONTS.semiBold,
  },
  footer: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  startButton: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  startButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    gap: 8,
    paddingHorizontal: SPACING.md,
  },
  startButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});

export default InterviewSetupScreen;
