import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StatusBar,
  Animated,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import Icon from '../../components/Icon';
import type {Session} from '@supabase/supabase-js';
import {
  InterviewJourney,
  SocraticMessage,
  ExperienceTrack,
} from '../../types/interviewCoach';
import {useLanguage} from '../../context/LanguageContext';
import LanguagePickerModal from '../../components/LanguagePickerModal';
import {
  validateJobRoleSocratic,
  generate10RoundQuestions,
  saveInterviewJourney,
  getUserJourneys,
  getLatestInProgressJourney,
  findExistingJourneyForRole,
  deleteInterviewJourney,
  setAutoResumeSuppressed,
} from '../../services/interviewCoachService';
import {getUserAnalyses} from '../../services/resumeService';
import {ResumeAnalysisRecord} from '../../types/resume';
import {
  suggestRolesFromInterests,
  RoleSuggestionItem,
} from '../../services/readinessService';
import {findLanguageOption} from '../../i18n/languages';

const QUICK_COACH_ROLES = [
  'Software Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'Product Manager',
  'UI/UX Designer',
  'Sales Associate',
];

interface InterviewCoachScreenV2Props {
  navigation: any;
  route?: any;
  session: Session;
}

export const InterviewCoachScreenV2: React.FC<InterviewCoachScreenV2Props> = ({
  navigation,
  route,
  session,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const userId = session?.user?.id || 'guest_user';

  const {language: appLanguage, setLanguage: setAppLanguage, t} = useLanguage();
  const [selectedLanguage, setSelectedLanguage] = useState(appLanguage);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const [inputText, setInputText] = useState('');
  const [chatMessages, setChatMessages] = useState<SocraticMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: t('coach.welcomeChat'),
      timestamp: new Date().toISOString(),
    },
  ]);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [confirmedRole, setConfirmedRole] = useState<{
    finalTitle: string;
    jobDescription: string;
    existingJourneyId?: string;
  } | null>(null);
  const [isGeneratingJourney, setIsGeneratingJourney] = useState(false);

  const [journeys, setJourneys] = useState<InterviewJourney[]>([]);
  const [activeTab, setActiveTab] = useState<'ongoing' | 'completed'>(
    'ongoing',
  );
  const [loadingJourneys, setLoadingJourneys] = useState(true);
  const [experienceTrack, setExperienceTrack] =
    useState<ExperienceTrack>('fresher');
  const [latestScan, setLatestScan] = useState<ResumeAnalysisRecord | null>(
    null,
  );
  const [useResumeContext, setUseResumeContext] = useState(true);
  const [projectFocusInput, setProjectFocusInput] = useState('');
  const [showRoleMatcherModal, setShowRoleMatcherModal] = useState(false);
  const [matcherBackground, setMatcherBackground] = useState('');
  const [matcherInterests, setMatcherInterests] = useState('');
  const [matchingRolesLoading, setMatchingRolesLoading] = useState(false);
  const [matchedRoles, setMatchedRoles] = useState<RoleSuggestionItem[]>([]);

  const chatScrollRef = useRef<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const loadJourneysAndCheckResume = useCallback(async () => {
    setLoadingJourneys(true);
    const [list, scans] = await Promise.all([
      getUserJourneys(userId),
      getUserAnalyses(userId).catch(() => []),
    ]);
    setJourneys(list);
    if (scans && scans.length > 0) {
      setLatestScan(scans[0]);
    }
    setLoadingJourneys(false);

    const shouldResume = route?.params?.resumeOngoingFromMenu ?? true;
    if (shouldResume) {
      const latest = await getLatestInProgressJourney(userId);
      if (latest) {
        navigation.navigate('InterviewSession', {
          journeyId: latest.id,
          jobRole: latest.jobRole,
        });
      }
    }
  }, [userId, route?.params?.resumeOngoingFromMenu, navigation]);

  useEffect(() => {
    setSelectedLanguage(appLanguage);
    setChatMessages(prev =>
      prev.length === 1 && prev[0].id.startsWith('welcome')
        ? [{...prev[0], content: t('coach.welcomeChat')}]
        : prev,
    );
  }, [appLanguage, t]);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();

    loadJourneysAndCheckResume();
  }, [fadeAnim, loadJourneysAndCheckResume]);

  const handleLanguageChange = (code: string) => {
    if (chatMessages.length <= 1) {
      setSelectedLanguage(code);
      setAppLanguage(code);
    } else {
      Alert.alert(
        t('lang.switchTitle'),
        t('lang.switchCoachMsg'),
        [
          {text: t('common.cancel'), style: 'cancel'},
          {
            text: t('lang.changeAndReset'),
            style: 'destructive',
            onPress: () => {
              setSelectedLanguage(code);
              setAppLanguage(code);
              setConfirmedRole(null);
              setChatMessages([
                {
                  id: `welcome-${Date.now()}`,
                  role: 'assistant',
                  content: t('lang.updatedCoachMsg'),
                  timestamp: new Date().toISOString(),
                },
              ]);
            },
          },
        ],
      );
    }
    setShowLanguageModal(false);
  };

  const submitRoleInput = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isAiTyping) return;

    const userMsg: SocraticMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    setInputText('');
    setIsAiTyping(true);

    setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({animated: true});
    }, 100);

    try {
      const result = await validateJobRoleSocratic(
        nextMessages,
        text,
        selectedLanguage,
        'India',
      );

      const aiMsg: SocraticMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: result.message,
        timestamp: new Date().toISOString(),
      };
      setChatMessages(prev => [...prev, aiMsg]);

      if (result.end && result.final_title) {
        const existing = await findExistingJourneyForRole(
          userId,
          result.final_title,
        );
        setConfirmedRole({
          finalTitle: result.final_title,
          jobDescription:
            result.jobDescription ||
          t('coach.journeyRoleHint', {role: result.final_title}),
          existingJourneyId: existing?.id,
        });
      }
    } catch (e) {
      console.warn('Socratic role validation error:', e);
    } finally {
      setIsAiTyping(false);
      setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({animated: true});
      }, 100);
    }
  };

  const handleSendMessage = () => submitRoleInput(inputText);

  const handleStartJourney = async () => {
    if (!confirmedRole) return;
    setIsGeneratingJourney(true);

    try {
      const cvActive = Boolean(useResumeContext && latestScan);
      const rounds = await generate10RoundQuestions(
        confirmedRole.finalTitle,
        selectedLanguage,
        'India',
        {
          experienceTrack,
          resumeSummary: cvActive ? latestScan?.summary : undefined,
          matchedSkills: cvActive ? latestScan?.skills_matched : undefined,
          missingSkills: cvActive ? latestScan?.skills_missing : undefined,
          projectFocus: projectFocusInput.trim() || undefined,
        },
      );

      const newJourney: InterviewJourney = {
        id: `journey-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId,
        jobRole: confirmedRole.finalTitle,
        language: selectedLanguage,
        learnerCountry: 'India',
        experienceTrack,
        usedResumeContext: cvActive,
        status: 'inProgress',
        currentRoundNumber: 1,
        rounds,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveInterviewJourney(newJourney);
      await loadJourneysAndCheckResume();

      setIsGeneratingJourney(false);
      navigation.navigate('InterviewSession', {
        journeyId: newJourney.id,
        jobRole: newJourney.jobRole,
        isFirstTimeJobRole: true,
      });
    } catch {
      setIsGeneratingJourney(false);
      Alert.alert(
        t('coach.genFailedTitle'),
        t('coach.genFailedMsg'),
      );
    }
  };

  const handleFindMatchingRoles = async () => {
    setMatchingRolesLoading(true);
    try {
      const suggestions = await suggestRolesFromInterests(
        matcherBackground,
        matcherInterests,
        experienceTrack === 'fresher' ? 'fresher' : 'experienced',
        selectedLanguage,
      );
      setMatchedRoles(suggestions);
    } finally {
      setMatchingRolesLoading(false);
    }
  };

  const handleResumeJourney = (journey: InterviewJourney) => {
    navigation.navigate('InterviewSession', {
      journeyId: journey.id,
      jobRole: journey.jobRole,
    });
  };

  const handleDeleteJourney = (journeyId: string) => {
      Alert.alert(
        t('coach.deleteJourneyTitle'),
        t('coach.deleteJourneyMsg'),
        [
          {text: t('common.cancel'), style: 'cancel'},
          {
            text: t('common.delete'),
            style: 'destructive',
          onPress: async () => {
            await deleteInterviewJourney(userId, journeyId);
            loadJourneysAndCheckResume();
          },
        },
      ],
    );
  };

  const ongoingJourneys = journeys.filter(j => j.status === 'inProgress');
  const completedJourneys = journeys.filter(j => j.status === 'completed');
  const displayedJourneys =
    activeTab === 'ongoing' ? ongoingJourneys : completedJourneys;

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const languagePill = (
    <TouchableOpacity
      onPress={() => setShowLanguageModal(true)}
      style={[
        styles.langPill,
        cardShadowStyle,
        {backgroundColor: cardSurface, borderColor: cardBorder},
      ]}
      activeOpacity={0.75}>
      <Icon name="globe-outline" size={14} color={colors.primaryStart} />
      <Text style={[styles.langPillText, {color: colors.textPrimary}]}>
        {findLanguageOption(selectedLanguage).shortCode}
      </Text>
      <Icon name="chevron-down" size={12} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('coach.title')}
          subtitle={t('coach.subtitle')}
          onBack={() => {
            setAutoResumeSuppressed(true);
            navigation.goBack();
          }}
          rightSlot={languagePill}
        />

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            contentContainerStyle={[
              styles.scrollContent,
              {paddingBottom: Math.max(insets.bottom, 20) + 32},
            ]}
            showsVerticalScrollIndicator={false}>
            <Animated.View style={{opacity: fadeAnim}}>
              {/* Minimalist Overview Tip Strip */}
              <View
                style={[
                  styles.tipBanner,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon
                  name="sparkles-outline"
                  size={17}
                  color={colors.primaryStart}
                />
                <Text
                  style={[styles.tipBannerText, {color: colors.textPrimary}]}>
                  {t('coach.tellRoleSub')}
                </Text>
              </View>

              {/* Socratic Role Finder Card */}
              <View
                style={[
                  styles.card,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.iconCircle,
                      {backgroundColor: colors.accentTint},
                    ]}>
                    <Icon
                      name="chatbubble-ellipses-outline"
                      size={18}
                      color={colors.primaryStart}
                    />
                  </View>
                  <View style={styles.cardTitleCol}>
                    <Text
                      style={[styles.cardTitle, {color: colors.textPrimary}]}>
                      {t('coach.matcherTitle')}
                    </Text>
                    <Text
                      style={[
                        styles.cardSubtitle,
                        {color: colors.textSecondary},
                      ]}>
                      {t('coach.tellRole')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowRoleMatcherModal(true)}
                    activeOpacity={0.75}
                    style={[
                      styles.finderHelpBtn,
                      {
                        backgroundColor: colors.accentTint,
                        borderColor: colors.accentBorder,
                      },
                    ]}>
                    <Icon
                      name="compass-outline"
                      size={13}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.finderHelpText,
                        {color: colors.primaryStart},
                      ]}>
                      {t('coach.helpMePick')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Experience Track Selector (Student / Experienced / Lead) */}
                <View style={styles.trackRow}>
                  {(
                    [
                      {key: 'fresher', label: t('coach.trackFresher')},
                      {key: 'experienced', label: t('coach.trackExperienced')},
                      {key: 'leadership', label: t('coach.trackLeadership')},
                    ] as const
                  ).map(trackItem => {
                    const selected = experienceTrack === trackItem.key;
                    return (
                      <TouchableOpacity
                        key={trackItem.key}
                        activeOpacity={0.8}
                        onPress={() => setExperienceTrack(trackItem.key)}
                        style={[
                          styles.trackChip,
                          {
                            backgroundColor: selected
                              ? colors.primaryStart
                              : colors.bgInput,
                            borderColor: selected
                              ? colors.primaryStart
                              : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.trackChipText,
                            {
                              color: selected
                                ? '#FFFFFF'
                                : colors.textSecondary,
                            },
                          ]}>
                          {trackItem.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {!confirmedRole && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickRolesRow}>
                    {QUICK_COACH_ROLES.map(role => (
                      <TouchableOpacity
                        key={role}
                        disabled={isAiTyping}
                        onPress={() => submitRoleInput(role)}
                        activeOpacity={0.75}
                        style={[
                          styles.quickRoleChip,
                          {
                            backgroundColor: colors.accentTint,
                            borderColor: colors.accentBorder,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.quickRoleText,
                            {color: colors.primaryStart},
                          ]}>
                          {role}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}

                <View
                  style={[
                    styles.chatArea,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}>
                  <ScrollView
                    ref={chatScrollRef}
                    style={styles.chatScroll}
                    contentContainerStyle={styles.chatScrollContent}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator={false}>
                    {chatMessages.map(msg => (
                      <View
                        key={msg.id}
                        style={[
                          styles.chatBubble,
                          msg.role === 'user'
                            ? [
                                styles.userBubble,
                                {backgroundColor: colors.primaryStart},
                              ]
                            : [
                                styles.aiBubble,
                                {
                                  backgroundColor: colors.bgCard,
                                  borderColor: colors.border,
                                },
                              ],
                        ]}>
                        <Text
                          style={[
                            styles.chatBubbleText,
                            {
                              color:
                                msg.role === 'user'
                                  ? '#FFFFFF'
                                  : colors.textPrimary,
                            },
                          ]}>
                          {msg.content}
                        </Text>
                      </View>
                    ))}

                    {isAiTyping && (
                      <View
                        style={[
                          styles.aiBubble,
                          styles.typingBubble,
                          {
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          },
                        ]}>
                        <ActivityIndicator
                          size="small"
                          color={colors.primaryStart}
                        />
                        <Text
                          style={[
                            styles.typingText,
                            {color: colors.textSecondary},
                          ]}>
                          {t('coach.aiThinking')}
                        </Text>
                      </View>
                    )}
                  </ScrollView>

                  <View
                    style={[
                      styles.chatInputBar,
                      {
                        backgroundColor: colors.bgCard,
                        borderTopColor: colors.border,
                      },
                    ]}>
                    <TextInput
                      style={[styles.chatInput, {color: colors.textPrimary}]}
                      placeholder={t('coach.roleInputPlaceholder')}
                      placeholderTextColor={colors.textMuted}
                      value={inputText}
                      onChangeText={setInputText}
                      onSubmitEditing={handleSendMessage}
                      returnKeyType="send"
                    />
                    <TouchableOpacity
                      onPress={handleSendMessage}
                      disabled={!inputText.trim() || isAiTyping}
                      style={[
                        styles.sendBtn,
                        {
                          backgroundColor:
                            inputText.trim() && !isAiTyping
                              ? colors.primaryStart
                              : colors.border,
                        },
                      ]}
                      activeOpacity={0.8}>
                      <Icon name="arrow-up" size={17} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>

                {confirmedRole && (
                  <View
                    style={[
                      styles.confirmedBox,
                      {
                        backgroundColor: colors.successSoft,
                        borderColor: colors.successBorder,
                      },
                    ]}>
                    <View style={styles.confirmedHeader}>
                      <Icon
                        name="checkmark-circle"
                        size={20}
                        color={colors.success}
                      />
                      <View style={styles.confirmedCopy}>
                        <Text
                          style={[
                            styles.confirmedTitle,
                            {color: colors.textPrimary},
                          ]}>
                          {confirmedRole.finalTitle}
                        </Text>
                        <Text
                          style={[
                            styles.confirmedDesc,
                            {color: colors.textSecondary},
                          ]}>
                          {confirmedRole.jobDescription}
                        </Text>
                      </View>
                    </View>

                    {!confirmedRole.existingJourneyId && (
                      <View style={styles.personalizeOptionsBlock}>
                        {latestScan && (
                          <TouchableOpacity
                            onPress={() => setUseResumeContext(prev => !prev)}
                            activeOpacity={0.8}
                            style={[
                              styles.cvContextChip,
                              {
                                backgroundColor: useResumeContext
                                  ? colors.accentTint
                                  : colors.bgCard,
                                borderColor: useResumeContext
                                  ? colors.primaryStart
                                  : colors.border,
                              },
                            ]}>
                            <Icon
                              name={
                                useResumeContext
                                  ? 'checkbox'
                                  : 'square-outline'
                              }
                              size={16}
                              color={
                                useResumeContext
                                  ? colors.primaryStart
                                  : colors.textMuted
                              }
                            />
                            <Text
                              style={[
                                styles.cvContextChipText,
                                {color: colors.textPrimary},
                              ]}
                              numberOfLines={1}>
                              {t('coach.tailorWithCvRole', {
                                role: latestScan.target_role,
                              })}
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TextInput
                          value={projectFocusInput}
                          onChangeText={setProjectFocusInput}
                          placeholder={t('coach.optionalProject')}
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.projectFocusInput,
                            {
                              backgroundColor: colors.bgCard,
                              borderColor: colors.border,
                              color: colors.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    )}

                    {confirmedRole.existingJourneyId ? (
                      <View style={styles.confirmedBtnRow}>
                        <TouchableOpacity
                          style={[
                            styles.primaryActionBtn,
                            {backgroundColor: colors.primaryStart},
                          ]}
                          onPress={() => {
                            const existing = journeys.find(
                              j => j.id === confirmedRole.existingJourneyId,
                            );
                            if (existing) handleResumeJourney(existing);
                          }}
                          activeOpacity={0.85}>
                          <Icon name="play" size={16} color="#FFFFFF" />
                          <Text style={styles.primaryActionBtnText}>
                            {t('coach.resumeJourney')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.confirmedBtnRow}>
                        <TouchableOpacity
                          style={[
                            styles.primaryActionBtn,
                            {backgroundColor: colors.primaryStart},
                          ]}
                          onPress={handleStartJourney}
                          disabled={isGeneratingJourney}
                          activeOpacity={0.85}>
                          {isGeneratingJourney ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <>
                              <Icon name="sparkles" size={16} color="#FFFFFF" />
                              <Text style={styles.primaryActionBtnText}>
                                {t('coach.generateStart')}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.secondaryActionBtn,
                            {
                              backgroundColor: colors.bgCard,
                              borderColor: colors.border,
                            },
                          ]}
                          onPress={() => setConfirmedRole(null)}
                          activeOpacity={0.75}>
                          <Text
                            style={[
                              styles.secondaryActionBtnText,
                              {color: colors.textSecondary},
                            ]}>
                            {t('common.change')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </View>

              {/* Recent Journeys Section */}
              <View style={styles.recentSection}>
                <Text
                  style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                  {t('coach.yourJourneys')}
                </Text>
                <View
                  style={[
                    styles.tabBar,
                    {borderBottomColor: colors.border},
                  ]}>
                  {(
                    [
                      {
                        key: 'ongoing',
                        label: t('coach.tabOngoing', {
                          count: ongoingJourneys.length,
                        }),
                      },
                      {
                        key: 'completed',
                        label: t('coach.tabCompleted', {
                          count: completedJourneys.length,
                        }),
                      },
                    ] as const
                  ).map(tab => {
                    const active = activeTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[
                          styles.tabItem,
                          active && {borderBottomColor: colors.primaryStart},
                        ]}
                        onPress={() => setActiveTab(tab.key)}>
                        <Text
                          style={[
                            styles.tabItemText,
                            {
                              color: active
                                ? colors.textPrimary
                                : colors.textSecondary,
                              fontFamily: active ? FONTS.bold : FONTS.medium,
                            },
                          ]}>
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {loadingJourneys ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.primaryStart}
                    style={styles.listLoader}
                  />
                ) : displayedJourneys.length === 0 ? (
                  <View
                    style={[
                      styles.emptyStateCard,
                      cardShadowStyle,
                      {
                        backgroundColor: cardSurface,
                        borderColor: cardBorder,
                      },
                    ]}>
                    <View
                      style={[
                        styles.emptyIconCircle,
                        {backgroundColor: colors.accentTint},
                      ]}>
                      <Icon
                        name="briefcase-outline"
                        size={26}
                        color={colors.accent}
                      />
                    </View>
                    <Text
                      style={[styles.emptyTitle, {color: colors.textPrimary}]}>
                      {activeTab === 'ongoing'
                        ? t('coach.emptyOngoingTitle')
                        : t('coach.emptyCompletedTitle')}
                    </Text>
                    <Text
                      style={[
                        styles.emptySubtitle,
                        {color: colors.textSecondary},
                      ]}>
                      {activeTab === 'ongoing'
                        ? t('coach.emptyOngoing')
                        : t('coach.emptyCompleted')}
                    </Text>
                  </View>
                ) : (
                  displayedJourneys.map(j => {
                    const passedCount = j.rounds.filter(
                      r => r.status === 'completed' || r.status === 'skipped',
                    ).length;
                    const progressPct = Math.round((passedCount / 10) * 100);

                    return (
                      <View
                        key={j.id}
                        style={[
                          styles.journeyCard,
                          cardShadowStyle,
                          {
                            backgroundColor: cardSurface,
                            borderColor: cardBorder,
                          },
                        ]}>
                        <View style={styles.journeyCardTop}>
                          <View style={styles.journeyTitleCol}>
                            <Text
                              style={[
                                styles.journeyRole,
                                {color: colors.textPrimary},
                              ]}>
                              {j.jobRole}
                            </Text>
                            <Text
                              style={[
                                styles.journeyMeta,
                                {color: colors.textSecondary},
                              ]}>
                              {t('coach.roundCounter', {
                                current: j.currentRoundNumber,
                              })}{' '}
                              •{' '}
                              {(() => {
                                const r = j.rounds[j.currentRoundNumber - 1];
                                if (!r) return t('coach.levelWarmup');
                                if (r.roundNumber === 10)
                                  return t('coach.levelReal');
                                if (r.level === 'warmup')
                                  return t('coach.levelWarmup');
                                if (r.level === 'easy')
                                  return t('coach.levelEasy');
                                if (r.level === 'medium')
                                  return t('coach.levelMedium');
                                return t('coach.levelHard');
                              })()}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleDeleteJourney(j.id)}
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
                        </View>

                        <View
                          style={[
                            styles.progressBarBg,
                            {backgroundColor: colors.bgInput},
                          ]}>
                          <View
                            style={[
                              styles.progressBarFill,
                              {
                                width: `${progressPct}%`,
                                backgroundColor: colors.primaryStart,
                              },
                            ]}
                          />
                        </View>

                        <View style={styles.journeyCardBottom}>
                          <Text
                            style={[
                              styles.progressText,
                              {color: colors.textMuted},
                            ]}>
                            {t('coach.roundsCompletedPct', {
                              count: passedCount,
                              pct: progressPct,
                            })}
                          </Text>
                          <TouchableOpacity
                            style={[
                              styles.resumeBtn,
                              {backgroundColor: colors.primaryStart},
                            ]}
                            onPress={() => handleResumeJourney(j)}
                            activeOpacity={0.82}>
                            <Text style={styles.resumeBtnText}>
                              {j.status === 'completed'
                                ? t('common.review')
                                : t('common.resume')}
                            </Text>
                            <Icon
                              name="arrow-forward"
                              size={14}
                              color="#FFFFFF"
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </WadhwaniBackdrop>

      <LanguagePickerModal
        visible={showLanguageModal}
        selectedCode={selectedLanguage}
        subtitle={t('lang.subtitle')}
        onSelect={handleLanguageChange}
        onClose={() => setShowLanguageModal(false)}
      />

      {/* Role Explorer Modal for Students / Switchers */}
      <Modal visible={showRoleMatcherModal} transparent animationType="fade">
        <View style={[styles.modalOverlay, {backgroundColor: colors.overlay}]}>
          <View
            style={[
              styles.langModalContent,
              {backgroundColor: colors.bgCard, borderColor: colors.border},
            ]}>
            <View style={styles.matcherHeaderRow}>
              <Text style={[styles.modalTitle, {color: colors.textPrimary}]}>
                {t('coach.matcherTitle')}
              </Text>
              <TouchableOpacity
                onPress={() => setShowRoleMatcherModal(false)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.modalSub, {color: colors.textSecondary}]}>
              {t('coach.matcherSub')}
            </Text>
            <TextInput
              value={matcherBackground}
              onChangeText={setMatcherBackground}
              placeholder={t('coach.matcherBgPlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.matcherInput,
                {
                  backgroundColor: colors.bgInput,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={matcherInterests}
              onChangeText={setMatcherInterests}
              placeholder={t('coach.matcherIntPlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.matcherInput,
                {
                  backgroundColor: colors.bgInput,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleFindMatchingRoles}
              disabled={matchingRolesLoading}
              activeOpacity={0.85}
              style={[
                styles.matcherFindBtn,
                {backgroundColor: colors.primaryStart},
              ]}>
              {matchingRolesLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.matcherFindBtnText}>
                  {t('coach.suggestRolesBtn')}
                </Text>
              )}
            </TouchableOpacity>

            {matchedRoles.map(item => (
              <TouchableOpacity
                key={item.role}
                activeOpacity={0.8}
                onPress={() => {
                  setShowRoleMatcherModal(false);
                  submitRoleInput(item.role);
                }}
                style={[
                  styles.matcherResultCard,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <View style={styles.matcherResultTop}>
                  <Text
                    style={[
                      styles.matcherRoleTitle,
                      {color: colors.primaryStart},
                    ]}>
                    {item.role}
                  </Text>
                  <Icon
                    name="arrow-forward-circle"
                    size={18}
                    color={colors.primaryStart}
                  />
                </View>
                <Text
                  style={[styles.matcherFitText, {color: colors.textPrimary}]}>
                  {item.fitReason}
                </Text>
                <Text
                  style={[styles.matcherFocusText, {color: colors.textMuted}]}>
                  {t('coach.matcherFocus', {focus: item.starterFocus})}
                </Text>
              </TouchableOpacity>
            ))}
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
  flex: {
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
  },
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  tipBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONTS.medium,
    lineHeight: 18,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md + 2,
    marginBottom: SPACING.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md - 2,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleCol: {
    flex: 1,
    marginLeft: SPACING.sm + 2,
  },
  cardTitle: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  cardSubtitle: {
    fontSize: 12,
    fontFamily: FONTS.regular,
  },
  finderHelpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  finderHelpText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  trackRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: SPACING.sm + 2,
  },
  trackChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
  },
  trackChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  personalizeOptionsBlock: {
    gap: 8,
    marginBottom: SPACING.sm + 4,
  },
  cvContextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  cvContextChipText: {
    flex: 1,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  projectFocusInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
  },
  matcherHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matcherInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.regular,
    fontSize: 13,
    marginBottom: 8,
  },
  matcherFindBtn: {
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  matcherFindBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  matcherResultCard: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 8,
  },
  matcherResultTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  matcherRoleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  matcherFitText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 2,
  },
  matcherFocusText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  quickRolesRow: {
    gap: 8,
    paddingBottom: SPACING.sm + 2,
  },
  quickRoleChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  quickRoleText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  chatArea: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  chatScroll: {
    maxHeight: 215,
  },
  chatScrollContent: {
    padding: SPACING.sm + 2,
    gap: 8,
  },
  chatBubble: {
    maxWidth: '86%',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md + 2,
  },
  userBubble: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  typingText: {
    fontSize: 12.5,
    fontFamily: FONTS.medium,
  },
  chatBubbleText: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    lineHeight: 19,
  },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  chatInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONTS.regular,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmedBox: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  confirmedHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm + 2,
  },
  confirmedCopy: {
    flex: 1,
    marginLeft: 8,
  },
  confirmedTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  confirmedDesc: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginTop: 2,
    lineHeight: 17,
  },
  confirmedBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: RADIUS.md,
    gap: 6,
  },
  primaryActionBtnText: {
    fontSize: 13.5,
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
  },
  secondaryActionBtn: {
    paddingHorizontal: 14,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  secondaryActionBtnText: {
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
  },
  recentSection: {
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontFamily: FONTS.bold,
    marginBottom: SPACING.xs + 2,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: SPACING.md,
    gap: 20,
  },
  tabItem: {
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabItemText: {
    fontSize: 13.5,
  },
  listLoader: {
    marginTop: 24,
  },
  emptyStateCard: {
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  emptySubtitle: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  journeyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.sm + 2,
  },
  journeyCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  journeyTitleCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  journeyRole: {
    fontSize: 15.5,
    fontFamily: FONTS.bold,
  },
  journeyMeta: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginTop: 2,
  },
  deleteIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginVertical: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  journeyCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  progressText: {
    fontSize: 11.5,
    fontFamily: FONTS.medium,
  },
  resumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  resumeBtnText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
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
  },
  modalSub: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    marginTop: 4,
    marginBottom: 8,
    lineHeight: 18,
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

export default InterviewCoachScreenV2;
