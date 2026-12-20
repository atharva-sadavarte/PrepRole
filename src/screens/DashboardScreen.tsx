import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
  ScrollView,
  Image,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import LanguagePickerModal from '../components/LanguagePickerModal';
import { SPACING, RADIUS, FONTS } from '../lib/theme';
import { getUserAnalyses } from '../services/resumeService';
import { getUserJourneys } from '../services/interviewCoachService';
import { getPersonalPitches } from '../services/pitchTrainerService';
import { getUserInterviewSessions } from '../services/interviewSessionService';
import {
  computeReadinessMetrics,
  getPracticeStreakDays,
  ReadinessSummary,
} from '../services/readinessService';
import { ResumeAnalysisRecord } from '../types/resume';
import { useQuota } from '../context/QuotaContext';
import PaywallModal from '../components/PaywallModal';
import OnboardingScreen from './OnboardingScreen';
import Icon from '../components/Icon';
import type { Session } from '@supabase/supabase-js';

interface DashboardScreenProps {
  session: Session;
  navigation: any;
}

type EmblemKind = 'interview' | 'pitch' | 'drill' | 'guide';

interface ExploreTileItem {
  key: EmblemKind;
  title: string;
  desc: string;
  topPill?: string;
  topPillSolid?: string;
  bottomPill?: string;
  bottomPillIcon?: string;
  bottomPillBg?: string;
  onPress: () => void;
}

interface FeaturedStarterCard {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  metaLeftIcon: string;
  metaLeftText: string;
  metaRightIcon: string;
  metaRightText: string;
  emblemIcon: string;
  ctaLabel: string;
  ctaVariant: 'solid' | 'outline';
  onPress: () => void;
}

const FeatureEmblem: React.FC<{ kind: EmblemKind }> = ({ kind }) => {
  const { colors, isDark } = useTheme();
  const baseWellBg = isDark ? colors.bgCardLight : colors.accentSoft;

  if (kind === 'interview') {
    return (
      <View style={styles.emblemBox}>
        <View style={[styles.emblemBackdrop, { backgroundColor: baseWellBg }]} />
        <Icon
          name="chatbubbles"
          size={30}
          color={colors.primaryStart}
          style={styles.emblemMainIcon}
        />
        <View
          style={[
            styles.emblemCornerBadge,
            {
              backgroundColor: colors.primaryEnd,
              borderColor: colors.bgCard,
            },
          ]}>
          <Icon name="person" size={11} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  if (kind === 'pitch') {
    return (
      <View style={styles.emblemBox}>
        <View style={[styles.emblemBackdrop, { backgroundColor: baseWellBg }]} />
        <Icon
          name="easel"
          size={30}
          color={colors.primaryStart}
          style={styles.emblemMainIcon}
        />
        <View
          style={[
            styles.emblemCornerBadge,
            {
              backgroundColor: colors.warning,
              borderColor: colors.bgCard,
            },
          ]}>
          <Icon name="stats-chart" size={10} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  if (kind === 'drill') {
    return (
      <View style={styles.emblemBox}>
        <View style={[styles.emblemBackdrop, { backgroundColor: baseWellBg }]} />
        <Icon
          name="mic"
          size={30}
          color={colors.primaryStart}
          style={styles.emblemMainIcon}
        />
        <View
          style={[
            styles.emblemCornerBadge,
            {
              backgroundColor: colors.success,
              borderColor: colors.bgCard,
            },
          ]}>
          <Icon name="timer-outline" size={11} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.emblemBox}>
      <View style={[styles.emblemBackdrop, { backgroundColor: baseWellBg }]} />
      <Icon
        name="compass"
        size={30}
        color={colors.primaryStart}
        style={styles.emblemMainIcon}
      />
      <View
        style={[
          styles.emblemCornerBadge,
          {
            backgroundColor: colors.accent,
            borderColor: colors.bgCard,
          },
        ]}>
        <Icon name="sparkles" size={10} color="#FFFFFF" />
      </View>
    </View>
  );
};

const DashboardScreen = ({ session, navigation }: DashboardScreenProps) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    language: appLanguage,
    languageOption,
    setLanguage: setAppLanguage,
    t,
  } = useLanguage();
  const {
    isPro,
    creditsRemaining,
    refreshQuota,
    showPaywall,
    paywallReason,
    openPaywall,
    closePaywall,
  } = useQuota();

  const [recentScans, setRecentScans] = useState<ResumeAnalysisRecord[]>([]);
  const [featuredOpen, setFeaturedOpen] = useState(true);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const [activeJourneyCount, setActiveJourneyCount] = useState(0);
  const [completedJourneyCount, setCompletedJourneyCount] = useState(0);
  const [savedPitchCount, setSavedPitchCount] = useState(0);
  const [hasPitchDraft, setHasPitchDraft] = useState(false);
  const [readiness, setReadiness] = useState<ReadinessSummary | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  const user = session.user;
  const userName =
    user.user_metadata?.full_name || user.user_metadata?.name || t('common.user');

  const loadDashboardData = useCallback(async () => {
    try {
      const [scans, journeys, pitches, sessions, streakDays] =
        await Promise.all([
          getUserAnalyses(session.user.id).catch(() => []),
          getUserJourneys(session.user.id).catch(() => []),
          getPersonalPitches(session.user.id).catch(() => []),
          getUserInterviewSessions(session.user.id).catch(() => []),
          getPracticeStreakDays(session.user.id).catch(() => 0),
        ]);

      setRecentScans(scans);
      setActiveJourneyCount(
        journeys.filter(j => j.status === 'inProgress').length,
      );
      setCompletedJourneyCount(
        journeys.filter(j => j.status === 'completed').length,
      );
      setSavedPitchCount(pitches.filter(p => p.status === 'saved').length);
      setHasPitchDraft(pitches.some(p => p.status === 'draft'));
      setReadiness(
        computeReadinessMetrics(scans, journeys, pitches, sessions, streakDays),
      );

      refreshQuota();
    } catch (err) {
      console.warn('Dashboard data notice:', err);
    }
  }, [session.user.id, refreshQuota]);

  useEffect(() => {
    loadDashboardData();

    const unsubscribe = navigation?.addListener?.('focus', () => {
      loadDashboardData();
    });

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 360,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 360,
        useNativeDriver: true,
      }),
    ]).start();

    return unsubscribe;
  }, [loadDashboardData, navigation, fadeAnim, slideAnim]);

  const handlePlanPress = () => {
    if (isPro) {
      Alert.alert(
        t('dashboard.proActiveTitle'),
        t('dashboard.proActiveMsg'),
        [
          {
            text: t('dashboard.subDetails'),
            onPress: () => openPaywall('pro_info'),
          },
          { text: t('common.awesome'), style: 'default' },
        ],
      );
    } else {
      openPaywall(creditsRemaining === 0 ? 'out_of_credits' : 'upgrade');
    }
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  };

  const getScoreTone = (score: number) => {
    if (score >= 80) {
      return {
        bg: colors.successSoft,
        border: colors.successBorder,
        text: colors.success,
      };
    }
    if (score >= 65) {
      return {
        bg: colors.warningSoft,
        border: colors.warningBorder,
        text: colors.warning,
      };
    }
    return {
      bg: colors.errorSoft,
      border: colors.errorBorder,
      text: colors.error,
    };
  };

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 12,
  );

  // Frosted surface palette tuned to PrepRole's theme tokens (Wadhwani ss_1/ss_5 style)
  const { cardSurface, cardBorder } = getWadhwaniSurface(colors, isDark);

  const exploreItems: ExploreTileItem[] = [
    {
      key: 'interview',
      title: t('dashboard.tileCoachTitle'),
      desc: t('dashboard.tileCoachDesc'),
      topPill:
        activeJourneyCount > 0
          ? t('dashboard.tileCoachActive', { count: activeJourneyCount })
          : t('dashboard.tileCoachRounds'),
      topPillSolid: colors.primaryEnd,
      bottomPill:
        completedJourneyCount > 0
          ? t('dashboard.tileCoachDone', { count: completedJourneyCount })
          : undefined,
      bottomPillIcon: 'checkmark-circle',
      bottomPillBg: colors.warning,
      onPress: () =>
        navigation.navigate('InterviewCoach', { resumeOngoingFromMenu: true }),
    },
    {
      key: 'pitch',
      title: t('dashboard.tilePitchTitle'),
      desc: t('dashboard.tilePitchDesc'),
      topPill: hasPitchDraft ? t('dashboard.tilePitchDraft') : undefined,
      topPillSolid: colors.warning,
      bottomPill:
        savedPitchCount > 0
          ? t('dashboard.tilePitchSaved', { count: savedPitchCount })
          : t('dashboard.tilePitchRewrite'),
      bottomPillIcon: savedPitchCount > 0 ? 'ribbon' : 'sparkles',
      bottomPillBg: colors.primaryStart,
      onPress: () => navigation.navigate('PitchTrainerMain'),
    },
    {
      key: 'drill',
      title: t('dashboard.tileDrillTitle'),
      desc: t('dashboard.tileDrillDesc'),
      bottomPill: t('dashboard.tileDrillModes'),
      bottomPillIcon: 'mic',
      bottomPillBg: colors.success,
      onPress: () => navigation.navigate('InterviewSetup'),
    },
    {
      key: 'guide',
      title: t('dashboard.tileGuideTitle'),
      desc: t('dashboard.tileGuideDesc'),
      bottomPill: t('dashboard.tileGuideSteps'),
      bottomPillIcon: 'compass',
      bottomPillBg: colors.accent,
      onPress: () => setShowTourModal(true),
    },
  ];

  const starterCards: FeaturedStarterCard[] = [
    {
      id: 'starter-cv',
      tag: t('dashboard.starter1Tag'),
      title: t('dashboard.starter1Title'),
      subtitle: t('dashboard.starter1Sub'),
      metaLeftIcon: 'document-text-outline',
      metaLeftText: t('dashboard.starter1Left'),
      metaRightIcon: 'analytics-outline',
      metaRightText: t('dashboard.starter1Right'),
      emblemIcon: 'document-text',
      ctaLabel: t('dashboard.starter1Cta'),
      ctaVariant: 'solid',
      onPress: () => navigation.navigate('AnalyzeTab'),
    },
    {
      id: 'starter-interview',
      tag: t('dashboard.starter2Tag'),
      title: t('dashboard.starter2Title'),
      subtitle: t('dashboard.starter2Sub'),
      metaLeftIcon: 'chatbubbles-outline',
      metaLeftText: t('dashboard.starter2Left'),
      metaRightIcon: 'mic-outline',
      metaRightText: t('dashboard.starter2Right'),
      emblemIcon: 'chatbubbles',
      ctaLabel: t('dashboard.starter2Cta'),
      ctaVariant: 'outline',
      onPress: () =>
        navigation.navigate('InterviewCoach', { resumeOngoingFromMenu: true }),
    },
    {
      id: 'starter-pitch',
      tag: t('dashboard.starter3Tag'),
      title: t('dashboard.starter3Title'),
      subtitle: t('dashboard.starter3Sub'),
      metaLeftIcon: 'videocam-outline',
      metaLeftText: t('dashboard.starter3Left'),
      metaRightIcon: 'sparkles-outline',
      metaRightText: t('dashboard.starter3Right'),
      emblemIcon: 'easel',
      ctaLabel: t('dashboard.starter3Cta'),
      ctaVariant: 'outline',
      onPress: () => navigation.navigate('PitchTrainerMain'),
    },
  ];

  const hasSavedScans = recentScans.length > 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.bgDark }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>

        {/* Minimalist Wadhwani-style Top Bar */}
        <View
          style={[
            styles.topBar,
            {
              paddingTop: topInset + SPACING.xs + 4,
            },
          ]}>
          <View style={styles.brandLockup}>
            <Image
              source={require('../assets/brand_icon.png')}
              style={styles.brandLogo}
              resizeMode="contain"
            />
            <Text style={[styles.brandName, { color: colors.textPrimary }]}>
              PrepRole
            </Text>
          </View>

          <View style={styles.topUtilityCluster}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setShowLanguageModal(true)}
              style={[
                styles.quotaChip,
                {
                  backgroundColor: cardSurface,
                  borderColor: colors.border,
                },
              ]}>
              <Icon
                name="language-outline"
                size={13}
                color={colors.primaryStart}
              />
              <Text
                style={[styles.quotaChipText, { color: colors.textPrimary }]}>
                {languageOption.shortCode}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setShowTourModal(true)}
              style={[
                styles.topIconCircle,
                {
                  backgroundColor: cardSurface,
                  borderColor: colors.border,
                },
              ]}>
              <Icon name="help-outline" size={17} color={colors.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.78}
              onPress={handlePlanPress}
              style={[
                styles.quotaChip,
                {
                  backgroundColor:
                    !isPro && creditsRemaining === 0
                      ? colors.errorSoft
                      : cardSurface,
                  borderColor:
                    !isPro && creditsRemaining === 0
                      ? colors.errorBorder
                      : colors.accentBorder,
                },
              ]}>
              <Icon
                name={isPro ? 'diamond' : 'flash'}
                size={12}
                color={
                  !isPro && creditsRemaining === 0
                    ? colors.error
                    : colors.primaryStart
                }
              />
              <Text
                style={[
                  styles.quotaChipText,
                  {
                    color:
                      !isPro && creditsRemaining === 0
                        ? colors.error
                        : colors.primaryStart,
                  },
                ]}>
                {isPro
                  ? t('common.pro')
                  : creditsRemaining === 0
                    ? t('dashboard.upgrade')
                    : t('dashboard.credits', { count: creditsRemaining })}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + SPACING.xl },
          ]}>
          <Animated.View
            style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
            {/* Centered Prominent Greeting (Wadhwani ss_1/ss_5/ss_6 style) */}
            <View style={styles.welcomeBlock}>
              <Text style={[styles.welcomeEyebrow, { color: colors.textPrimary }]}>
                {t('dashboard.welcomeBack')}
              </Text>
              <Text
                style={[styles.welcomeName, { color: colors.primaryStart }]}
                numberOfLines={1}>
                {userName}
              </Text>
              {readiness && (
                <View
                  style={[
                    styles.readinessPill,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Icon
                    name="pulse-outline"
                    size={14}
                    color={colors.primaryStart}
                  />
                  <Text
                    style={[
                      styles.readinessPillText,
                      { color: colors.textPrimary },
                    ]}>
                    {t('dashboard.readiness', { score: readiness.readinessScore })}
                  </Text>
                  <View
                    style={[
                      styles.readinessDot,
                      { backgroundColor: colors.textMuted },
                    ]}
                  />
                  <Icon
                    name="flame-outline"
                    size={14}
                    color={
                      readiness.streakDays > 0
                        ? colors.warning
                        : colors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.readinessPillSub,
                      { color: colors.textSecondary },
                    ]}>
                    {readiness.streakDays > 0
                      ? t('dashboard.dayStreak', { count: readiness.streakDays })
                      : t('dashboard.pillarsCount', {
                          done: readiness.completedPillars,
                          total: readiness.totalPillars,
                        })}
                  </Text>
                </View>
              )}
            </View>

            {/* Always-Visible Collapsible Featured Carousel (Wadhwani ss_5/ss_6 style) */}
            <View style={styles.carouselSection}>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setFeaturedOpen(prev => !prev)}
                style={styles.carouselHeaderRow}>
                <Icon
                  name={featuredOpen ? 'chevron-down' : 'chevron-forward'}
                  size={17}
                  color={colors.primaryStart}
                />
                <Text
                  style={[styles.carouselTitle, { color: colors.textPrimary }]}>
                  {hasSavedScans
                    ? t('dashboard.recentCvSection')
                    : t('dashboard.starterSection')}
                </Text>
                <View
                  style={[
                    styles.carouselBadge,
                    { backgroundColor: colors.primaryStart },
                  ]}>
                  <Text style={styles.carouselBadgeText}>
                    {hasSavedScans ? recentScans.length : t('dashboard.newBadge')}
                  </Text>
                </View>
              </TouchableOpacity>

              {featuredOpen && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carouselList}>
                  {hasSavedScans
                    ? recentScans.slice(0, 4).map((scan, index) => {
                        const tone = getScoreTone(scan.overall_score || 0);
                        return (
                          <View key={scan.id} style={styles.featuredCardWrap}>
                            <View
                              style={[
                                styles.featuredFloatingTag,
                                { backgroundColor: colors.primaryEnd },
                              ]}>
                              <Text style={styles.featuredFloatingTagText}>
                                {index === 0
                                  ? t('dashboard.latestScan')
                                  : t('dashboard.savedReport')}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.featuredCard,
                                {
                                  backgroundColor: cardSurface,
                                  borderColor: cardBorder,
                                  shadowColor: colors.cardShadow,
                                },
                              ]}>
                              <View style={styles.featuredBodyRow}>
                                <View
                                  style={[
                                    styles.scoreTile,
                                    {
                                      backgroundColor: tone.bg,
                                      borderColor: tone.border,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.scoreTileNum,
                                      { color: tone.text },
                                    ]}>
                                    {scan.overall_score}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.scoreTileUnit,
                                      { color: tone.text },
                                    ]}>
                                    {t('dashboard.atsShort')}
                                  </Text>
                                </View>

                                <View style={styles.featuredInfoCol}>
                                  <Text
                                    style={[
                                      styles.featuredCardTitle,
                                      { color: colors.textPrimary },
                                    ]}
                                    numberOfLines={2}>
                                    {scan.target_role}
                                  </Text>

                                  <View style={styles.featuredMetaRow}>
                                    <View style={styles.featuredMetaItem}>
                                      <Icon
                                        name="calendar-outline"
                                        size={12}
                                        color={colors.primaryStart}
                                      />
                                      <Text
                                        style={[
                                          styles.featuredMetaText,
                                          { color: colors.textSecondary },
                                        ]}>
                                        {formatDate(scan.created_at) ||
                                          t('dashboard.recentBadge')}
                                      </Text>
                                    </View>
                                    <View
                                      style={[
                                        styles.featuredMetaDivider,
                                        { backgroundColor: colors.border },
                                      ]}
                                    />
                                    <View style={styles.featuredMetaItem}>
                                      <Icon
                                        name="ribbon-outline"
                                        size={12}
                                        color={colors.primaryStart}
                                      />
                                      <Text
                                        style={[
                                          styles.featuredMetaText,
                                          { color: colors.textSecondary },
                                        ]}>
                                        {t('dashboard.roleMetric', {
                                          pct: scan.breakdown?.relevance || 0,
                                        })}
                                      </Text>
                                    </View>
                                  </View>
                                </View>
                              </View>

                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() =>
                                  navigation.navigate('CVScoreResult', {
                                    analysis: scan,
                                  })
                                }
                                style={[
                                  styles.featuredPrimaryBtn,
                                  { backgroundColor: colors.primaryStart },
                                ]}>
                                <Text style={styles.featuredPrimaryBtnText}>
                                  {t('dashboard.viewReport')}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })
                    : starterCards.map(card => (
                        <View key={card.id} style={styles.featuredCardWrap}>
                          <View
                            style={[
                              styles.featuredFloatingTag,
                              { backgroundColor: colors.primaryEnd },
                            ]}>
                            <Text style={styles.featuredFloatingTagText}>
                              {card.tag}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.featuredCard,
                              {
                                backgroundColor: cardSurface,
                                borderColor: cardBorder,
                                shadowColor: colors.cardShadow,
                              },
                            ]}>
                            <View style={styles.featuredBodyRow}>
                              <View
                                style={[
                                  styles.starterIconTile,
                                  {
                                    backgroundColor: colors.accentTint,
                                    borderColor: colors.accentBorder,
                                  },
                                ]}>
                                <Icon
                                  name={card.emblemIcon}
                                  size={24}
                                  color={colors.primaryStart}
                                />
                              </View>

                              <View style={styles.featuredInfoCol}>
                                <Text
                                  style={[
                                    styles.featuredCardTitle,
                                    { color: colors.textPrimary },
                                  ]}
                                  numberOfLines={2}>
                                  {card.title}
                                </Text>

                                <View style={styles.featuredMetaRow}>
                                  <View style={styles.featuredMetaItem}>
                                    <Icon
                                      name={card.metaLeftIcon}
                                      size={12}
                                      color={colors.primaryStart}
                                    />
                                    <Text
                                      style={[
                                        styles.featuredMetaText,
                                        { color: colors.textSecondary },
                                      ]}>
                                      {card.metaLeftText}
                                    </Text>
                                  </View>
                                  <View style={styles.featuredMetaDivider} />
                                  <View style={styles.featuredMetaItem}>
                                    <Icon
                                      name={card.metaRightIcon}
                                      size={12}
                                      color={colors.primaryStart}
                                    />
                                    <Text
                                      style={[
                                        styles.featuredMetaText,
                                        { color: colors.textSecondary },
                                      ]}>
                                      {card.metaRightText}
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            </View>

                            {card.ctaVariant === 'solid' ? (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={card.onPress}
                                style={[
                                  styles.featuredPrimaryBtn,
                                  { backgroundColor: colors.primaryStart },
                                ]}>
                                <Text style={styles.featuredPrimaryBtnText}>
                                  {card.ctaLabel}
                                </Text>
                              </TouchableOpacity>
                            ) : (
                              <TouchableOpacity
                                activeOpacity={0.82}
                                onPress={card.onPress}
                                style={[
                                  styles.featuredOutlineBtn,
                                  { borderColor: colors.primaryStart },
                                ]}>
                                <Text
                                  style={[
                                    styles.featuredOutlineBtnText,
                                    { color: colors.primaryStart },
                                  ]}>
                                  {card.ctaLabel}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      ))}
                </ScrollView>
              )}
            </View>

            {/* Explore Things To Do — Wadhwani Frosted 2-Column Illustrated Cards */}
            <View style={styles.exploreSection}>
              <Text
                style={[styles.exploreHeading, { color: colors.textPrimary }]}>
                {t('dashboard.exploreTitle')}
              </Text>

              <View style={styles.bentoGrid}>
                {exploreItems.map(item => (
                  <View key={item.key} style={styles.bentoCell}>
                    <TouchableOpacity
                      activeOpacity={0.82}
                      onPress={item.onPress}
                      style={[
                        styles.bentoCard,
                        {
                          backgroundColor: cardSurface,
                          borderColor: cardBorder,
                          shadowColor: colors.cardShadow,
                        },
                      ]}>
                      {item.topPill && (
                        <View
                          style={[
                            styles.floatingTopPill,
                            {
                              backgroundColor:
                                item.topPillSolid || colors.primaryEnd,
                            },
                          ]}>
                          <Text style={styles.floatingTopPillText}>
                            {item.topPill}
                          </Text>
                        </View>
                      )}

                      <View style={styles.bentoTextCol}>
                        <Text
                          style={[
                            styles.bentoTitle,
                            { color: colors.textPrimary },
                          ]}
                          numberOfLines={2}>
                          {item.title}
                        </Text>
                        <Text
                          style={[
                            styles.bentoDesc,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={3}>
                          {item.desc}
                        </Text>
                      </View>

                      <View style={styles.bentoEmblemAnchor}>
                        <FeatureEmblem kind={item.key} />
                      </View>

                      {item.bottomPill && (
                        <View
                          style={[
                            styles.floatingBottomPill,
                            {
                              backgroundColor:
                                item.bottomPillBg || colors.primaryStart,
                            },
                          ]}>
                          <Icon
                            name={item.bottomPillIcon || 'checkmark-circle'}
                            size={11}
                            color="#FFFFFF"
                          />
                          <Text style={styles.floatingBottomPillText}>
                            {item.bottomPill}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>
        </ScrollView>
      </WadhwaniBackdrop>

      <Modal
        visible={showTourModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowTourModal(false)}>
        <OnboardingScreen
          onFinish={() => setShowTourModal(false)}
          isModalMode={true}
        />
      </Modal>

      <PaywallModal
        visible={showPaywall}
        currentCredits={creditsRemaining}
        isPro={isPro}
        reason={paywallReason}
        onClose={closePaywall}
        onSuccess={refreshQuota}
      />

      <LanguagePickerModal
        visible={showLanguageModal}
        selectedCode={appLanguage}
        subtitle={t('lang.subtitle')}
        onSelect={setAppLanguage}
        onClose={() => setShowLanguageModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md + 4,
    paddingBottom: SPACING.xs + 2,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogo: {
    width: 28,
    height: 28,
  },
  brandName: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  topUtilityCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quotaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    height: 32,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  quotaChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  scrollContent: {
    paddingTop: SPACING.md,
  },
  welcomeBlock: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  welcomeEyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 17,
    marginBottom: 2,
  },
  welcomeName: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  readinessPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  readinessPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  readinessDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
  },
  readinessPillSub: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  carouselSection: {
    marginBottom: SPACING.lg + 2,
  },
  carouselHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md + 4,
    marginBottom: SPACING.sm,
    gap: 6,
  },
  carouselTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
  },
  carouselBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  carouselBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    color: '#FFFFFF',
  },
  carouselList: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: 12,
    paddingBottom: 4,
    gap: SPACING.sm + 4,
  },
  featuredCardWrap: {
    position: 'relative',
  },
  featuredFloatingTag: {
    position: 'absolute',
    top: -10,
    left: 12,
    zIndex: 2,
    paddingHorizontal: 10,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
  },
  featuredFloatingTagText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    color: '#FFFFFF',
  },
  featuredCard: {
    width: 274,
    borderRadius: RADIUS.lg + 2,
    borderWidth: 1.5,
    padding: SPACING.md,
    paddingTop: SPACING.md + 4,
    justifyContent: 'space-between',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  featuredBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    marginBottom: SPACING.md,
  },
  scoreTile: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreTileNum: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  scoreTileUnit: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  starterIconTile: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredInfoCol: {
    flex: 1,
    gap: 5,
  },
  featuredCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    lineHeight: 19,
  },
  featuredMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  featuredMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  featuredMetaDivider: {
    width: 1,
    height: 11,
  },
  featuredMetaText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  featuredPrimaryBtn: {
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredPrimaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  featuredOutlineBtn: {
    height: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredOutlineBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  exploreSection: {
    paddingHorizontal: SPACING.md + 4,
  },
  exploreHeading: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    marginBottom: SPACING.md,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingTop: 6,
    rowGap: 22,
  },
  bentoCell: {
    width: '48.2%',
  },
  bentoCard: {
    borderRadius: RADIUS.lg + 2,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingTop: 15,
    paddingBottom: 18,
    minHeight: 130,
    position: 'relative',
    justifyContent: 'flex-start',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  floatingTopPill: {
    position: 'absolute',
    top: -10,
    right: 10,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
    zIndex: 2,
  },
  floatingTopPillText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
  bentoTextCol: {
    width: '72%',
    paddingRight: 4,
  },
  bentoTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 18,
    marginBottom: 4,
  },
  bentoDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  bentoEmblemAnchor: {
    position: 'absolute',
    right: 11,
    bottom: 14,
  },
  emblemBox: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  emblemBackdrop: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 14,
  },
  emblemMainIcon: {
    zIndex: 1,
  },
  emblemCornerBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  floatingBottomPill: {
    position: 'absolute',
    bottom: -11,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    zIndex: 2,
  },
  floatingBottomPillText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
});

export default DashboardScreen;
