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
import {useLanguage} from '../context/LanguageContext';
import {RADIUS, SPACING, ICON_SIZES, FONTS} from '../lib/theme';
import {
  getUserAnalyses,
  deleteAnalysis,
  openResumeInViewer,
} from '../services/resumeService';
import {getUserInterviewSessions} from '../services/interviewSessionService';
import {getUserJourneys} from '../services/interviewCoachService';
import {getPersonalPitches} from '../services/pitchTrainerService';
import {ResumeAnalysisRecord} from '../types/resume';
import {InterviewSessionRecord} from '../types/interview';
import {InterviewJourney} from '../types/interviewCoach';
import {PersonalPitch} from '../types/pitchTrainer';
import ScreenHeader from '../components/ScreenHeader';
import Icon from '../components/Icon';
import type {Session} from '@supabase/supabase-js';

interface ScoreHistoryScreenProps {
  session: Session;
  navigation: any;
}

type VoiceHistoryEntry =
  | {
      kind: 'drill';
      id: string;
      title: string;
      subtitle: string;
      scoreLabel?: string;
      date: string;
      summary: string;
      raw: InterviewSessionRecord;
    }
  | {
      kind: 'pitch';
      id: string;
      title: string;
      subtitle: string;
      scoreLabel?: string;
      date: string;
      summary: string;
      raw: PersonalPitch;
    }
  | {
      kind: 'coach';
      id: string;
      title: string;
      subtitle: string;
      scoreLabel?: string;
      date: string;
      summary: string;
      raw: InterviewJourney;
    };

export const ScoreHistoryScreen: React.FC<ScoreHistoryScreenProps> = ({
  session,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {t} = useLanguage();
  const [analyses, setAnalyses] = useState<ResumeAnalysisRecord[]>([]);
  const [sessions, setSessions] = useState<InterviewSessionRecord[]>([]);
  const [journeys, setJourneys] = useState<InterviewJourney[]>([]);
  const [pitches, setPitches] = useState<PersonalPitch[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<'cv' | 'voice'>('cv');
  const [filter, setFilter] = useState<'all' | 'high' | 'mid' | 'low'>('all');

  const fetchHistory = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const [cvData, sessionData, journeyData, pitchData] =
          await Promise.all([
            getUserAnalyses(session.user.id).catch(() => []),
            getUserInterviewSessions(session.user.id).catch(() => []),
            getUserJourneys(session.user.id).catch(() => []),
            getPersonalPitches(session.user.id).catch(() => []),
          ]);
        setAnalyses(cvData);
        setSessions(sessionData);
        setJourneys(journeyData);
        setPitches(pitchData);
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

  const roleProgressions = useMemo(() => {
    const byRole = new Map<string, ResumeAnalysisRecord[]>();
    for (const item of analyses) {
      const key = (item.target_role || '').trim().toLowerCase();
      if (!key) continue;
      const existing = byRole.get(key) || [];
      existing.push(item);
      byRole.set(key, existing);
    }
    const items: Array<{
      role: string;
      count: number;
      firstScore: number;
      latestScore: number;
      delta: number;
    }> = [];
    byRole.forEach(list => {
      if (list.length < 2) return;
      const latest = list[0];
      const earliest = list[list.length - 1];
      const delta = (latest.overall_score || 0) - (earliest.overall_score || 0);
      items.push({
        role: latest.target_role,
        count: list.length,
        firstScore: earliest.overall_score || 0,
        latestScore: latest.overall_score || 0,
        delta,
      });
    });
    return items.slice(0, 3);
  }, [analyses]);

  const voiceItems = useMemo<VoiceHistoryEntry[]>(() => {
    const entries: VoiceHistoryEntry[] = [
      ...sessions.map(s => ({
        kind: 'drill' as const,
        id: `drill-${s.id}`,
        title: s.target_role,
        subtitle: t('history.drillSubtitle', {
          sec: s.duration_seconds || 0,
          mode:
            s.recording_mode === 'video' ? t('common.video') : t('common.audio'),
        }),
        scoreLabel: `${s.overall_score}%`,
        date: s.created_at,
        summary: s.summary,
        raw: s,
      })),
      ...pitches.map(p => ({
        kind: 'pitch' as const,
        id: `pitch-${p.id}`,
        title: p.jobRole,
        subtitle: t('history.pitchSubtitle', {
          lang: (p.language || 'en').split('-')[0].toUpperCase(),
          status:
            p.status === 'saved'
              ? t('history.statusEvaluated')
              : t('history.statusDraft'),
        }),
        scoreLabel:
          typeof p.analysis?.overallRating === 'number'
            ? `${p.analysis.overallRating.toFixed(1)}/5`
            : undefined,
        date: p.updatedAt || p.createdAt,
        summary:
          p.analysis?.scoreBandLabel ||
          p.notes?.introduction ||
          t('history.pitchDefaultSummary'),
        raw: p,
      })),
      ...journeys.map(j => ({
        kind: 'coach' as const,
        id: `coach-${j.id}`,
        title: j.jobRole,
        subtitle: t('history.coachSubtitle', {
          round: Math.min(10, j.currentRoundNumber || 1),
          status:
            j.status === 'completed'
              ? t('history.statusCompleted')
              : t('history.statusInProgress'),
        }),
        date: j.updatedAt || j.createdAt,
        summary: j.experienceTrack
          ? t('history.coachJourneySub', {
              track:
                j.experienceTrack === 'fresher'
                  ? t('history.trackFresher')
                  : j.experienceTrack === 'leadership'
                  ? t('history.trackLead')
                  : t('history.trackExperienced'),
            })
          : t('history.coachDefaultSub'),
        raw: j,
      })),
    ];

    return entries.sort(
      (a, b) =>
        new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
    );
  }, [sessions, pitches, journeys, t]);

  const handleOpenVoiceItem = (entry: VoiceHistoryEntry) => {
    if (entry.kind === 'drill') {
      navigation.navigate('InterviewResult', {analysis: entry.raw});
      return;
    }
    if (entry.kind === 'pitch') {
      if (entry.raw.analysis) {
        navigation.navigate('PitchTrainerFeedback', {
          pitchId: entry.raw.id,
          jobRole: entry.raw.jobRole,
          isView: true,
          initialPitch: entry.raw,
        });
      } else {
        navigation.getParent()?.navigate('HomeTab', {
          screen: 'PitchTrainerRecord',
          params: {
            pitchId: entry.raw.id,
            jobRole: entry.raw.jobRole,
            notes: entry.raw.notes,
            language: entry.raw.language || 'en',
          },
        });
      }
      return;
    }
    if ((entry.raw.rounds || []).length > 0) {
      navigation.navigate('InterviewCoachResult', {
        journeyId: entry.raw.id,
        roundNumber: entry.raw.rounds.length,
        jobRole: entry.raw.jobRole,
      });
    } else {
      navigation.getParent()?.navigate('HomeTab', {
        screen: 'InterviewCoach',
        params: {resumeOngoingFromMenu: true},
      });
    }
  };

  const handleDelete = (id: string, role: string) => {
    Alert.alert(
      t('history.deleteTitle'),
      t('history.deleteConfirm', {role}),
      [
        {text: t('common.cancel'), style: 'cancel'},
        {
          text: t('common.delete'),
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
        label: t('history.tierStrong'),
        bg: colors.successSoft,
        border: colors.successBorder,
        text: colors.success,
      };
    }
    if (score >= 65) {
      return {
        label: t('history.tierDeveloping'),
        bg: colors.warningSoft,
        border: colors.warningBorder,
        text: colors.warning,
      };
    }
    return {
      label: t('history.tierNeedsBoost'),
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
                {t('history.atsMatchScore')}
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
              {t('history.breakdownStats', {
                rel: item.breakdown?.relevance || 0,
                skills: item.breakdown?.skills || 0,
                ats: item.breakdown?.ats || 0,
              })}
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
                  {t('history.viewPdf')}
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
              <Text style={styles.solidActionText}>{t('history.viewReport')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const renderVoiceItem = ({item}: {item: VoiceHistoryEntry}) => {
    const tagConfig =
      item.kind === 'drill'
        ? {label: t('history.tagDrill'), color: colors.success, icon: 'mic-outline'}
        : item.kind === 'pitch'
        ? {label: t('history.tagPitch'), color: colors.primaryStart, icon: 'easel-outline'}
        : {
            label: t('history.tagCoach'),
            color: colors.accent,
            icon: 'chatbubbles-outline',
          };

    return (
      <View style={styles.cardWrap}>
        <View
          style={[styles.floatingTagPill, {backgroundColor: tagConfig.color}]}>
          <Text style={styles.floatingTagText}>{tagConfig.label}</Text>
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
                {item.title}
              </Text>
              <Text style={[styles.dateText, {color: colors.textMuted}]}>
                {item.subtitle} • {formatDate(item.date)}
              </Text>
            </View>
            {item.scoreLabel && (
              <View
                style={[
                  styles.scorePillBadge,
                  {backgroundColor: tagConfig.color},
                ]}>
                <Text style={styles.scorePillBadgeText}>{item.scoreLabel}</Text>
              </View>
            )}
          </View>

          <Text
            style={[styles.summarySnippet, {color: colors.textSecondary}]}
            numberOfLines={2}>
            {item.summary}
          </Text>

          <TouchableOpacity
            onPress={() => handleOpenVoiceItem(item)}
            activeOpacity={0.85}
            style={[
              styles.solidActionBtn,
              {backgroundColor: tagConfig.color},
            ]}>
            <Text style={styles.solidActionText}>
              {item.kind === 'coach' && (item.raw.rounds || []).length === 0
                ? t('history.resumeJourney')
                : t('history.openReport')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const filterSlot = (
    <View>
      <View
        style={[
          styles.sectionSwitcherRow,
          {borderBottomColor: colors.border},
        ]}>
        {(
          [
            {key: 'cv', label: t('history.tabCv', {count: analyses.length})},
            {
              key: 'voice',
              label: t('history.tabVoice', {count: voiceItems.length}),
            },
          ] as const
        ).map(tab => {
          const isActive = activeSection === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveSection(tab.key)}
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
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeSection === 'cv' && analyses.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.subFilterContainer}>
          {(
            [
              {key: 'all', label: t('history.filterAll', {count: analyses.length})},
              {
                key: 'high',
                label: t('history.filterHigh', {
                  count: analyses.filter(a => a.overall_score >= 80).length,
                }),
              },
              {
                key: 'mid',
                label: t('history.filterMid', {
                  count: analyses.filter(
                    a => a.overall_score >= 65 && a.overall_score < 80,
                  ).length,
                }),
              },
              {
                key: 'low',
                label: t('history.filterLow', {
                  count: analyses.filter(a => a.overall_score < 65).length,
                }),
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
                  styles.subFilterChip,
                  {
                    backgroundColor: isActive
                      ? colors.accentTint
                      : colors.bgInput,
                    borderColor: isActive
                      ? colors.primaryStart
                      : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.subFilterChipText,
                    {
                      color: isActive
                        ? colors.primaryStart
                        : colors.textSecondary,
                      fontFamily: isActive ? FONTS.bold : FONTS.medium,
                    },
                  ]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title={t('history.title')}
          subtitle={t('history.subtitle')}
          bottomSlot={filterSlot}
        />

        {loading ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color={colors.primaryStart} />
          </View>
        ) : activeSection === 'voice' ? (
          voiceItems.length === 0 ? (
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
                  name="mic-outline"
                  size={44}
                  color={colors.primaryStart}
                />
              </View>
              <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
                {t('history.emptyVoiceTitle')}
              </Text>
              <Text
                style={[styles.emptySubtitle, {color: colors.textSecondary}]}>
                {t('history.emptyVoiceSub')}
              </Text>
            </View>
          ) : (
            <FlatList
              data={voiceItems}
              keyExtractor={item => item.id}
              renderItem={renderVoiceItem}
              contentContainerStyle={[
                styles.listContent,
                {paddingBottom: Math.max(insets.bottom, 24) + SPACING.lg},
              ]}
              showsVerticalScrollIndicator={false}
            />
          )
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
              {t('history.emptyCvTitle')}
            </Text>
            <Text
              style={[styles.emptySubtitle, {color: colors.textSecondary}]}>
              {t('history.emptyCvSub')}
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
              <Text style={styles.emptyActionText}>{t('history.emptyCvCta')}</Text>
            </TouchableOpacity>
          </View>
        ) : filteredAnalyses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>
              {t('history.emptyFilterTitle')}
            </Text>
            <Text
              style={[styles.emptySubtitle, {color: colors.textSecondary}]}>
              {t('history.emptyFilterSub')}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredAnalyses}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            ListHeaderComponent={
              roleProgressions.length > 0 ? (
                <View
                  style={[
                    styles.deltaBanner,
                    cardShadowStyle,
                    {
                      backgroundColor: cardSurface,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <View style={styles.deltaHeaderRow}>
                    <Icon
                      name="trending-up-outline"
                      size={16}
                      color={colors.primaryStart}
                    />
                    <Text
                      style={[
                        styles.deltaHeaderTitle,
                        {color: colors.textPrimary},
                      ]}>
                      {t('history.roleProgressionTitle')}
                    </Text>
                  </View>
                  {roleProgressions.map(prog => (
                    <View key={prog.role} style={styles.deltaItemRow}>
                      <Text
                        style={[
                          styles.deltaRoleText,
                          {color: colors.textSecondary},
                        ]}
                        numberOfLines={1}>
                        {t('history.roleProgressionCount', {
                          role: prog.role,
                          count: prog.count,
                        })}
                      </Text>
                      <Text
                        style={[
                          styles.deltaValueText,
                          {
                            color:
                              prog.delta >= 0 ? colors.success : colors.warning,
                          },
                        ]}>
                        {prog.firstScore}% → {prog.latestScore}% (
                        {prog.delta >= 0 ? `+${prog.delta}` : prog.delta})
                      </Text>
                    </View>
                  ))}
                </View>
              ) : undefined
            }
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
  sectionSwitcherRow: {
    flexDirection: 'row',
    gap: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  subFilterContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
  },
  subFilterChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  subFilterChipText: {
    fontSize: 12,
  },
  deltaBanner: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    gap: 6,
  },
  deltaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  deltaHeaderTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  deltaItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  deltaRoleText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  deltaValueText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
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
