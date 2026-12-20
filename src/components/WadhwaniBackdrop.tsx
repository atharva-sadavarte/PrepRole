import React, {ReactNode} from 'react';
import {StyleSheet, View, ViewStyle} from 'react-native';
import LinearGradient from './LinearGradient';
import {useTheme} from '../context/ThemeContext';
import {ColorPalette} from '../lib/theme';

interface WadhwaniBackdropProps {
  children: ReactNode;
  style?: ViewStyle;
}

export interface WadhwaniSurfaceTokens {
  cardSurface: string;
  cardBorder: string;
  cardShadowStyle: ViewStyle;
}

/**
 * Computes consistent frosted surface and border tokens for Wadhwani-styled cards.
 */
export function getWadhwaniSurface(
  colors: ColorPalette,
  isDark: boolean,
): WadhwaniSurfaceTokens {
  return {
    cardSurface: isDark ? colors.bgCard : 'rgba(255, 255, 255, 0.88)',
    cardBorder: isDark ? colors.border : 'rgba(255, 255, 255, 0.96)',
    cardShadowStyle: {
      shadowColor: colors.cardShadow,
      shadowOffset: {width: 0, height: 3},
      shadowOpacity: isDark ? 0.2 : 0.08,
      shadowRadius: 8,
      elevation: 2,
    },
  };
}

/**
 * Warm frosted-backdrop canvas shared across Home and all feature screens.
 */
export const WadhwaniBackdrop: React.FC<WadhwaniBackdropProps> = ({
  children,
  style,
}) => {
  const {colors, isDark} = useTheme();
  const backdropColors = isDark
    ? [colors.bgDark, colors.gradientMiddle, colors.gradientEnd]
    : [colors.accentSoft, colors.bgDark, colors.bgCardLight];

  return (
    <LinearGradient
      colors={backdropColors}
      style={[styles.gradient, style]}
      start={{x: 0.1, y: 0}}
      end={{x: 0.9, y: 1}}>
      <View
        pointerEvents="none"
        style={[styles.ambientOrbTop, {backgroundColor: colors.accentTint}]}
      />
      <View
        pointerEvents="none"
        style={[styles.ambientOrbBottom, {backgroundColor: colors.accentTint}]}
      />
      {children}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  ambientOrbTop: {
    position: 'absolute',
    top: -40,
    right: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    opacity: 0.7,
  },
  ambientOrbBottom: {
    position: 'absolute',
    bottom: 60,
    left: -70,
    width: 220,
    height: 220,
    borderRadius: 110,
    opacity: 0.55,
  },
});

export default WadhwaniBackdrop;
