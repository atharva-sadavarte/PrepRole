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
import LinearGradient from '../components/LinearGradient';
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

  const getScoreTheme = (score: number) => {
    if (score >= 80) {
      return {
        bg: colors.successSoft,
        border: colors.successBorder,
        text: colors.success,
      };
    }
    if (score >= 65) {
      return {
        bg: colors.warningSoft,
        border: colors.warningBorder,
        text: colors.warning,
      };
    }
    return {
      bg: colors.errorSoft,
      border: colors.errorBorder,
      text: colors.error,
    };
  };

  const renderItem = ({item}: {item: ResumeAnalysisRecord}) => {
    const scoreStyle = getScoreTheme(item.overall_score);

    return (
      <TouchableOpacity
        style={[
          styles.historyCard,
          {
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          },
        ]}
        activeOpacity={0.82}
        onPress={() => navigation.navigate('CVScoreResult', {analysis: item})}>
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
          <View
            style={[
              styles.scoreBadge,
              {
                backgroundColor: scoreStyle.bg,
                borderColor: scoreStyle.border,
              },
            ]}>
            <Text style={[styles.scoreText, {color: scoreStyle.text}]}>
              {item.overall_score}
            </Text>
          </View>
        </View>

        <Text
          style={[styles.summarySnippet, {color: colors.textSecondary}]}
          numberOfLines={2}>
          {item.summary}
        </Text>

        {/* Subtle Progress/Stats Strip */}
        <View
          style={[
            styles.statsStrip,
            {backgroundColor: colors.bgInput},
          ]}>
          <Text style={[styles.statStripText, {color: colors.textSecondary}]}>
            Role {item.breakdown?.relevance || 0}%  •  Skills{' '}
            {item.breakdown?.skills || 0}%  •  ATS {item.breakdown?.ats || 0}%
          </Text>
        </View>

        <View style={styles.cardBottom}>
          <View style={styles.cardActionsLeft}>
            {item.file_url ? (
              <TouchableOpacity
                onPress={() => openResumeInViewer(item.file_url!)}
                style={styles.textLinkBtn}>
                <Icon name="eye-outline" size={15} color={colors.primaryStart} />
                <Text style={[styles.textLinkLabel, {color: colors.primaryStart}]}>
                  View PDF
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => handleDelete(item.id, item.target_role)}
              style={styles.textLinkBtn}>
              <Icon name="trash-outline" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.openReportBtn,
              {backgroundColor: colors.primaryStart},
            ]}>
            <Text style={styles.openReportBtnText}>View Report</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const newScanButton = (
    <TouchableOpacity
      onPress={() =>
        navigation.getParent()?.navigate('AnalyzeTab', {screen: 'CVUploadMain'})
      }
      activeOpacity={0.85}
      style={[styles.newScanBtn, {backgroundColor: colors.primaryStart}]}>
      <Icon name="add" size={15} color="#FFFFFF" />
      <Text style={styles.newScanText}>New Scan</Text>
    </TouchableOpacity>
  );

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
      <LinearGradient
        colors={[colors.bgDark, colors.gradientMiddle, colors.gradientEnd]}
        style={styles.gradient}>
        <ScreenHeader
          title="Resume History"
          subtitle={
            analyses.length === 1
              ? '1 saved evaluation'
              : `${analyses.length} saved evaluations`
          }
          rightSlot={newScanButton}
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
      </LinearGradient>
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
  newScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  newScanText: {
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
    fontSize: 12,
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
    paddingTop: SPACING.md + 2,
  },
  historyCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md + 2,
    marginBottom: SPACING.sm + 4,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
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
  scoreBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreText: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  summarySnippet: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: SPACING.sm + 2,
  },
  statsStrip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm + 4,
  },
  statStripText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardActionsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  textLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  textLinkLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  openReportBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  openReportBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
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
