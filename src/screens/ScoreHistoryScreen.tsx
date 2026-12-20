import React, {useState, useEffect, useMemo, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {RADIUS, SPACING, ICON_SIZES, FONTS} from '../lib/theme';
import {
  getUserAnalyses,
  deleteAnalysis,
  openResumeInViewer,
} from '../services/resumeService';
import {ResumeAnalysisRecord} from '../types/resume';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';
import type {Session} from '@supabase/supabase-js';

interface ScoreHistoryScreenProps {
  session: Session;
  navigation: any;
}

export const ScoreHistoryScreen: React.FC<ScoreHistoryScreenProps> = ({
  session,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const [analyses, setAnalyses] = useState<ResumeAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'high' | 'mid' | 'low'>('all');

  const fetchHistory = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const data = await getUserAnalyses(session.user.id);
        setAnalyses(data);
      } catch (err: any) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    },
    [session.user.id],
  );

  useEffect(() => {
    fetchHistory(false);
    const unsubscribe = navigation?.addListener?.('focus', () => {
      fetchHistory(true);
    });
    return unsubscribe;
  }, [fetchHistory, navigation]);

  const filteredAnalyses = useMemo(() => {
    if (filter === 'high') return analyses.filter(a => a.overall_score >= 80);
    if (filter === 'mid') {
      return analyses.filter(
        a => a.overall_score >= 65 && a.overall_score < 80,
      );
    }
    if (filter === 'low') return analyses.filter(a => a.overall_score < 65);
    return analyses;
  }, [analyses, filter]);

  const handleDelete = (id: string, role: string) => {
    Alert.alert(
      'Delete Analysis',
      `Are you sure you want to remove the scan for "${role}"?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await deleteAnalysis(id);
            if (success) {
              setAnalyses(prev => prev.filter(item => item.id !== id));
            }
          },
        },
      ],
    );
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  const getScoreTheme = (score: number) => {
    if (score >= 80) {
      return {
        label: 'Strong Match',
        bg: colors.successSoft,
        border: colors.successBorder,
        text: colors.success,
      };
    }
    if (score >= 65) {
      return {
        label: 'Developing',
        bg: colors.warningSoft,
        border: colors.warningBorder,
        text: colors.warning,
      };
    }
    return {
      label: 'Needs Boost',
      bg: colors.errorSoft,
      border: colors.errorBorder,
      text: colors.error,
    };
  };

  const renderItem = ({item}: {item: ResumeAnalysisRecord}) => {
    const scoreStyle = getScoreTheme(item.overall_score);
    const scoreVal = Math.min(100, Math.max(0, item.overall_score || 0));

    return (
      <View style={styles.cardWrap}>
        <View
          style={[
            styles.floatingTagPill,
            {backgroundColor: scoreStyle.text},
          ]}>
          <Text style={styles.floatingTagText}>{scoreStyle.label}</Text>
        </View>

        <View
          style={[
            styles.historyCard,
            cardShadowStyle,
            {
              backgroundColor: cardSurface,
              borderColor: cardBorder,
            },
          ]}>
          <View style={styles.cardTop}>
            <View style={styles.roleInfo}>
              <Text
                style={[styles.roleTitle, {color: colors.textPrimary}]}
                numberOfLines={1}>
                {item.target_role}
              </Text>
              <Text style={[styles.dateText, {color: colors.textMuted}]}>
                {formatDate(item.created_at)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => handleDelete(item.id, item.target_role)}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              style={[
                styles.deleteIconBtn,
                {backgroundColor: colors.bgInput},
              ]}>
              <Icon name="trash-outline" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <Text
            style={[styles.summarySnippet, {color: colors.textSecondary}]}
            numberOfLines={2}>
            {item.summary}
          </Text>

          {/* Wadhwani ss_2-style Progress Block */}
          <View
            style={[
              styles.progressCardBox,
              {
                backgroundColor: colors.bgInput,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.progressHeaderRow}>
              <Text
                style={[styles.progressLabel, {color: colors.textPrimary}]}>
                ATS Match Score
              </Text>
              <View
                style={[
                  styles.scorePillBadge,
                  {backgroundColor: scoreStyle.text},
                ]}>
                <Text style={styles.scorePillBadgeText}>{scoreVal}%</Text>
              </View>
            </View>
            <View
              style={[styles.progressTrack, {backgroundColor: colors.border}]}>
              <View
                style={[
                  styles.progressFill,
                  {width: `${scoreVal}%`, backgroundColor: scoreStyle.text},
                ]}
              />
            </View>
            <Text style={[styles.statStripText, {color: colors.textSecondary}]}>
              Role {item.breakdown?.relevance || 0}%  •  Skills{' '}
              {item.breakdown?.skills || 0}%  •  ATS {item.breakdown?.ats || 0}%
            </Text>
          </View>

          {/* Side-by-side Wadhwani Action Footer */}
          <View style={styles.cardBottomRow}>
            {item.file_url ? (
              <TouchableOpacity
                onPress={() => openResumeInViewer(item.file_url!)}
                activeOpacity={0.8}
                style={[
                  styles.outlineActionBtn,
                  {borderColor: colors.primaryStart},
                ]}>
                <Icon
                  name="document-text-outline"
                  size={14}
                  color={colors.primaryStart}
                />
                <Text
                  style={[
                    styles.outlineActionText,
                    {color: colors.primaryStart},
                  ]}>
                  View PDF
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() =>
                navigation.navigate('CVScoreResult', {analysis: item})
              }
              activeOpacity={0.85}
              style={[
                styles.solidActionBtn,
                {backgroundColor: colors.primaryStart},
              ]}>
              <Text style={styles.solidActionText}>View Report</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const filterSlot =
    analyses.length > 0 ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.filterContainer,
          {borderBottomColor: colors.border},
        ]}>
        {(
          [
            {key: 'all', label: `All (${analyses.length})`},
            {
              key: 'high',
              label: `80+ Strong (${analyses.filter(a => a.overall_score >= 80).length})`,
            },
            {
              key: 'mid',
              label: `65–79 (${analyses.filter(a => a.overall_score >= 65 && a.overall_score < 80).length})`,
            },
            {
              key: 'low',
              label: `<65 (${analyses.filter(a => a.overall_score < 65).length})`,
            },
          ] as const
        ).map(item => {
          const isActive = filter === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              onPress={() => setFilter(item.key)}
              activeOpacity={0.75}
              style={[
                styles.filterTab,
                isActive && {borderBottomColor: colors.primaryStart},
              ]}>
              <Text
                style={[
                  styles.filterTabText,
                  {
                    color: isActive ? colors.textPrimary : colors.textSecondary,
                    fontFamily: isActive ? FONTS.bold : FONTS.medium,
                  },
                ]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    ) : null;

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title="Resume History"
          subtitle="Past ATS evaluations & rewrites"
          bottomSlot={filterSlot}
        />

        {loading ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color={colors.primaryStart} />
          </View>
        ) : analyses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View
              style={[
                styles.emptyIconContainer,
                {
                  backgroundColor: colors.accentTint,
                  borderColor: colors.accentBorder,
                },
              ]}>
              <Icon
                name="document-text-outline"
                size={46}
                color={colors.accent}
              />
            </View>
            <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
              No CV Scans Yet
            </Text>
            <Text
              style={[styles.emptySubtitle, {color: colors.textSecondary}]}>
              Scan your first resume against a target role to receive an instant ATS score and rewrite roadmap.
            </Text>
            <TouchableOpacity
              onPress={() =>
                navigation
                  .getParent()
                  ?.navigate('AnalyzeTab', {screen: 'CVUploadMain'})
              }
              activeOpacity={0.88}
              style={[
                styles.emptyActionBtn,
                {backgroundColor: colors.primaryStart},
              ]}>
              <Icon
                name="cloud-upload-outline"
                size={ICON_SIZES.md}
                color="#FFFFFF"
              />
              <Text style={styles.emptyActionText}>Upload & Analyze CV</Text>
            </TouchableOpacity>
          </View>
        ) : filteredAnalyses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
              No matching scans
            </Text>
            <Text
              style={[styles.emptySubtitle, {color: colors.textSecondary}]}>
              Try selecting another score range filter above.
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredAnalyses}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            contentContainerStyle={[
              styles.listContent,
              {paddingBottom: Math.max(insets.bottom, 24) + SPACING.lg},
            ]}
            showsVerticalScrollIndicator={false}
          />
        )}
      </WadhwaniBackdrop>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterContainer: {
    flexDirection: 'row',
    gap: 16,
  },
  filterTab: {
    paddingVertical: 8,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  filterTabText: {
    fontSize: 13,
  },
  centerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 6,
  },
  cardWrap: {
    position: 'relative',
    marginBottom: SPACING.lg,
  },
  floatingTagPill: {
    position: 'absolute',
    top: -10,
    left: 14,
    zIndex: 2,
    paddingHorizontal: 10,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
  },
  floatingTagText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
  historyCard: {
    borderRadius: RADIUS.lg + 2,
    padding: SPACING.md + 2,
    paddingTop: SPACING.md + 6,
    borderWidth: 1.5,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  roleInfo: {
    flex: 1,
    marginRight: SPACING.sm + 4,
  },
  roleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  dateText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    marginTop: 2,
  },
  deleteIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summarySnippet: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: SPACING.sm + 2,
  },
  progressCardBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm + 4,
    marginBottom: SPACING.md,
    gap: 7,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  scorePillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  scorePillBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  statStripText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  outlineActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineActionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  solidActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidActionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  emptyIconContainer: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md + 2,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 19,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.lg,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  emptyActionText: {
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
    fontSize: 14,
  },
});

export default ScoreHistoryScreen;
