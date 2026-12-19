import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from './LinearGradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PurchasesPackage } from 'react-native-purchases';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { FONTS, RADIUS, SPACING } from '../lib/theme';
import {
  getOfferings,
  purchasePackage,
  restorePurchases,
  findMonthlyPackage,
  findScanPackPackage,
  getLocalizedFallbackPrice,
} from '../services/purchaseService';
import { useQuota } from '../context/QuotaContext';

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  currentCredits?: number;
  isPro?: boolean;
  reason?: 'out_of_credits' | 'upgrade' | 'pro_info';
}

type PlanType = 'monthly' | 'pack';

export const PaywallModal: React.FC<PaywallModalProps> = ({
  visible,
  onClose,
  onSuccess,
  currentCredits,
  isPro = false,
  reason = 'upgrade',
}) => {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const isCompact = screenHeight < 700;
  const { colors } = useTheme();
  const { packages: contextPackages, monthlyPrice: contextMonthlyPrice, packPrice: contextPackPrice } = useQuota();
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('monthly');
  const [loading, setLoading] = useState(false);
  const [packages, setPackages] = useState<PurchasesPackage[]>(contextPackages || []);

  useEffect(() => {
    if (contextPackages && contextPackages.length > 0) {
      setPackages(contextPackages);
    }
  }, [contextPackages]);

  useEffect(() => {
    if (visible) {
      getOfferings().then(pkgs => {
        if (pkgs && pkgs.length > 0) {
          setPackages(pkgs);
        }
      });
    }
  }, [visible]);

  // Robust package matching for RevenueCat Google Play / App Store offerings
  const monthlyPkg = findMonthlyPackage(packages);
  const packPkg = findScanPackPackage(packages);

  const fallbackPrices = getLocalizedFallbackPrice();
  const monthlyPrice =
    monthlyPkg?.product?.priceString || contextMonthlyPrice || fallbackPrices.monthly;
  const packPrice =
    packPkg?.product?.priceString || contextPackPrice || fallbackPrices.pack;

  const handlePurchase = async () => {
    if (isPro) {
      Alert.alert(
        'Pro Active',
        'You already have an active PrepRole Pro subscription with unlimited scans.',
        [{ text: 'Great', onPress: onClose }],
      );
      return;
    }

    setLoading(true);
    try {
      const targetPkg = selectedPlan === 'monthly' ? monthlyPkg : packPkg;

      if (targetPkg) {
        // Trigger real native Google Play Billing dialog
        const result = await purchasePackage(targetPkg);
        setLoading(false);
        if (result.success) {
          Alert.alert(
            selectedPlan === 'monthly' ? 'Upgrade Successful!' : 'Pack Purchased!',
            selectedPlan === 'monthly'
              ? 'Thank you for upgrading to PrepRole Pro! Your account now has full unlimited access.'
              : '5 resume scans have been added to your account balance.',
            [
              {
                text: 'Continue',
                onPress: () => {
                  onClose();
                  onSuccess?.();
                },
              },
            ],
          );
        }
        return;
      }

      // Fallback in dev before App Store / Google Play products are approved
      setTimeout(() => {
        setLoading(false);
        const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
        Alert.alert(
          `${storeName} Billing Ready`,
          selectedPlan === 'monthly'
            ? `RevenueCat initialized. In production, this package initiates your monthly Pro subscription via ${storeName} Billing.`
            : `RevenueCat initialized. In production, this triggers your one-time 5-scan purchase via ${storeName} Billing.`,
          [
            {
              text: 'Simulate Upgrade (Dev)',
              onPress: () => {
                onClose();
                onSuccess?.();
              },
            },
            {
              text: 'Close',
              style: 'cancel',
              onPress: onClose,
            },
          ],
        );
      }, 500);
    } catch (err: any) {
      setLoading(false);
      Alert.alert('Purchase Incomplete', err.message || 'The purchase could not be completed. Please try again.');
    }
  };

  const handleRestore = async () => {
    setLoading(true);
    const info = await restorePurchases();
    setLoading(false);
    if (info?.entitlements?.active?.pro) {
      Alert.alert(
        'Subscription Restored',
        'Your PrepRole Pro subscription has been successfully restored! You now have unlimited scans.',
        [{ text: 'Continue', onPress: () => { onClose(); onSuccess?.(); } }],
      );
    } else {
      Alert.alert(
        'No Active Subscription',
        Platform.OS === 'ios'
          ? 'No active Pro subscription was found for this Apple ID.'
          : 'No active Pro subscription was found for this Google Play account.',
      );
    }
  };

  const modalTitle = isPro
    ? 'PrepRole Pro Active'
    : currentCredits === 0 || reason === 'out_of_credits'
      ? 'Unlock PrepRole Pro'
      : 'Upgrade to PrepRole Pro';

  const modalSubtitle = isPro
    ? 'Your account has active Pro membership with unlimited ATS resume evaluations, role diagnostics, and interview drills.'
    : currentCredits === 0 || reason === 'out_of_credits'
      ? 'You have used all your free resume scans. Upgrade to Pro for unlimited scans, deep keyword diagnostics, and interview drills.'
      : 'Accelerate your job search with unlimited resume scans, advanced keyword optimization, and real-time interview prep.';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + SPACING.md,
            },
          ]}>
          {/* Header Bar */}
          <View style={styles.topBar}>
            <View
              style={[
                styles.dragIndicator,
                { backgroundColor: colors.textMuted },
              ]}
            />
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeButton, { backgroundColor: colors.bgInput }]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {/* Crown / Diamond Badge */}
            <View style={[styles.badgeRow, isCompact && styles.badgeRowCompact]}>
              <View
                style={[
                  styles.crownBadge,
                  isCompact && styles.crownBadgeCompact,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon name="diamond" size={isCompact ? 20 : 22} color={colors.primaryStart} />
              </View>
            </View>

            {/* Title & Subtitle */}
            <Text style={[styles.title, isCompact && styles.titleCompact, { color: colors.textPrimary }]}>
              {modalTitle}
            </Text>
            <Text style={[styles.subtitle, isCompact && styles.subtitleCompact, { color: colors.textSecondary }]}>
              {modalSubtitle}
            </Text>

            {/* Plan 1: Monthly Pro (Best Value) */}
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setSelectedPlan('monthly')}
              style={[
                styles.planCard,
                {
                  backgroundColor:
                    selectedPlan === 'monthly'
                      ? colors.accentTint
                      : colors.bgInput,
                  borderColor:
                    selectedPlan === 'monthly'
                      ? colors.primaryStart
                      : colors.border,
                  borderWidth: selectedPlan === 'monthly' ? 2 : 1,
                },
              ]}>
              <View
                style={[
                  styles.popularTag,
                  { backgroundColor: colors.primaryStart },
                ]}>
                <Text style={styles.popularTagText}>MOST POPULAR</Text>
              </View>

              <View style={styles.planHeader}>
                <View style={styles.radioRow}>
                  <View
                    style={[
                      styles.radioButton,
                      {
                        borderColor:
                          selectedPlan === 'monthly'
                            ? colors.primaryStart
                            : colors.textMuted,
                      },
                    ]}>
                    {selectedPlan === 'monthly' && (
                      <View
                        style={[
                          styles.radioDot,
                          { backgroundColor: colors.primaryStart },
                        ]}
                      />
                    )}
                  </View>
                  <View style={styles.planTitleContainer}>
                    <Text style={[styles.planName, { color: colors.textPrimary }]}>
                      Monthly Pro
                    </Text>
                    <Text style={[styles.planDesc, { color: colors.textSecondary }]}>
                      Unlimited scans & continuous coaching
                    </Text>
                  </View>
                </View>

                <View style={styles.priceCol}>
                  <Text style={[styles.priceAmount, { color: colors.primaryStart }]}>
                    {monthlyPrice}
                  </Text>
                  <Text style={[styles.pricePeriod, { color: colors.textMuted }]}>
                    / month
                  </Text>
                </View>
              </View>

              {/* Feature bullets */}
              <View style={styles.featuresList}>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    Unlimited full ATS resume evaluations
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    Target role matching & keyword gap diagnostics
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    Personalized bullet rewrites with quantified impact
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {Platform.OS === 'ios'
                      ? 'Cancel anytime in Apple App Store settings'
                      : 'Cancel anytime in Google Play Store settings'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Plan 2: 5-Scan Pack */}
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setSelectedPlan('pack')}
              style={[
                styles.planCard,
                styles.planCardSecond,
                {
                  backgroundColor:
                    selectedPlan === 'pack'
                      ? colors.accentTint
                      : colors.bgInput,
                  borderColor:
                    selectedPlan === 'pack'
                      ? colors.primaryStart
                      : colors.border,
                  borderWidth: selectedPlan === 'pack' ? 2 : 1,
                },
              ]}>
              <View style={styles.planHeader}>
                <View style={styles.radioRow}>
                  <View
                    style={[
                      styles.radioButton,
                      {
                        borderColor:
                          selectedPlan === 'pack'
                            ? colors.primaryStart
                            : colors.textMuted,
                      },
                    ]}>
                    {selectedPlan === 'pack' && (
                      <View
                        style={[
                          styles.radioDot,
                          { backgroundColor: colors.primaryStart },
                        ]}
                      />
                    )}
                  </View>
                  <View style={styles.planTitleContainer}>
                    <Text style={[styles.planName, { color: colors.textPrimary }]}>
                      5-Scan Credit Pack
                    </Text>
                    <Text style={[styles.planDesc, { color: colors.textSecondary }]}>
                      One-time top up • Credits never expire
                    </Text>
                  </View>
                </View>

                <View style={styles.priceCol}>
                  <Text style={[styles.priceAmount, { color: colors.primaryStart }]}>
                    {packPrice}
                  </Text>
                  <Text style={[styles.pricePeriod, { color: colors.textMuted }]}>
                    one-time
                  </Text>
                </View>
              </View>

              <View style={styles.featuresList}>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    5 complete AI resume scans & scores
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    No recurring subscription or auto-renew
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Disclaimers */}
            <Text style={[styles.legalText, { color: colors.textMuted }]}>
              {Platform.OS === 'ios'
                ? 'Payment will be charged to your Apple ID account upon confirmation. Subscriptions renew automatically unless cancelled at least 24 hours prior to the end of the current billing period in your Apple Account Settings.'
                : 'Payment will be charged to your Google Play account upon confirmation. Subscriptions renew automatically unless cancelled at least 24 hours prior to the end of the billing period in Google Play settings.'}
            </Text>
          </ScrollView>

          {/* Sticky CTA & Restore Footer */}
          <View style={[styles.stickyFooter, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handlePurchase}
              disabled={loading}
              style={styles.ctaWrapper}>
              <LinearGradient
                colors={[colors.primaryStart, colors.primaryEnd]}
                style={styles.ctaButton}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}>
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Icon name="shield-checkmark" size={18} color="#FFFFFF" />
                    <Text
                      style={styles.ctaText}
                      numberOfLines={1}
                      adjustsFontSizeToFit>
                      {isPro
                        ? 'Pro Subscription Active'
                        : selectedPlan === 'monthly'
                          ? `Get Unlimited Pro • ${monthlyPrice}/mo`
                          : `Get 5 Scans • ${packPrice}`}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleRestore}
              style={styles.restoreRow}>
              <Text style={[styles.restoreText, { color: colors.textMuted }]}>
                Restore Existing Purchases
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '88%',
    paddingHorizontal: SPACING.lg,
  },
  topBar: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
    position: 'relative',
  },
  dragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#888888',
    opacity: 0.4,
  },
  closeButton: {
    position: 'absolute',
    right: 0,
    top: SPACING.xs,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeRow: {
    alignItems: 'center',
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  badgeRowCompact: {
    marginTop: SPACING.xs,
  },
  crownBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crownBadgeCompact: {
    width: 42,
    height: 42,
    borderRadius: 14,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  titleCompact: {
    fontSize: 20,
    marginTop: SPACING.xs,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: SPACING.xs,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.xs,
  },
  subtitleCompact: {
    fontSize: 12.5,
    lineHeight: 17.5,
    marginBottom: SPACING.md,
  },
  planCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    position: 'relative',
  },
  planCardSecond: {
    marginTop: SPACING.md,
  },
  popularTag: {
    position: 'absolute',
    top: -10,
    right: SPACING.md,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  popularTagText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 9.5,
    letterSpacing: 0.8,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  planTitleContainer: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  planName: {
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  planDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 2,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  priceAmount: {
    fontFamily: FONTS.bold,
    fontSize: 18,
  },
  pricePeriod: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  featuresList: {
    marginTop: SPACING.sm + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
    paddingTop: SPACING.sm,
  },
  featureBullet: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  featureText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginLeft: 8,
  },
  stickyFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm + 2,
  },
  ctaWrapper: {
    marginTop: 0,
  },
  ctaButton: {
    height: 50,
    borderRadius: RADIUS.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    letterSpacing: 0.2,
  },
  restoreRow: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
    paddingBottom: 2,
  },
  restoreText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  legalText: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    lineHeight: 14.5,
    textAlign: 'center',
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
});

export default PaywallModal;
