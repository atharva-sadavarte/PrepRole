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
  ActivityIndicator,
  Modal,
  Linking,
  Platform,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { supabase } from '../lib/supabase';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import LanguagePickerModal from '../components/LanguagePickerModal';
import { SPACING, RADIUS, ICON_SIZES, FONTS } from '../lib/theme';
import { getUserAnalyses } from '../services/resumeService';
import {
  restorePurchases,
  logoutPurchases,
  getOfferings,
  findMonthlyPackage,
} from '../services/purchaseService';
import { useQuota } from '../context/QuotaContext';
import PaywallModal from '../components/PaywallModal';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import LegalDocumentModal, {
  LegalDocumentType,
} from '../components/LegalDocumentModal';
import { LEGAL_CONFIG } from '../config/legal';
import type { Session } from '@supabase/supabase-js';

interface ProfileScreenProps {
  session: Session;
  navigation?: any;
}

const ProfileScreen = ({ session, navigation }: ProfileScreenProps) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark, themeSetting, setThemeSetting } = useTheme();
  const {
    language: appLanguage,
    languageOption,
    setLanguage: setAppLanguage,
    t,
  } = useLanguage();
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const {
    isPro,
    creditsRemaining,
    refreshQuota,
    showPaywall,
    paywallReason,
    openPaywall,
    closePaywall,
    monthlyPrice,
  } = useQuota();
  const [displayPrice, setDisplayPrice] = useState<string>(
    monthlyPrice || '$4.99',
  );

  useEffect(() => {
    if (monthlyPrice) {
      setDisplayPrice(monthlyPrice);
    }
  }, [monthlyPrice]);

  useEffect(() => {
    getOfferings().then(pkgs => {
      const mPkg = findMonthlyPackage(pkgs);
      if (mPkg?.product?.priceString) {
        setDisplayPrice(mPkg.product.priceString);
      }
    });
  }, []);

  const [totalScans, setTotalScans] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [avgScore, setAvgScore] = useState(0);

  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [legalModalType, setLegalModalType] =
    useState<LegalDocumentType | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;
  const modalFadeAnim = useRef(new Animated.Value(0)).current;
  const modalScaleAnim = useRef(new Animated.Value(0.92)).current;

  const user = session.user;
  const userName =
    user.user_metadata?.full_name || user.user_metadata?.name || t('common.user');
  const userAvatar = user.user_metadata?.avatar_url;
  const userEmail = user.email;

  const fetchStats = useCallback(async () => {
    try {
      const analyses = await getUserAnalyses(session.user.id);
      setTotalScans(analyses.length);
      if (analyses.length > 0) {
        const scores = analyses.map(a => a.overall_score);
        setBestScore(Math.max(...scores));
        setAvgScore(
          Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
        );
      } else {
        setBestScore(0);
        setAvgScore(0);
      }
    } catch (error) {
      console.error('Error fetching profile stats:', error);
    }
  }, [session.user.id]);

  useEffect(() => {
    fetchStats();
    const unsubscribe = navigation?.addListener?.('focus', () => {
      fetchStats();
      refreshQuota();
    });

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }),
    ]).start();

    return unsubscribe;
  }, [fetchStats, refreshQuota, navigation, fadeAnim, slideAnim]);

  const handleSignOutPress = () => {
    setShowSignOutModal(true);
    Animated.parallel([
      Animated.timing(modalFadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(modalScaleAnim, {
        toValue: 1,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleCancelSignOut = () => {
    if (isSigningOut) return;
    Animated.parallel([
      Animated.timing(modalFadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(modalScaleAnim, {
        toValue: 0.92,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowSignOutModal(false);
    });
  };

  const handleConfirmSignOut = async () => {
    setIsSigningOut(true);
    try {
      try {
        await GoogleSignin.signOut();
      } catch {
        // Ignore if not signed in via Google
      }
      try {
        await logoutPurchases();
      } catch {
        // Ignore RevenueCat logout errors
      }
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Error signing out:', err);
      setIsSigningOut(false);
    }
  };

  const handleRestorePurchases = async () => {
    try {
      const info = await restorePurchases();
      await refreshQuota();
      if (info?.entitlements?.active?.pro) {
        Alert.alert(
          t('profile.subRestoredTitle'),
          t('profile.subRestoredMsg'),
        );
      } else {
        Alert.alert(
          t('profile.noActiveSubTitle'),
          Platform.OS === 'ios'
            ? t('profile.noActiveSubIos')
            : t('profile.noActiveSubAndroid'),
        );
      }
    } catch (err: any) {
      Alert.alert(
        t('profile.restoreErrorTitle'),
        err?.message || t('profile.restoreErrorMsg'),
      );
    }
  };

  const statItems = [
    {
      icon: 'analytics-outline',
      label: t('profile.totalScans'),
      value: totalScans.toString(),
      unit: '',
      tint: colors.accentTint,
      color: colors.accent,
    },
    {
      icon: 'trophy-outline',
      label: t('profile.bestScore'),
      value: bestScore > 0 ? bestScore.toString() : '—',
      unit: bestScore > 0 ? '/100' : '',
      tint: colors.warningSoft,
      color: colors.warning,
    },
    {
      icon: 'trending-up-outline',
      label: t('profile.avgScore'),
      value: avgScore > 0 ? avgScore.toString() : '—',
      unit: avgScore > 0 ? '/100' : '',
      tint: colors.successSoft,
      color: colors.success,
    },
  ];

  const accountMenuItems = [
    {
      icon: 'lock-closed-outline',
      label: t('profile.changePassword'),
      onPress: () => setShowResetModal(true),
    },
    {
      icon: 'refresh-outline',
      label: t('profile.restorePurchases'),
      onPress: handleRestorePurchases,
    },
  ];

  const supportMenuItems = [
    {
      icon: 'shield-checkmark-outline',
      label: t('auth.privacyPolicy'),
      onPress: () => setLegalModalType('privacy'),
    },
    {
      icon: 'document-text-outline',
      label: t('auth.termsOfService'),
      onPress: () => setLegalModalType('terms'),
    },
    {
      icon: 'help-circle-outline',
      label: t('profile.helpSupport'),
      onPress: () => {
        Alert.alert(
          t('profile.helpSupport'),
          t('profile.helpSupportMsg', {
            dev: 'Atharva Sadavarte',
            email: LEGAL_CONFIG.supportEmail,
          }),
          [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('profile.emailSupport'),
              onPress: () =>
                Linking.openURL(
                  `mailto:${LEGAL_CONFIG.supportEmail}?subject=PrepRole%20Support`,
                ),
            },
          ],
        );
      },
    },
  ];

  const { cardSurface, cardBorder, cardShadowStyle } = getWadhwaniSurface(
    colors,
    isDark,
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bgDark }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('profile.title')}
          subtitle={t('profile.subtitle')}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + SPACING.lg },
          ]}>
          {/* Compact Horizontal Identity Card (pure identity — plan lives below) */}
          <Animated.View
            style={[
              styles.profileCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}>
            <View
              style={[
                styles.avatarFrame,
                {
                  borderColor: colors.accentBorder,
                  backgroundColor: colors.bgCardLight,
                },
              ]}>
              {userAvatar ? (
                <Image source={{ uri: userAvatar }} style={styles.avatar} />
              ) : (
                <View
                  style={[
                    styles.avatarPlaceholder,
                    { backgroundColor: colors.accentTint },
                  ]}>
                  <Text
                    style={[
                      styles.avatarInitial,
                      { color: colors.primaryStart },
                    ]}>
                    {userName.charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.identityTextCol}>
              <Text
                style={[styles.userName, { color: colors.textPrimary }]}
                numberOfLines={1}>
                {userName}
              </Text>
              <Text
                style={[styles.userEmail, { color: colors.textSecondary }]}
                numberOfLines={1}>
                {userEmail}
              </Text>
            </View>
          </Animated.View>

          {/* Unified Minimalist 3-Column Stats Strip */}
          <View
            style={[
              styles.statsStripCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            {statItems.map((stat, idx) => (
              <View
                key={idx}
                style={[
                  styles.statCol,
                  idx < statItems.length - 1 && {
                    borderRightWidth: StyleSheet.hairlineWidth,
                    borderRightColor: colors.border,
                  },
                ]}>
                <View style={styles.statValueRow}>
                  <Text
                    style={[styles.statValue, { color: colors.textPrimary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit>
                    {stat.value}
                  </Text>
                  {Boolean(stat.unit) && (
                    <Text
                      style={[styles.statUnit, { color: colors.textMuted }]}>
                      {stat.unit}
                    </Text>
                  )}
                </View>
                <Text
                  style={[styles.statLabel, { color: colors.textSecondary }]}
                  numberOfLines={1}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Subscription Tier Card */}
          <View
            style={[
              styles.planSectionCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: isPro ? colors.accentBorder : cardBorder,
              },
            ]}>
            <View style={styles.planSectionHeader}>
              <View style={styles.planTitleWrap}>
                <View
                  style={[
                    styles.planCrownIcon,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Icon name="diamond" size={16} color={colors.primaryStart} />
                </View>
                <View style={styles.planTitleCopy}>
                  <Text
                    style={[styles.planCardTitle, { color: colors.textPrimary }]}>
                    PrepRole Pro
                  </Text>
                  <Text
                    style={[
                      styles.planCardSubtitle,
                      {
                        color: isPro
                          ? colors.primaryStart
                          : colors.textSecondary,
                      },
                    ]}>
                    {isPro
                      ? t('profile.activeUnlimited')
                      : creditsRemaining === 0
                      ? t('profile.scansLeftUpgrade')
                      : t('profile.scansRemaining', {
                          count: creditsRemaining,
                        })}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.tierPill,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Text
                  style={[
                    styles.tierPillText,
                    { color: isPro ? colors.primaryStart : colors.accent },
                  ]}>
                  {isPro ? t('profile.proActiveBadge') : t('profile.freePlanBadge')}
                </Text>
              </View>
            </View>

            <Text
              style={[styles.planBenefitsText, { color: colors.textSecondary }]}>
              {isPro
                ? t('profile.proUnlimitedDesc')
                : t('profile.freeUpgradeDesc')}
            </Text>

            {isPro ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => openPaywall('pro_info')}
                style={[
                  styles.manageSubButton,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}>
                <Icon
                  name="shield-checkmark"
                  size={15}
                  color={colors.primaryStart}
                />
                <Text
                  style={[
                    styles.manageSubButtonText,
                    { color: colors.textPrimary },
                  ]}>
                  {t('dashboard.subDetails')}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() =>
                  openPaywall(
                    creditsRemaining === 0 ? 'out_of_credits' : 'upgrade',
                  )
                }
                style={[
                  styles.upgradeCtaButton,
                  { backgroundColor: colors.primaryStart },
                ]}>
                <Icon name="diamond" size={16} color="#FFFFFF" />
                <Text style={styles.upgradeCtaText}>
                  {t('profile.upgradePro')} — {displayPrice}
                  {t('paywall.perMonth')}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Appearance & Language Section */}
          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>
            {t('profile.appearanceSection')}
          </Text>
          <View
            style={[
              styles.appearanceCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            <View
              style={[
                styles.themeToggleContainer,
                {
                  backgroundColor: colors.bgInput,
                },
              ]}>
              {(
                [
                  {
                    key: 'system',
                    label: t('profile.themeSystem'),
                    icon: 'phone-portrait-outline',
                  },
                  {
                    key: 'dark',
                    label: t('profile.themeDark'),
                    icon: 'moon-outline',
                  },
                  {
                    key: 'light',
                    label: t('profile.themeLight'),
                    icon: 'sunny-outline',
                  },
                ] as const
              ).map(item => {
                const active = themeSetting === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() => setThemeSetting(item.key)}
                    activeOpacity={0.82}
                    style={[
                      styles.themeOption,
                      active && {
                        backgroundColor: colors.primaryStart,
                      },
                    ]}>
                    <Icon
                      name={item.icon}
                      size={15}
                      color={active ? '#FFFFFF' : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.themeOptionText,
                        {
                          color: active ? '#FFFFFF' : colors.textSecondary,
                          fontFamily: active ? FONTS.bold : FONTS.medium,
                        },
                      ]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => setShowLanguageModal(true)}
              activeOpacity={0.75}
              style={[styles.languageSelectorRow, { borderTopColor: colors.border }]}>
              <View style={styles.menuLeft}>
                <View
                  style={[
                    styles.menuIconWell,
                    { backgroundColor: colors.accentTint },
                  ]}>
                  <Icon
                    name="language-outline"
                    size={18}
                    color={colors.primaryStart}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.menuLabel, { color: colors.textPrimary }]}>
                    {t('profile.appLanguage')}
                  </Text>
                  <Text
                    style={[
                      styles.languageValueSub,
                      { color: colors.textSecondary },
                    ]}>
                    {languageOption.label}
                  </Text>
                </View>
              </View>
              <Icon
                name="chevron-forward"
                size={17}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          {/* Account & Tools Group */}
          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>
            {t('profile.accountToolsSection')}
          </Text>
          <View
            style={[
              styles.groupedCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            {accountMenuItems.map((item, idx) => (
              <TouchableOpacity
                key={item.label}
                style={[
                  styles.groupedRow,
                  idx < accountMenuItems.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
                onPress={item.onPress}
                activeOpacity={0.7}>
                <View style={styles.menuLeft}>
                  <View
                    style={[
                      styles.menuIconWell,
                      { backgroundColor: colors.bgInput },
                    ]}>
                    <Icon
                      name={item.icon}
                      size={18}
                      color={colors.accent}
                    />
                  </View>
                  <Text
                    style={[styles.menuLabel, { color: colors.textPrimary }]}>
                    {item.label}
                  </Text>
                </View>
                <Icon
                  name="chevron-forward"
                  size={17}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Legal & Support Group */}
          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>
            {t('profile.legalSupportSection')}
          </Text>
          <View
            style={[
              styles.groupedCard,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            {supportMenuItems.map((item, idx) => (
              <TouchableOpacity
                key={item.label}
                style={[
                  styles.groupedRow,
                  idx < supportMenuItems.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
                onPress={item.onPress}
                activeOpacity={0.7}>
                <View style={styles.menuLeft}>
                  <View
                    style={[
                      styles.menuIconWell,
                      { backgroundColor: colors.bgInput },
                    ]}>
                    <Icon
                      name={item.icon}
                      size={18}
                      color={colors.textSecondary}
                    />
                  </View>
                  <Text
                    style={[styles.menuLabel, { color: colors.textPrimary }]}>
                    {item.label}
                  </Text>
                </View>
                <Icon
                  name="chevron-forward"
                  size={17}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Sign Out Button */}
          <TouchableOpacity
            onPress={handleSignOutPress}
            style={[
              styles.signOutButton,
              {
                backgroundColor: colors.errorSoft,
                borderColor: colors.errorBorder,
              },
            ]}
            activeOpacity={0.8}>
            <Icon
              name="log-out-outline"
              size={ICON_SIZES.md}
              color={colors.error}
            />
            <Text style={[styles.signOutText, { color: colors.error }]}>
              {t('profile.signOut')}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.versionText, { color: colors.textMuted }]}>
            {t('profile.version')}
          </Text>
        </ScrollView>
      </WadhwaniBackdrop>

      {/* Sign Out Confirmation Modal */}
      <Modal
        visible={showSignOutModal}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={handleCancelSignOut}>
        <Animated.View
          style={[
            styles.modalBackdrop,
            { backgroundColor: colors.overlay, opacity: modalFadeAnim },
          ]}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={handleCancelSignOut}
          />
          <Animated.View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                transform: [{ scale: modalScaleAnim }],
              },
            ]}>
            <View
              style={[
                styles.modalIconCircle,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.errorBorder,
                },
              ]}>
              <Icon name="log-out-outline" size={24} color={colors.error} />
            </View>

            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {t('profile.signOut')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.textSecondary }]}>
              {t('profile.signOutConfirm')}
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[
                  styles.modalCancelBtn,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}
                onPress={handleCancelSignOut}
                activeOpacity={0.75}
                disabled={isSigningOut}>
                <Text
                  style={[
                    styles.modalCancelText,
                    { color: colors.textPrimary },
                  ]}>
                  {t('common.cancel')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: colors.error }]}
                onPress={handleConfirmSignOut}
                activeOpacity={0.82}
                disabled={isSigningOut}>
                {isSigningOut ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>{t('profile.signOut')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>

      <PaywallModal
        visible={showPaywall}
        currentCredits={creditsRemaining}
        isPro={isPro}
        reason={paywallReason}
        onClose={closePaywall}
        onSuccess={refreshQuota}
      />

      <ForgotPasswordModal
        visible={showResetModal}
        initialEmail={userEmail || ''}
        onClose={() => setShowResetModal(false)}
        onSuccess={() => {
          setShowResetModal(false);
          Alert.alert(
            t('forgot.doneTitle'),
            t('profile.passwordUpdatedMsg'),
          );
        }}
      />

      {legalModalType && (
        <LegalDocumentModal
          visible={Boolean(legalModalType)}
          type={legalModalType}
          onClose={() => setLegalModalType(null)}
        />
      )}

      <LanguagePickerModal
        visible={showLanguageModal}
        selectedCode={appLanguage}
        subtitle={t('profile.appLanguageSub')}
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
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg + 2,
    borderWidth: 1.5,
    marginBottom: SPACING.md,
  },
  avatarFrame: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontFamily: FONTS.bold,
    fontSize: 22,
  },
  identityTextCol: {
    flex: 1,
    marginLeft: SPACING.md,
    alignItems: 'flex-start',
  },
  userName: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    marginBottom: 2,
  },
  userEmail: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  statsStripCard: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg + 2,
    borderWidth: 1.5,
    paddingVertical: SPACING.md,
    marginBottom: SPACING.md,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginBottom: 2,
  },
  statValue: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    marginLeft: 1,
  },
  statLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    textAlign: 'center',
  },
  planSectionCard: {
    borderRadius: RADIUS.lg + 2,
    padding: SPACING.md + 2,
    borderWidth: 1.5,
    marginBottom: SPACING.lg,
  },
  planSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs + 2,
  },
  planTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: SPACING.sm,
  },
  planCrownIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  planTitleCopy: {
    marginLeft: SPACING.sm + 2,
    flex: 1,
  },
  planCardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
  },
  planCardSubtitle: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    marginTop: 1,
  },
  tierPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  tierPillText: {
    fontFamily: FONTS.bold,
    fontSize: 9.5,
    letterSpacing: 0.5,
  },
  planBenefitsText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  upgradeCtaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
  },
  upgradeCtaText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  manageSubButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  manageSubButtonText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  groupLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 0.9,
    marginBottom: 8,
    marginLeft: 4,
  },
  appearanceCard: {
    marginBottom: SPACING.lg,
    borderRadius: RADIUS.lg,
    padding: 5,
    borderWidth: 1,
  },
  themeToggleContainer: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    padding: 3,
    gap: 4,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.sm + 2,
  },
  themeOptionText: {
    fontSize: 12.5,
  },
  languageSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.md,
    marginTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.xs + 2,
    paddingBottom: SPACING.xs,
  },
  languageValueSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  groupedCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  groupedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md - 2,
    paddingHorizontal: SPACING.md,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: SPACING.sm,
    gap: SPACING.sm + 4,
  },
  menuIconWell: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    flexShrink: 1,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md + 2,
  },
  signOutText: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
  },
  versionText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
    paddingHorizontal: SPACING.xl,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  modalIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    letterSpacing: -0.3,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  modalMessage: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  modalActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: SPACING.sm + 2,
  },
  modalCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  modalConfirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
});

export default ProfileScreen;
