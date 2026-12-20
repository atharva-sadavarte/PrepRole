import React, {useEffect, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from '../components/LinearGradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {SPACING, FONTS} from '../lib/theme';
import Icon from '../components/Icon';

interface SplashScreenProps {
  onFinish: () => void;
}

const SPLASH_HOLD_MS = 1950;
const SPLASH_EXIT_MS = 300;

/**
 * Animated launch splash screen showcasing PrepRole's speech-bubble emblem
 * with voice-wave bars, expanding pulse rings, and smooth entrance/exit transitions.
 */
const SplashScreen: React.FC<SplashScreenProps> = ({onFinish}) => {
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();

  // Container exit transition
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const screenScale = useRef(new Animated.Value(1)).current;

  // Emblem entrance & breathing
  const emblemScale = useRef(new Animated.Value(0.42)).current;
  const emblemTranslateY = useRef(new Animated.Value(20)).current;
  const emblemOpacity = useRef(new Animated.Value(0)).current;
  const emblemFloat = useRef(new Animated.Value(0)).current;

  // Inner avatar & mic micro-animations
  const avatarScale = useRef(new Animated.Value(0.65)).current;
  const avatarOpacity = useRef(new Animated.Value(0)).current;
  const micPulse = useRef(new Animated.Value(1)).current;
  const leftBarScale = useRef(new Animated.Value(0.55)).current;
  const leftOuterBarScale = useRef(new Animated.Value(0.6)).current;
  const rightBarScale = useRef(new Animated.Value(0.55)).current;
  const rightOuterBarScale = useRef(new Animated.Value(0.6)).current;

  // Concentric voice pulse rings & ambient glow
  const glowOpacity = useRef(new Animated.Value(0.15)).current;
  const ring1Progress = useRef(new Animated.Value(0)).current;
  const ring2Progress = useRef(new Animated.Value(0)).current;

  // Typography & divider entrance
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(18)).current;
  const dividerScaleX = useRef(new Animated.Value(0)).current;
  const subtitleOpacity = useRef(new Animated.Value(0)).current;
  const subtitleTranslateY = useRef(new Animated.Value(12)).current;

  // Bottom 3-dot cascade
  const dot1Anim = useRef(new Animated.Value(0.35)).current;
  const dot2Anim = useRef(new Animated.Value(0.35)).current;
  const dot3Anim = useRef(new Animated.Value(0.35)).current;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const createBarLoop = (val: Animated.Value, delayMs: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delayMs),
          Animated.timing(val, {
            toValue: 1.25,
            duration: 360,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0.55,
            duration: 380,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 1.05,
            duration: 280,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0.65,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );

    const createRingLoop = (val: Animated.Value, delayMs: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delayMs),
          Animated.timing(val, {
            toValue: 1,
            duration: 1500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );

    const createDotLoop = (val: Animated.Value, delayMs: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delayMs),
          Animated.timing(val, {
            toValue: 1,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0.35,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(320),
        ]),
      );

    const loops: Animated.CompositeAnimation[] = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowOpacity, {
            toValue: 0.42,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(glowOpacity, {
            toValue: 0.16,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(emblemFloat, {
            toValue: -5,
            duration: 1100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(emblemFloat, {
            toValue: 0,
            duration: 1100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(micPulse, {
            toValue: 1.12,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(micPulse, {
            toValue: 1,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
      createBarLoop(leftBarScale, 180),
      createBarLoop(leftOuterBarScale, 320),
      createBarLoop(rightBarScale, 390),
      createBarLoop(rightOuterBarScale, 520),
      createRingLoop(ring1Progress, 120),
      createRingLoop(ring2Progress, 820),
      createDotLoop(dot1Anim, 0),
      createDotLoop(dot2Anim, 180),
      createDotLoop(dot3Anim, 360),
    ];

    loops.forEach(loop => loop.start());

    const entrance = Animated.parallel([
      Animated.spring(emblemScale, {
        toValue: 1,
        tension: 52,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(emblemTranslateY, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(emblemOpacity, {
        toValue: 1,
        duration: 380,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.spring(avatarScale, {
            toValue: 1,
            tension: 65,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.timing(avatarOpacity, {
            toValue: 1,
            duration: 320,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(titleOpacity, {
            toValue: 1,
            duration: 420,
            useNativeDriver: true,
          }),
          Animated.timing(titleTranslateY, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(340),
        Animated.parallel([
          Animated.timing(dividerScaleX, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(subtitleOpacity, {
            toValue: 1,
            duration: 420,
            useNativeDriver: true,
          }),
          Animated.timing(subtitleTranslateY, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    entrance.start();

    let isCancelled = false;
    let exitAnim: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      if (isCancelled) {
        return;
      }
      exitAnim = Animated.parallel([
        Animated.timing(screenOpacity, {
          toValue: 0,
          duration: SPLASH_EXIT_MS,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(screenScale, {
          toValue: 1.04,
          duration: SPLASH_EXIT_MS,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      exitAnim.start(({finished}) => {
        if (finished && !isCancelled) {
          onFinishRef.current();
        }
      });
    }, SPLASH_HOLD_MS);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      entrance.stop();
      exitAnim?.stop();
      loops.forEach(loop => loop.stop());
    };
  }, [
    avatarOpacity,
    avatarScale,
    dividerScaleX,
    dot1Anim,
    dot2Anim,
    dot3Anim,
    emblemFloat,
    emblemOpacity,
    emblemScale,
    emblemTranslateY,
    glowOpacity,
    leftBarScale,
    leftOuterBarScale,
    micPulse,
    rightBarScale,
    rightOuterBarScale,
    ring1Progress,
    ring2Progress,
    screenOpacity,
    screenScale,
    subtitleOpacity,
    subtitleTranslateY,
    titleOpacity,
    titleTranslateY,
  ]);

  const ring1Scale = ring1Progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1.85],
  });
  const ring1Opacity = ring1Progress.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.45, 0],
  });

  const ring2Scale = ring2Progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1.85],
  });
  const ring2Opacity = ring2Progress.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.4, 0],
  });

  const barTint = isDark ? 'rgba(255, 255, 255, 0.52)' : 'rgba(255, 255, 255, 0.6)';

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.bgDark,
          opacity: screenOpacity,
          transform: [{scale: screenScale}],
        },
      ]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <LinearGradient
        colors={[colors.bgDark, colors.gradientMiddle, colors.gradientEnd]}
        style={styles.gradient}>
        {/* Ambient decorative circles */}
        <View
          style={[
            styles.decorCircle,
            {
              width: width * 0.85,
              height: width * 0.85,
              backgroundColor: colors.primaryStart,
              top: -width * 0.22,
              right: -width * 0.22,
            },
          ]}
        />
        <View
          style={[
            styles.decorCircle,
            {
              width: width * 0.65,
              height: width * 0.65,
              backgroundColor: colors.accent,
              bottom: -width * 0.14,
              left: -width * 0.22,
            },
          ]}
        />
        <View
          style={[
            styles.decorCircle,
            {
              width: width * 0.42,
              height: width * 0.42,
              backgroundColor: colors.primaryEnd,
              bottom: height * 0.22,
              right: -width * 0.16,
            },
          ]}
        />

        {/* Centerpiece stage */}
        <View style={styles.emblemStage}>
          {/* Ambient glow */}
          <Animated.View
            style={[
              styles.glow,
              {
                opacity: glowOpacity,
                backgroundColor: colors.primaryStart,
                shadowColor: colors.primaryStart,
              },
            ]}
          />

          {/* Expanding voice-pulse rings */}
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: colors.primaryStart,
                opacity: ring1Opacity,
                transform: [{scale: ring1Scale}],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: colors.accentLight,
                opacity: ring2Opacity,
                transform: [{scale: ring2Scale}],
              },
            ]}
          />

          {/* Speech-bubble emblem without background card */}
          <Animated.View
            style={[
              styles.emblemContainer,
              {
                shadowColor: colors.primaryStart,
                opacity: emblemOpacity,
                transform: [
                  {translateY: Animated.add(emblemTranslateY, emblemFloat)},
                  {scale: emblemScale},
                ],
              },
            ]}>
            <View style={styles.bubbleWrapper}>
              {/* Main rounded speech bubble with vertical gradient */}
              <LinearGradient
                colors={[colors.primaryStart, colors.primaryEnd]}
                style={styles.speechBubble}
                start={{x: 0.5, y: 0}}
                end={{x: 0.5, y: 1}}>
                <Animated.View
                  style={[
                    styles.bubbleContent,
                    {
                      opacity: avatarOpacity,
                      transform: [{scale: avatarScale}],
                    },
                  ]}>
                  {/* Top row: double staggered animated voice bars flanking avatar head */}
                  <View style={styles.topRow}>
                    <View style={styles.wavePair}>
                      <Animated.View
                        style={[
                          styles.voiceBarOuter,
                          {
                            backgroundColor: barTint,
                            transform: [{scaleY: leftOuterBarScale}],
                          },
                        ]}
                      />
                      <Animated.View
                        style={[
                          styles.voiceBarInner,
                          {
                            backgroundColor: barTint,
                            transform: [{scaleY: leftBarScale}],
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.avatarHead} />
                    <View style={styles.wavePair}>
                      <Animated.View
                        style={[
                          styles.voiceBarInner,
                          {
                            backgroundColor: barTint,
                            transform: [{scaleY: rightBarScale}],
                          },
                        ]}
                      />
                      <Animated.View
                        style={[
                          styles.voiceBarOuter,
                          {
                            backgroundColor: barTint,
                            transform: [{scaleY: rightOuterBarScale}],
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Torso + animated microphone badge */}
                  <View style={styles.avatarTorso}>
                    <Animated.View
                      style={[
                        styles.micBadge,
                        {
                          backgroundColor: colors.primaryEnd,
                          transform: [{scale: micPulse}],
                        },
                      ]}>
                      <Icon name="mic" size={16} color="#FFFFFF" />
                    </Animated.View>
                  </View>
                </Animated.View>
              </LinearGradient>

              {/* Speech bubble tail matching bottom gradient color */}
              <View
                style={[
                  styles.bubbleTail,
                  {borderTopColor: colors.primaryEnd},
                ]}
              />
            </View>
          </Animated.View>
        </View>

        {/* Wordmark */}
        <Animated.View
          style={[
            styles.titleRow,
            {
              opacity: titleOpacity,
              transform: [{translateY: titleTranslateY}],
            },
          ]}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>Prep</Text>
          <Text style={[styles.title, {color: colors.primaryStart}]}>Role</Text>
        </Animated.View>

        {/* Expanding accent divider */}
        <Animated.View
          style={[
            styles.divider,
            {
              backgroundColor: colors.primaryStart,
              transform: [{scaleX: dividerScaleX}],
            },
          ]}
        />

        {/* Subtitle */}
        <Animated.Text
          style={[
            styles.subtitle,
            {
              opacity: subtitleOpacity,
              color: colors.textSecondary,
              transform: [{translateY: subtitleTranslateY}],
            },
          ]}>
          {t('splash.tagline')}
        </Animated.Text>

        {/* Bottom 3-dot cascade indicator */}
        <View
          style={[
            styles.dotsRow,
            {bottom: Math.max(insets.bottom, 24) + 28},
          ]}>
          {[dot1Anim, dot2Anim, dot3Anim].map((dot, idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor: colors.primaryStart,
                  opacity: dot,
                  transform: [
                    {
                      scale: dot.interpolate({
                        inputRange: [0.35, 1],
                        outputRange: [0.85, 1.25],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))}
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  decorCircle: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.06,
  },
  emblemStage: {
    width: 160,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  glow: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.45,
    shadowRadius: 40,
    elevation: 16,
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
  },
  emblemContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 12,
  },
  bubbleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  speechBubble: {
    width: 104,
    height: 78,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
  },
  bubbleContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 5,
  },
  wavePair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
  },
  voiceBarInner: {
    width: 4.5,
    height: 16,
    borderRadius: 2.5,
  },
  voiceBarOuter: {
    width: 4,
    height: 10,
    borderRadius: 2,
  },
  avatarHead: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  avatarTorso: {
    width: 52,
    height: 27,
    borderTopLeftRadius: 11,
    borderTopRightRadius: 11,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  bubbleTail: {
    alignSelf: 'flex-start',
    marginLeft: 14,
    marginTop: -4,
    width: 0,
    height: 0,
    borderTopWidth: 16,
    borderRightWidth: 18,
    borderLeftWidth: 3,
    borderRightColor: 'transparent',
    borderLeftColor: 'transparent',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 36,
    letterSpacing: 1.2,
  },
  divider: {
    width: 44,
    height: 2.5,
    borderRadius: 2,
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
    opacity: 0.85,
  },
  subtitle: {
    fontFamily: FONTS.medium,
    fontSize: 15.5,
    letterSpacing: 0.4,
  },
  dotsRow: {
    position: 'absolute',
    bottom: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});

export default SplashScreen;
