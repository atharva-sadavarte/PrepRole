import React, {ReactNode} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {FONTS, SPACING} from '../lib/theme';
import {getWadhwaniSurface} from './WadhwaniBackdrop';
import Icon from './Icon';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backIcon?: string;
  rightSlot?: ReactNode;
  align?: 'center' | 'left';
  transparent?: boolean;
  bottomSlot?: ReactNode;
}

/**
 * Minimalist screen top bar matching the clean Wadhwani-inspired layout:
 * compact soft-tinted circular/rounded back control, left-aligned typography,
 * airy spacing, and optional right/bottom slots.
 */
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  onBack,
  backIcon = 'arrow-back',
  rightSlot,
  align = 'left',
  transparent = true,
  bottomSlot,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 12,
  );

  const isCentered = align === 'center' && Boolean(onBack);

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: topInset + SPACING.xs + 4,
          backgroundColor: transparent ? 'transparent' : colors.bgDark,
          borderBottomColor: !bottomSlot ? 'transparent' : colors.border,
          borderBottomWidth: !bottomSlot ? 0 : StyleSheet.hairlineWidth,
        },
      ]}>
      <View style={styles.row}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            activeOpacity={0.75}
            accessibilityLabel={t('common.back')}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
            style={[
              styles.iconButton,
              cardShadowStyle,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}>
            <Icon name={backIcon} size={18} color={colors.primaryStart} />
          </TouchableOpacity>
        ) : null}

        <View
          style={[
            styles.titleContainer,
            isCentered ? styles.titleCentered : styles.titleLeft,
            onBack && !isCentered ? styles.titleAfterBack : null,
          ]}>
          <Text
            style={[
              onBack ? styles.stackTitle : styles.rootTitle,
              {color: colors.textPrimary},
            ]}
            numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                styles.subtitle,
                isCentered ? styles.subtitleCentered : null,
                {color: colors.textSecondary},
              ]}
              numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? (
          <View style={styles.rightSlot}>{rightSlot}</View>
        ) : isCentered ? (
          <View style={styles.rightSpacer} />
        ) : null}
      </View>

      {bottomSlot ? <View style={styles.bottomSlot}>{bottomSlot}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: SPACING.md + 4,
    paddingBottom: SPACING.sm + 2,
    zIndex: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleContainer: {
    flex: 1,
  },
  titleCentered: {
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
  },
  titleLeft: {
    alignItems: 'flex-start',
  },
  titleAfterBack: {
    marginLeft: SPACING.sm + 4,
  },
  rootTitle: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    letterSpacing: -0.4,
  },
  stackTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 1,
  },
  subtitleCentered: {
    textAlign: 'center',
  },
  rightSlot: {
    marginLeft: SPACING.sm,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightSpacer: {
    width: 36,
  },
  bottomSlot: {
    marginTop: SPACING.sm + 2,
  },
});

export default ScreenHeader;
