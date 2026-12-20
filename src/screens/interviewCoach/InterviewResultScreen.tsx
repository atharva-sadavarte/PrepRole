import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../context/ThemeContext';
import {useLanguage} from '../../context/LanguageContext';
import {SPACING, RADIUS, FONTS} from '../../lib/theme';
import ScreenHeader from '../../components/ScreenHeader';
import Icon from '../../components/Icon';
import {InterviewAttempt} from '../../types/interviewCoach';
import {getAttemptsForJourney} from '../../services/interviewCoachService';

interface InterviewResultScreenProps {
  route: {
    params: {
      journeyId: string;
      roundNumber?: number;
      jobRole: string;
    };
  };
  navigation: any;
}

export const InterviewResultScreen: React.FC<InterviewResultScreenProps> = ({
  route,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );
  const {journeyId, roundNumber, jobRole} = route.params;

  const [attempts, setAttempts] = useState<InterviewAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAttempts = useCallback(async () => {
    setLoading(true);
    const list = await getAttemptsForJourney(journeyId);
    if (roundNumber) {
      setAttempts(list.filter(a => a.roundNumber === roundNumber));
    } else {
      setAttempts(list);
    }
    setLoading(false);
  }, [journeyId, roundNumber]);

  useEffect(() => {
    loadAttempts();
  }, [loadAttempts]);

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('coach.attemptHistoryTitle')}
          subtitle={
            roundNumber
              ? t('coach.roundSubtitle', {role: jobRole, round: roundNumber})
              : jobRole
          }
          onBack={() => navigation.goBack()}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom, 20) + 32},
          ]}
          showsVerticalScrollIndicator={false}>
          {loading ? (
            <ActivityIndicator
              size="small"
              color={colors.primaryStart}
              style={styles.loader}
            />
          ) : attempts.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                cardShadowStyle,
                {backgroundColor: cardSurface, borderColor: cardBorder},
              ]}>
              <View
                style={[
                  styles.emptyIconCircle,
                  {backgroundColor: colors.accentTint},
                ]}>
                <Icon name="time-outline" size={28} color={colors.accent} />
              </View>
              <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
                {t('coach.noAttemptHistory')}
              </Text>
              <Text style={[styles.emptySub, {color: colors.textSecondary}]}>
                {t('coach.noAttemptHistorySub')}
              </Text>
            </View>
          ) : (
            attempts.map((att, idx) => (
              <View
                key={att.id}
                style={[
                  styles.attemptCard,
                  cardShadowStyle,
                  {backgroundColor: cardSurface, borderColor: cardBorder},
                ]}>
                <View style={styles.attemptCardTop}>
                  <View style={styles.attemptTitleCol}>
                    <Text
                      style={[
                        styles.attemptRoundTitle,
                        {color: colors.textPrimary},
                      ]}>
                      {t('coach.attemptNumLabel', {
                        round: att.roundNumber,
                        num: attempts.length - idx,
                      })}
                    </Text>
                    <Text
                      style={[styles.attemptDate, {color: colors.textMuted}]}>
                      {formatDate(att.createdAt)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.scoreBadge,
                      {
                        backgroundColor: att.passed
                          ? colors.successSoft
                          : colors.errorSoft,
                        borderColor: att.passed
                          ? colors.successBorder
                          : colors.errorBorder,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.scoreBadgeText,
                        {color: att.passed ? colors.success : colors.error},
                      ]}>
                      {att.score.toFixed(1)} / 5.0
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.attemptQuestion,
                    {color: colors.textSecondary},
                  ]}>
                  Q: {att.question}
                </Text>

                <View
                  style={[
                    styles.responseSnippetBox,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.responseSnippetText,
                      {color: colors.textPrimary},
                    ]}
                    numberOfLines={3}>
                    "{att.userResponseText}"
                  </Text>
                </View>

                <View style={styles.ratingsRow}>
                  {[
                    t('coach.evalStructure') + ` ${att.ratings.structure.toFixed(1)}`,
                    t('coach.evalRelevance') + ` ${att.ratings.relevance.toFixed(1)}`,
                    t('coach.evalDelivery') + ` ${att.ratings.delivery.toFixed(1)}`,
                  ].map(pill => (
                    <View
                      key={pill}
                      style={[
                        styles.ratingPillChip,
                        {backgroundColor: colors.bgInput},
                      ]}>
                      <Text
                        style={[
                          styles.ratingPill,
                          {color: colors.textSecondary},
                        ]}>
                        {pill}
                      </Text>
                    </View>
                  ))}
                </View>

                <Text
                  style={[
                    styles.attemptFeedback,
                    {color: colors.textSecondary},
                  ]}>
                  {att.feedback}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      </WadhwaniBackdrop>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 2,
  },
  loader: {
    marginTop: 36,
  },
  emptyBox: {
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: FONTS.bold,
  },
  emptySub: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  attemptCard: {
    padding: SPACING.md + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  attemptCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  attemptTitleCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  attemptRoundTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  attemptDate: {
    fontSize: 11.5,
    fontFamily: FONTS.regular,
    marginTop: 2,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  scoreBadgeText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
  },
  attemptQuestion: {
    fontSize: 12.5,
    fontFamily: FONTS.medium,
    lineHeight: 18,
    marginBottom: 10,
  },
  responseSnippetBox: {
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 10,
  },
  responseSnippetText: {
    fontSize: 12.5,
    fontFamily: FONTS.italic,
    lineHeight: 18,
  },
  ratingsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  ratingPillChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  ratingPill: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
  },
  attemptFeedback: {
    fontSize: 12.5,
    fontFamily: FONTS.regular,
    lineHeight: 18,
  },
});

export default InterviewResultScreen;
