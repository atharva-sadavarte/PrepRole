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
  Platform,
} from 'react-native';
import LinearGradient from '../components/LinearGradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { SPACING, RADIUS, FONTS } from '../lib/theme';
import { getUserAnalyses } from '../services/resumeService';
import { ResumeAnalysisRecord } from '../types/resume';
import { useQuota } from '../context/QuotaContext';
import PaywallModal from '../components/PaywallModal';
import Icon from '../components/Icon';
import type { Session } from '@supabase/supabase-js';

interface DashboardScreenProps {
  session: Session;
  navigation: any;
}

const DashboardScreen = ({ session, navigation }: DashboardScreenProps) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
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

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  const user = session.user;
  const userName =
    user.user_metadata?.full_name || user.user_metadata?.name || 'User';
  const firstName = userName.split(' ')[0] || userName;
  const userAvatar = user.user_metadata?.avatar_url;

  const loadDashboardData = useCallback(async () => {
    try {
      const scans = await getUserAnalyses(session.user.id);
      setRecentScans(scans);
      refreshQuota();
    } catch (err) {
      console.warn('Dashboard scans notice:', err);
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

  const bestScore =
    recentScans.length > 0
      ? Math.max(...recentScans.map(s => s.overall_score || 0))
      : 0;

  const handleActionPress = (
    key: 'analyze' | 'interview' | 'pitch' | 'drill' | 'history' | 'profile',
  ) => {
    if (key === 'analyze') {
      navigation
        .getParent()
        ?.navigate('AnalyzeTab', { screen: 'CVUploadMain' });
    } else if (key === 'history') {
      navigation
        .getParent()
        ?.navigate('HistoryTab', { screen: 'ScoreHistoryMain' });
    } else if (key === 'profile') {
      navigation.getParent()?.navigate('ProfileTab');
    } else if (key === 'interview') {
      navigation.navigate('InterviewCoach', { resumeOngoingFromMenu: true });
    } else if (key === 'pitch') {
      navigation.navigate('PitchTrainerMain');
    } else if (key === 'drill') {
      navigation.navigate('InterviewSetup');
    }
  };

  const handlePlanPress = () => {
    if (isPro) {
      Alert.alert(
        'PrepRole Pro Active',
        'You have an active Pro subscription with unlimited resume scans, advanced ATS scoring, and interview drills.',
        [
          {
            text: 'Subscription Details',
            onPress: () => openPaywall('pro_info'),
          },
          { text: 'Awesome', style: 'default' },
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

  const exploreItems = [
    {
      key: 'analyze' as const,
      title: 'CV Analyzer',
      desc: 'ATS scoring & bullet rewrites',
      icon: 'document-text-outline',
      iconBg: colors.accentTint,
      iconColor: colors.primaryStart,
      topPill: isPro ? 'PRO' : `${creditsRemaining} left`,
      topPillBg: !isPro && creditsRemaining === 0 ? colors.errorSoft : colors.accentTint,
      topPillColor: !isPro && creditsRemaining === 0 ? colors.error : colors.primaryStart,
      onPress: () => handleActionPress('analyze'),
    },
    {
      key: 'history' as const,
      title: 'Score History',
      desc: 'Compare past resume reports',
      icon: 'time-outline',
      iconBg: colors.successSoft,
      iconColor: colors.success,
      bottomPill: recentScans.length > 0 ? `${recentScans.length} Saved` : undefined,
      bottomPillBg: colors.primaryStart,
      onPress: () => handleActionPress('history'),
    },
    {
      key: 'interview' as const,
      title: 'Interview Coach',
      desc: '10-round AI mock interview',
      icon: 'chatbubbles-outline',
      iconBg: colors.accentTint,
      iconColor: colors.accent,
      onPress: () => handleActionPress('interview'),
    },
    {
      key: 'pitch' as const,
      title: 'Pitch Trainer',
      desc: '6-part elevator pitch studio',
      icon: 'videocam-outline',
      iconBg: colors.warningSoft,
      iconColor: colors.warning,
      onPress: () => handleActionPress('pitch'),
    },
    {
      key: 'drill' as const,
      title: '90-Sec Intro Drill',
      desc: 'Practice pacing & Gold script',
      icon: 'mic-outline',
      iconBg: colors.successSoft,
      iconColor: colors.success,
      onPress: () => handleActionPress('drill'),
    },
    {
      key: 'plan' as const,
      title: isPro ? 'Pro Membership' : 'Credits & Pro',
      desc: isPro ? 'Unlimited scans unlocked' : 'Unlock unlimited AI scans',
      icon: isPro ? 'diamond-outline' : 'flash-outline',
      iconBg: colors.accentTint,
      iconColor: colors.primaryStart,
      bottomPill: !isPro && creditsRemaining === 0 ? 'Upgrade' : undefined,
      bottomPillBg: colors.primaryStart,
      onPress: handlePlanPress,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.bgDark }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <LinearGradient
        colors={[colors.bgDark, colors.gradientMiddle, colors.gradientEnd]}
        style={styles.gradient}>
        {/* Minimalist Top Header (Wadhwani-style) */}
        <View
          style={[
            styles.topBar,
            {
              paddingTop: topInset + SPACING.xs + 4,
              backgroundColor: colors.bgDark,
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

          <View style={styles.topBarActions}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={handlePlanPress}
              style={[
                styles.quotaChip,
                {
                  backgroundColor:
                    !isPro && creditsRemaining === 0
                      ? colors.errorSoft
                      : colors.accentTint,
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
                  ? 'PRO'
                  : creditsRemaining === 0
                    ? 'Upgrade'
                    : `${creditsRemaining} Credits`}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleActionPress('history')}
              activeOpacity={0.75}
              accessibilityLabel="Scan History"
              style={[
                styles.headerCircleBtn,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}>
              <Icon
                name="time-outline"
                size={17}
                color={colors.textSecondary}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleActionPress('profile')}
              activeOpacity={0.8}
              accessibilityLabel="Open Profile">
              <View
                style={[
                  styles.avatarRing,
                  { borderColor: colors.accentBorder, backgroundColor: colors.bgCard },
                ]}>
                {userAvatar ? (
                  <Image source={{ uri: userAvatar }} style={styles.avatarImage} />
                ) : (
                  <View
                    style={[
                      styles.avatarPlaceholder,
                      { backgroundColor: colors.primaryStart },
                    ]}>
                    <Text style={styles.avatarInitial}>
                      {firstName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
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
            {/* Centered Airy Welcome Greeting */}
            <View style={styles.welcomeBlock}>
              <Text style={[styles.welcomeEyebrow, { color: colors.textSecondary }]}>
                Welcome back,
              </Text>
              <Text
                style={[styles.welcomeName, { color: colors.primaryStart }]}
                numberOfLines={1}>
                {userName}
              </Text>
              <Text style={[styles.welcomeMeta, { color: colors.textMuted }]}>
                {bestScore > 0
                  ? `Best ATS Score ${bestScore}/100  •  ${recentScans.length} ${recentScans.length === 1 ? 'Scan' : 'Scans'}`
                  : 'Your minimalist career & interview studio'}
              </Text>
            </View>

            {/* Collapsible Horizontal Quick-Start / Recent Evaluations Strip */}
            <View style={styles.carouselSection}>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setFeaturedOpen(prev => !prev)}
                style={styles.carouselHeaderRow}>
                <Icon
                  name={featuredOpen ? 'chevron-down' : 'chevron-forward'}
                  size={16}
                  color={colors.primaryStart}
                />
                <Text
                  style={[styles.carouselTitle, { color: colors.textPrimary }]}>
                  {recentScans.length > 0
                    ? 'Recent CV Evaluations'
                    : 'Start preparing now'}
                </Text>
                <View
                  style={[
                    styles.carouselBadge,
                    { backgroundColor: colors.accentTint },
                  ]}>
                  <Text
                    style={[
                      styles.carouselBadgeText,
                      { color: colors.primaryStart },
                    ]}>
                    {recentScans.length > 0 ? `${recentScans.length}` : 'New'}
                  </Text>
                </View>
              </TouchableOpacity>

              {featuredOpen && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carouselList}>
                  {recentScans.length > 0 ? (
                    <>
                      {recentScans.slice(0, 4).map((scan, index) => {
                        const tone = getScoreTone(scan.overall_score || 0);
                        return (
                          <View
                            key={scan.id}
                            style={[
                              styles.featuredCard,
                              {
                                backgroundColor: colors.bgCard,
                                borderColor: colors.border,
                              },
                            ]}>
                            <View style={styles.featuredCardTop}>
                              <View
                                style={[
                                  styles.featuredTag,
                                  { backgroundColor: colors.accentTint },
                                ]}>
                                <Text
                                  style={[
                                    styles.featuredTagText,
                                    { color: colors.primaryStart },
                                  ]}>
                                  {index === 0 ? 'Latest Scan' : 'Saved Report'}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.featuredDate,
                                  { color: colors.textMuted },
                                ]}>
                                {formatDate(scan.created_at)}
                              </Text>
                            </View>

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
                                  ATS
                                </Text>
                              </View>

                              <View style={styles.featuredInfoCol}>
                                <Text
                                  style={[
                                    styles.featuredCardTitle,
                                    { color: colors.textPrimary },
                                  ]}
                                  numberOfLines={1}>
                                  {scan.target_role}
                                </Text>
                                <Text
                                  style={[
                                    styles.featuredCardMeta,
                                    { color: colors.textSecondary },
                                  ]}
                                  numberOfLines={1}>
                                  Role {scan.breakdown?.relevance || 0}% · Skills{' '}
                                  {scan.breakdown?.skills || 0}%
                                </Text>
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
                                View Report
                              </Text>
                            </TouchableOpacity>
                          </View>
                        );
                      })}

                      {/* Quick New Scan Card at end of strip */}
                      <View
                        style={[
                          styles.featuredCard,
                          {
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          },
                        ]}>
                        <View style={styles.featuredCardTop}>
                          <View
                            style={[
                              styles.featuredTag,
                              { backgroundColor: colors.accentTint },
                            ]}>
                            <Text
                              style={[
                                styles.featuredTagText,
                                { color: colors.primaryStart },
                              ]}>
                              Quick Action
                            </Text>
                          </View>
                        </View>
                        <View style={styles.featuredBodyRow}>
                          <View
                            style={[
                              styles.scoreTile,
                              {
                                backgroundColor: colors.accentTint,
                                borderColor: colors.accentBorder,
                              },
                            ]}>
                            <Icon
                              name="cloud-upload-outline"
                              size={20}
                              color={colors.primaryStart}
                            />
                          </View>
                          <View style={styles.featuredInfoCol}>
                            <Text
                              style={[
                                styles.featuredCardTitle,
                                { color: colors.textPrimary },
                              ]}
                              numberOfLines={1}>
                              Scan Updated CV
                            </Text>
                            <Text
                              style={[
                                styles.featuredCardMeta,
                                { color: colors.textSecondary },
                              ]}
                              numberOfLines={1}>
                              Instant 4-pillar ATS check
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => handleActionPress('analyze')}
                          style={[
                            styles.featuredOutlineBtn,
                            { borderColor: colors.primaryStart },
                          ]}>
                          <Text
                            style={[
                              styles.featuredOutlineBtnText,
                              { color: colors.primaryStart },
                            ]}>
                            Analyze Resume
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <>
                      <View
                        style={[
                          styles.featuredCard,
                          {
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          },
                        ]}>
                        <View style={styles.featuredCardTop}>
                          <View
                            style={[
                              styles.featuredTag,
                              { backgroundColor: colors.accentTint },
                            ]}>
                            <Text
                              style={[
                                styles.featuredTagText,
                                { color: colors.primaryStart },
                              ]}>
                              Step 1
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.featuredDate,
                              { color: colors.textMuted },
                            ]}>
                            ~30s scan
                          </Text>
                        </View>
                        <View style={styles.featuredBodyRow}>
                          <View
                            style={[
                              styles.scoreTile,
                              {
                                backgroundColor: colors.accentTint,
                                borderColor: colors.accentBorder,
                              },
                            ]}>
                            <Icon
                              name="document-text-outline"
                              size={20}
                              color={colors.primaryStart}
                            />
                          </View>
                          <View style={styles.featuredInfoCol}>
                            <Text
                              style={[
                                styles.featuredCardTitle,
                                { color: colors.textPrimary },
                              ]}
                              numberOfLines={1}>
                              Benchmark Your CV
                            </Text>
                            <Text
                              style={[
                                styles.featuredCardMeta,
                                { color: colors.textSecondary },
                              ]}
                              numberOfLines={1}>
                              ATS score & keyword gaps
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => handleActionPress('analyze')}
                          style={[
                            styles.featuredPrimaryBtn,
                            { backgroundColor: colors.primaryStart },
                          ]}>
                          <Text style={styles.featuredPrimaryBtnText}>
                            Scan Resume
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View
                        style={[
                          styles.featuredCard,
                          {
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          },
                        ]}>
                        <View style={styles.featuredCardTop}>
                          <View
                            style={[
                              styles.featuredTag,
                              { backgroundColor: colors.successSoft },
                            ]}>
                            <Text
                              style={[
                                styles.featuredTagText,
                                { color: colors.success },
                              ]}>
                              Mock Interview
                            </Text>
                          </View>
                        </View>
                        <View style={styles.featuredBodyRow}>
                          <View
                            style={[
                              styles.scoreTile,
                              {
                                backgroundColor: colors.successSoft,
                                borderColor: colors.successBorder,
                              },
                            ]}>
                            <Icon
                              name="chatbubbles-outline"
                              size={20}
                              color={colors.success}
                            />
                          </View>
                          <View style={styles.featuredInfoCol}>
                            <Text
                              style={[
                                styles.featuredCardTitle,
                                { color: colors.textPrimary },
                              ]}
                              numberOfLines={1}>
                              10-Round AI Coach
                            </Text>
                            <Text
                              style={[
                                styles.featuredCardMeta,
                                { color: colors.textSecondary },
                              ]}
                              numberOfLines={1}>
                              Role-tailored voice Q&A
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => handleActionPress('interview')}
                          style={[
                            styles.featuredOutlineBtn,
                            { borderColor: colors.primaryStart },
                          ]}>
                          <Text
                            style={[
                              styles.featuredOutlineBtnText,
                              { color: colors.primaryStart },
                            ]}>
                            Start Practice
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </ScrollView>
              )}
            </View>

            {/* Explore Things To Do — Wadhwani 2-Column Minimalist Bento Grid */}
            <View style={styles.exploreSection}>
              <Text
                style={[styles.exploreHeading, { color: colors.textPrimary }]}>
                Explore things to do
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
                          backgroundColor: colors.bgCard,
                          borderColor: colors.border,
                        },
                      ]}>
                      {item.topPill && (
                        <View
                          style={[
                            styles.floatingTopPill,
                            { backgroundColor: item.topPillBg },
                          ]}>
                          <Text
                            style={[
                              styles.floatingTopPillText,
                              { color: item.topPillColor },
                            ]}>
                            {item.topPill}
                          </Text>
                        </View>
                      )}

                      <View style={styles.bentoCardInner}>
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
                            numberOfLines={2}>
                            {item.desc}
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.bentoIconWell,
                            { backgroundColor: item.iconBg },
                          ]}>
                          <Icon
                            name={item.icon}
                            size={22}
                            color={item.iconColor}
                          />
                        </View>
                      </View>

                      {item.bottomPill && (
                        <View
                          style={[
                            styles.floatingBottomPill,
                            { backgroundColor: item.bottomPillBg },
                          ]}>
                          <Icon
                            name="checkmark-circle"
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
      </LinearGradient>

      <PaywallModal
        visible={showPaywall}
        currentCredits={creditsRemaining}
        isPro={isPro}
        reason={paywallReason}
        onClose={closePaywall}
        onSuccess={refreshQuota}
      />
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md + 4,
    paddingBottom: SPACING.sm,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogo: {
    width: 26,
    height: 26,
  },
  brandName: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quotaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  quotaChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  headerCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 31,
    height: 31,
    borderRadius: 16,
  },
  avatarPlaceholder: {
    width: 31,
    height: 31,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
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
    fontFamily: FONTS.medium,
    fontSize: 15,
    marginBottom: 2,
  },
  welcomeName: {
    fontFamily: FONTS.bold,
    fontSize: 25,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  welcomeMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  carouselSection: {
    marginBottom: SPACING.lg + 2,
  },
  carouselHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md + 4,
    marginBottom: SPACING.sm + 4,
    gap: 6,
  },
  carouselTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  carouselBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  carouselBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  carouselList: {
    paddingHorizontal: SPACING.md + 4,
    gap: SPACING.sm + 4,
  },
  featuredCard: {
    width: 268,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    justifyContent: 'space-between',
  },
  featuredCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm + 2,
  },
  featuredTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  featuredTagText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  featuredDate: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  featuredBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    marginBottom: SPACING.md,
  },
  scoreTile: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreTileNum: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  scoreTileUnit: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  featuredInfoCol: {
    flex: 1,
  },
  featuredCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    marginBottom: 2,
  },
  featuredCardMeta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  featuredPrimaryBtn: {
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredPrimaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  featuredOutlineBtn: {
    height: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredOutlineBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  exploreSection: {
    paddingHorizontal: SPACING.md + 4,
  },
  exploreHeading: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    marginBottom: SPACING.sm + 4,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  bentoCell: {
    width: '48.2%',
  },
  bentoCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 13,
    minHeight: 112,
    justifyContent: 'center',
    position: 'relative',
  },
  floatingTopPill: {
    position: 'absolute',
    top: -8,
    right: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  floatingTopPillText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
  },
  bentoCardInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  bentoTextCol: {
    flex: 1,
  },
  bentoTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    lineHeight: 18,
    marginBottom: 4,
  },
  bentoDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    lineHeight: 15,
  },
  bentoIconWell: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBottomPill: {
    position: 'absolute',
    bottom: -9,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
  },
  floatingBottomPillText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
});

export default DashboardScreen;
