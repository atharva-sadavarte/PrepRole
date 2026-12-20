import React, {useState, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  StatusBar,
  ScrollView,
  Image,
  Platform,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from '../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import LanguagePickerModal from '../components/LanguagePickerModal';
import {FONTS, RADIUS, SPACING} from '../lib/theme';
import Icon from '../components/Icon';

interface OnboardingSlide {
  id: string;
  badge: string;
  badgeIcon: string;
  title: string;
  subtitle: string;
  tags: string[];
  type: 'score' | 'rewrite' | 'progress';
}

interface OnboardingScreenProps {
  onFinish: () => void;
  isModalMode?: boolean;
  initialSlide?: number;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onFinish,
  isModalMode = false,
  initialSlide = 0,
}) => {
  const {colors, isDark} = useTheme();
  const {language, languageOption, setLanguage, t} = useLanguage();
  const insets = useSafeAreaInsets();
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const isCompact = screenHeight < 720;
  const [currentIndex, setCurrentIndex] = useState(initialSlide);
  const [showLangModal, setShowLangModal] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const scrollX = useRef(new Animated.Value(initialSlide * screenWidth)).current;

  const slides: OnboardingSlide[] = [
    {
      id: 'slide-1',
      badge: t('onboarding.c1Badge'),
      badgeIcon: 'sparkles',
      title: t('onboarding.c1Title'),
      subtitle: t('onboarding.c1Desc'),
      tags: [
        t('onboarding.c1Chip2'),
        t('onboarding.c3Chip3'),
        t('onboarding.c1Chip1'),
      ],
      type: 'score',
    },
    {
      id: 'slide-2',
      badge: t('onboarding.c2Badge'),
      badgeIcon: 'bulb-outline',
      title: t('onboarding.c2Title'),
      subtitle: t('onboarding.c2Desc'),
      tags: [
        t('onboarding.c2Chip1'),
        t('onboarding.c3Chip2'),
        t('onboarding.c2Chip3'),
      ],
      type: 'rewrite',
    },
    {
      id: 'slide-3',
      badge: t('onboarding.c3Badge'),
      badgeIcon: 'trophy-outline',
      title: t('onboarding.c3Title'),
      subtitle: t('onboarding.c3Desc'),
      tags: [
        t('onboarding.c3Chip1'),
        t('onboarding.c2Chip2'),
        t('onboarding.privateSecure'),
      ],
      type: 'progress',
    },
  ];

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      const nextIndex = currentIndex + 1;
      flatListRef.current?.scrollToIndex({
        index: nextIndex,
        animated: true,
      });
      setCurrentIndex(nextIndex);
    } else {
      onFinish();
    }
  };

  const handleSkip = () => {
    onFinish();
  };

  const onViewableItemsChanged = useRef(({viewableItems}: any) => {
    if (viewableItems && viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index || 0);
    }
  }).current;

  const viewabilityConfig = useRef({
    viewAreaCoveragePercentThreshold: 50,
  }).current;

  const renderVisualCard = (type: OnboardingSlide['type']) => {
    switch (type) {
      case 'score':
        return (
          <View
            style={[
              styles.visualCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                shadowColor: colors.cardShadow,
              },
            ]}>
            <View style={styles.cardHeaderRow}>
              <View
                style={[
                  styles.rolePill,
                  {backgroundColor: colors.accentTint, borderColor: colors.accentBorder},
                ]}>
                <Icon name="briefcase-outline" size={13} color={colors.accent} />
                <Text style={[styles.rolePillText, {color: colors.textPrimary}]}>
                  {t('onboarding.c1SampleRole')}
                </Text>
              </View>
              <View
                style={[
                  styles.matchBadge,
                  {backgroundColor: colors.successSoft},
                ]}>
                <Text style={[styles.matchBadgeText, {color: colors.success}]}>
                  {t('onboarding.c1SampleTier')}
                </Text>
              </View>
            </View>

            <View style={styles.scoreRow}>
              <View
                style={[
                  styles.scoreCircle,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accent,
                  },
                ]}>
                <Text style={[styles.scoreNumber, {color: colors.accent}]}>
                  88
                </Text>
                <Text style={[styles.scoreOutOf, {color: colors.textSecondary}]}>
                  / 100
                </Text>
              </View>

              <View style={styles.pillarsGrid}>
                {[
                  {
                    label: t('onboarding.c1MetricRoleFit'),
                    val: '90%',
                    color: colors.accent,
                  },
                  {
                    label: t('onboarding.c1MetricSkills'),
                    val: '85%',
                    color: colors.primaryStart,
                  },
                  {
                    label: t('onboarding.c1MetricImpact'),
                    val: '84%',
                    color: colors.warning,
                  },
                  {
                    label: t('onboarding.c1MetricAts'),
                    val: '94%',
                    color: colors.success,
                  },
                ].map(pillar => (
                  <View
                    key={pillar.label}
                    style={[
                      styles.pillarItem,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text style={[styles.pillarVal, {color: pillar.color}]}>
                      {pillar.val}
                    </Text>
                    <Text
                      style={[styles.pillarLabel, {color: colors.textSecondary}]}>
                      {pillar.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        );

      case 'rewrite':
        return (
          <View
            style={[
              styles.visualCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                shadowColor: colors.cardShadow,
              },
            ]}>
            <View
              style={[
                styles.rewriteBox,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.errorBorder,
                },
              ]}>
              <View style={styles.rewriteLabelRow}>
                <Icon name="close-circle" size={13} color={colors.error} />
                <Text style={[styles.rewriteLabel, {color: colors.error}]}>
                  {t('onboarding.c2BeforeLabel')}
                </Text>
              </View>
              <Text
                style={[
                  styles.rewriteContentText,
                  {color: colors.textSecondary},
                ]}>
                {t('onboarding.c2BeforeText')}
              </Text>
            </View>

            <View style={styles.arrowRow}>
              <View
                style={[
                  styles.arrowCircle,
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon name="arrow-down" size={12} color={colors.accent} />
              </View>
            </View>

            <View
              style={[
                styles.rewriteBox,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.successBorder,
                },
              ]}>
              <View style={styles.rewriteLabelRow}>
                <Icon name="checkmark-circle" size={13} color={colors.success} />
                <Text style={[styles.rewriteLabel, {color: colors.success}]}>
                  {t('onboarding.c2AfterLabel')}
                </Text>
              </View>
              <Text
                style={[
                  styles.rewriteContentText,
                  {color: colors.textPrimary},
                ]}>
                {t('onboarding.c2AfterText')}
              </Text>
            </View>
          </View>
        );

      case 'progress':
        return (
          <View
            style={[
              styles.visualCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                shadowColor: colors.cardShadow,
              },
            ]}>
            {[
              {
                score: '64',
                color: colors.error,
                bg: colors.errorSoft,
                border: colors.errorBorder,
                title: t('onboarding.c3Step1Title'),
                subtitle: t('onboarding.c3Step1Sub'),
              },
              {
                score: '78',
                color: colors.warning,
                bg: colors.warningSoft,
                border: colors.warningBorder,
                title: t('onboarding.c3Step2Title'),
                subtitle: t('onboarding.c3Step2Sub'),
              },
              {
                score: '92',
                color: colors.success,
                bg: colors.successSoft,
                border: colors.successBorder,
                title: t('onboarding.c3Step3Title'),
                subtitle: t('onboarding.c3Step3Sub'),
                highlightSub: true,
              },
            ].map((step, index) => (
              <React.Fragment key={step.score}>
                <View style={styles.milestoneItem}>
                  <View
                    style={[
                      styles.milestoneDot,
                      {backgroundColor: step.bg, borderColor: step.border},
                    ]}>
                    <Text style={[styles.milestoneDotText, {color: step.color}]}>
                      {step.score}
                    </Text>
                  </View>
                  <View style={styles.milestoneInfo}>
                    <Text
                      style={[
                        styles.milestoneTitle,
                        {color: colors.textPrimary},
                      ]}>
                      {step.title}
                    </Text>
                    <Text
                      style={[
                        styles.milestoneSubtitle,
                        {
                          color: step.highlightSub
                            ? colors.success
                            : colors.textSecondary,
                        },
                      ]}>
                      {step.subtitle}
                    </Text>
                  </View>
                </View>
                {index < 2 && (
                  <View
                    style={[
                      styles.milestoneConnector,
                      {backgroundColor: colors.border},
                    ]}
                  />
                )}
              </React.Fragment>
            ))}
          </View>
        );
    }
  };

  const renderSlide = ({item}: {item: OnboardingSlide}) => {
    return (
      <ScrollView
        style={{width: screenWidth, flex: 1}}
        contentContainerStyle={[
          styles.slideContainer,
          isCompact && styles.slideContainerCompact,
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        {/* Visual Hero Stage */}
        <View style={styles.visualStage}>
          {renderVisualCard(item.type)}
        </View>

        {/* Editorial Copy Below Visual */}
        <View style={styles.copySection}>
          <View
            style={[
              styles.badgePill,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <Icon name={item.badgeIcon} size={12} color={colors.accent} />
            <Text style={[styles.badgeText, {color: colors.accent}]}>
              {item.badge}
            </Text>
          </View>

          <Text
            style={[
              styles.title,
              isCompact && styles.titleCompact,
              {color: colors.textPrimary},
            ]}>
            {item.title}
          </Text>
          <Text
            style={[
              styles.subtitle,
              isCompact && styles.subtitleCompact,
              {color: colors.textSecondary},
            ]}>
            {item.subtitle}
          </Text>

          <View style={styles.tagRow}>
            {item.tags.map((tag, idx) => (
              <View
                key={idx}
                style={[
                  styles.tagPill,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                  },
                ]}>
                <Icon
                  name="checkmark"
                  size={11}
                  color={colors.accent}
                  style={styles.tagIcon}
                />
                <Text style={[styles.tagText, {color: colors.textPrimary}]}>
                  {tag}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    );
  };

  const isLastSlide = currentIndex === slides.length - 1;
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 12,
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <LinearGradient
        colors={[colors.bgDark, colors.gradientMiddle, colors.gradientEnd]}
        style={styles.gradient}>
        {/* Top Bar */}
        <View style={[styles.topNav, {paddingTop: topInset + SPACING.xs}]}>
          <View style={styles.brandRow}>
            <Image
              source={require('../assets/brand_icon.png')}
              style={styles.brandLogoImage}
              resizeMode="contain"
            />
            <Text style={[styles.brandTitle, {color: colors.textPrimary}]}>
              PrepRole
            </Text>
          </View>

          <View style={styles.topNavRightRow}>
            <TouchableOpacity
              onPress={() => setShowLangModal(true)}
              activeOpacity={0.75}
              style={[
                styles.skipBtn,
                {backgroundColor: colors.bgCard, borderColor: colors.border},
              ]}>
              <Icon
                name="language-outline"
                size={13}
                color={colors.primaryStart}
              />
              <Text style={[styles.skipBtnText, {color: colors.textPrimary}]}>
                {languageOption.shortCode}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSkip}
              activeOpacity={0.75}
              style={[
                styles.skipBtn,
                {backgroundColor: colors.bgCard, borderColor: colors.border},
              ]}>
              <Text style={[styles.skipBtnText, {color: colors.textSecondary}]}>
                {isModalMode ? t('common.close') : t('onboarding.skip')}
              </Text>
              <Icon
                name={isModalMode ? 'close' : 'chevron-forward'}
                size={13}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Slides */}
        <FlatList
          ref={flatListRef}
          data={slides}
          renderItem={renderSlide}
          keyExtractor={item => item.id}
          horizontal
          pagingEnabled
          initialScrollIndex={initialSlide}
          getItemLayout={(_, index) => ({
            length: screenWidth,
            offset: screenWidth * index,
            index,
          })}
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onScroll={Animated.event(
            [{nativeEvent: {contentOffset: {x: scrollX}}}],
            {useNativeDriver: false},
          )}
          scrollEventThrottle={16}
          style={styles.carouselList}
        />

        {/* Anchored Bottom Dock */}
        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: Math.max(insets.bottom + SPACING.md, 24),
              borderTopColor: colors.border,
            },
          ]}>
          <View style={styles.paginationDots}>
            {slides.map((_, index) => {
              const inputRange = [
                (index - 1) * screenWidth,
                index * screenWidth,
                (index + 1) * screenWidth,
              ];

              const dotWidth = scrollX.interpolate({
                inputRange,
                outputRange: [8, 26, 8],
                extrapolate: 'clamp',
              });

              const dotOpacity = scrollX.interpolate({
                inputRange,
                outputRange: [0.3, 1, 0.3],
                extrapolate: 'clamp',
              });

              return (
                <Animated.View
                  key={index}
                  style={[
                    styles.dot,
                    {
                      width: dotWidth,
                      opacity: dotOpacity,
                      backgroundColor:
                        currentIndex === index
                          ? colors.accent
                          : colors.textMuted,
                    },
                  ]}
                />
              );
            })}
          </View>

          <TouchableOpacity
            onPress={handleNext}
            activeOpacity={0.88}
            style={styles.ctaButtonWrapper}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={styles.ctaButton}>
              <Text style={styles.ctaButtonText}>
                {isLastSlide
                  ? t('onboarding.getStarted')
                  : t('onboarding.next')}
              </Text>
              <Icon
                name={isLastSlide ? 'arrow-forward' : 'chevron-forward'}
                size={17}
                color="#FFFFFF"
              />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <LanguagePickerModal
        visible={showLangModal}
        selectedCode={language}
        subtitle={t('lang.subtitle')}
        onSelect={setLanguage}
        onClose={() => setShowLangModal(false)}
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
  topNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  topNavRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogoImage: {
    width: 28,
    height: 28,
  },
  brandTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: -0.2,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  skipBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  carouselList: {
    flex: 1,
  },
  slideContainer: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    justifyContent: 'space-between',
  },
  slideContainerCompact: {
    paddingTop: SPACING.xs,
  },
  visualStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    position: 'relative',
  },
  visualCard: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md + 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    gap: 8,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 6,
    flexShrink: 1,
  },
  rolePillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  matchBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
  },
  matchBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  scoreCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreNumber: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  scoreOutOf: {
    fontFamily: FONTS.medium,
    fontSize: 10.5,
  },
  pillarsGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillarItem: {
    width: '47%',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  pillarVal: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  pillarLabel: {
    fontFamily: FONTS.medium,
    fontSize: 10,
    marginTop: 2,
  },
  rewriteBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm + 4,
  },
  rewriteLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  rewriteLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  rewriteContentText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  arrowRow: {
    alignItems: 'center',
    marginVertical: 6,
  },
  arrowCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  milestoneItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
  },
  milestoneDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  milestoneDotText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  milestoneInfo: {
    flex: 1,
  },
  milestoneTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  milestoneSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  milestoneConnector: {
    width: 2,
    height: 14,
    marginLeft: 19,
    marginVertical: 3,
  },
  copySection: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    marginBottom: SPACING.sm + 2,
  },
  badgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.9,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 25,
    textAlign: 'center',
    lineHeight: 32,
    letterSpacing: -0.4,
    marginBottom: SPACING.xs + 2,
  },
  titleCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.xs,
  },
  subtitleCompact: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: SPACING.sm,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  tagIcon: {
    marginRight: 4,
  },
  tagText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  bottomBar: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm + 4,
    alignItems: 'center',
    gap: SPACING.md,
  },
  paginationDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  ctaButtonWrapper: {
    width: '100%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    gap: 8,
  },
  ctaButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});

export default OnboardingScreen;
