import React, {useEffect, useRef} from 'react';
import {View, Text, StyleSheet, Animated} from 'react-native';
import LinearGradient from './LinearGradient';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {localizeScoreTier} from '../i18n/helpers';
import {COLORS, RADIUS, SPACING, FONTS} from '../lib/theme';
import {ScoreTier} from '../types/resume';

interface ScoreGaugeProps {
  score: number;
  tier: ScoreTier;
  size?: number;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  tier,
  size = 180,
}) => {
  const animatedScore = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.7)).current;
  const [displayScore, setDisplayScore] = React.useState(0);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 40,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(animatedScore, {
        toValue: score,
        duration: 1200,
        useNativeDriver: false,
      }),
    ]).start();

    const listener = animatedScore.addListener(({value}) => {
      setDisplayScore(Math.round(value));
    });

    return () => {
      animatedScore.removeListener(listener);
    };
  }, [score, animatedScore, scaleAnim]);

  const {colors: themeColors} = useTheme();
  const {t} = useLanguage();
  const localizedTier = localizeScoreTier(tier, t);

  // Determine colors based on score
  const getColors = (): {
    gradient: string[];
    badgeBg: string;
    text: string;
    ringTrack: string;
  } => {
    if (score >= 85) {
      return {
        gradient: [themeColors.success, '#4A7C59'],
        badgeBg: themeColors.successSoft,
        text: themeColors.success,
        ringTrack: themeColors.successBorder,
      };
    }
    if (score >= 70) {
      return {
        gradient: [themeColors.accentLight, themeColors.primaryEnd],
        badgeBg: themeColors.accentTint,
        text: themeColors.accent,
        ringTrack: themeColors.accentBorder,
      };
    }
    if (score >= 50) {
      return {
        gradient: [themeColors.warning, '#B96B19'],
        badgeBg: themeColors.warningSoft,
        text: themeColors.warning,
        ringTrack: themeColors.warningBorder,
      };
    }
    return {
      gradient: [themeColors.error, '#A84842'],
      badgeBg: themeColors.errorSoft,
      text: themeColors.error,
      ringTrack: themeColors.errorBorder,
    };
  };

  const colors = getColors();

  return (
    <Animated.View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          transform: [{scale: scaleAnim}],
        },
      ]}>
      {/* Clean Minimalist Ring */}
      <LinearGradient
        colors={colors.gradient}
        style={[
          styles.outerRing,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}>
        {/* Inner Surface */}
        <View
          style={[
            styles.innerCircle,
            {
              width: size - 10,
              height: size - 10,
              borderRadius: (size - 10) / 2,
              backgroundColor: themeColors.bgCard,
            },
          ]}>
          <Text style={[styles.scoreNumber, {color: themeColors.textPrimary}]}>
            {displayScore}
          </Text>
          <Text style={[styles.scoreMax, {color: themeColors.textMuted}]}>
            / 100
          </Text>
          <View style={[styles.tierBadge, {backgroundColor: colors.badgeBg}]}>
            <Text style={[styles.tierText, {color: colors.text}]}>{localizedTier}</Text>
          </View>
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginVertical: SPACING.sm + 4,
  },
  outerRing: {
    padding: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerCircle: {
    backgroundColor: COLORS.bgCard,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.sm,
  },
  scoreNumber: {
    fontFamily: FONTS.extraBold,
    fontSize: 44,
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
  },
  scoreMax: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: -2,
  },
  tierBadge: {
    marginTop: SPACING.xs + 2,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  tierText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
});
