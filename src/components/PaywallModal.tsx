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
import { useLanguage } from '../context/LanguageContext';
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
  const { t } = useLanguage();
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
        t('paywall.proActive'),
        t('paywall.alreadyProMsg'),
        [{ text: t('common.great'), onPress: onClose }],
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
            selectedPlan === 'monthly'
              ? t('paywall.upgradeSuccessTitle')
              : t('paywall.packSuccessTitle'),
            selectedPlan === 'monthly'
              ? t('paywall.upgradeSuccessMsg')
              : t('paywall.packSuccessMsg'),
            [
              {
                text: t('common.continue'),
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
          t('paywall.billingReadyTitle', { store: storeName }),
          selectedPlan === 'monthly'
            ? t('paywall.billingReadyMonthly', { store: storeName })
            : t('paywall.billingReadyPack', { store: storeName }),
          [
            {
              text: t('paywall.simUpgradeBtn'),
              onPress: () => {
                onClose();
                onSuccess?.();
              },
            },
            {
              text: t('common.close'),
              style: 'cancel',
              onPress: onClose,
            },
          ],
        );
      }, 500);
    } catch (err: any) {
      setLoading(false);
      Alert.alert(
        t('paywall.purchaseIncomplete'),
        err.message || t('paywall.purchaseIncompleteMsg'),
      );
    }
  };

  const handleRestore = async () => {
    setLoading(true);
    const info = await restorePurchases();
    setLoading(false);
    if (info?.entitlements?.active?.pro) {
      Alert.alert(
        t('paywall.storeRestoredTitle'),
        t('paywall.storeRestoredMsg'),
        [{ text: t('common.continue'), onPress: () => { onClose(); onSuccess?.(); } }],
      );
    } else {
      Alert.alert(
        t('paywall.noActiveSubTitle'),
        Platform.OS === 'ios'
          ? t('paywall.noActiveApple')
          : t('paywall.noActiveGoogle'),
      );
    }
  };

  const modalTitle = isPro
    ? t('dashboard.proActiveTitle')
    : currentCredits === 0 || reason === 'out_of_credits'
      ? t('paywall.title')
      : t('paywall.upgradeTitle');

  const modalSubtitle = isPro
    ? t('paywall.proActiveSub')
    : currentCredits === 0 || reason === 'out_of_credits'
      ? t('paywall.outOfCreditsSub')
      : t('paywall.subtitle');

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
                <Text style={styles.popularTagText}>{t('paywall.mostPopular')}</Text>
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
                      {t('paywall.monthlyPro')}
                    </Text>
                    <Text style={[styles.planDesc, { color: colors.textSecondary }]}>
                      {t('paywall.monthlySub')}
                    </Text>
                  </View>
                </View>

                <View style={styles.priceCol}>
                  <Text style={[styles.priceAmount, { color: colors.primaryStart }]}>
                    {monthlyPrice}
                  </Text>
                  <Text style={[styles.pricePeriod, { color: colors.textMuted }]}>
                    {t('paywall.perMonth')}
                  </Text>
                </View>
              </View>

              {/* Feature bullets */}
              <View style={styles.featuresList}>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {t('paywall.featUnlimited')}
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {t('paywall.featRoleGap')}
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {t('paywall.featRewrites')}
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {Platform.OS === 'ios'
                      ? t('paywall.cancelApple')
                      : t('paywall.cancelGoogle')}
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
                      {t('paywall.packTitle')}
                    </Text>
                    <Text style={[styles.planDesc, { color: colors.textSecondary }]}>
                      {t('paywall.packSub')}
                    </Text>
                  </View>
                </View>

                <View style={styles.priceCol}>
                  <Text style={[styles.priceAmount, { color: colors.primaryStart }]}>
                    {packPrice}
                  </Text>
                  <Text style={[styles.pricePeriod, { color: colors.textMuted }]}>
                    {t('paywall.oneTime')}
                  </Text>
                </View>
              </View>

              <View style={styles.featuresList}>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {t('paywall.packFeat')}
                  </Text>
                </View>
                <View style={styles.featureBullet}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[styles.featureText, { color: colors.textPrimary }]}>
                    {t('paywall.packNoRenew')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Disclaimers */}
            <Text style={[styles.legalText, { color: colors.textMuted }]}>
              {Platform.OS === 'ios'
                ? t('paywall.legalIos')
                : t('paywall.legalAndroid')}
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
                        ? t('paywall.ctaActive')
                        : selectedPlan === 'monthly'
                          ? t('paywall.ctaMonthly', { price: monthlyPrice })
                          : t('paywall.ctaPack', { price: packPrice })}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleRestore}
              style={styles.restoreRow}>
              <Text style={[styles.restoreText, { color: colors.textMuted }]}>
                {t('paywall.restorePurchases')}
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
