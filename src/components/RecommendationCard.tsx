import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {RADIUS, SPACING, ICON_SIZES, FONTS} from '../lib/theme';
import {CVImprovement, PriorityLevel} from '../types/resume';
import Icon from './Icon';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface RecommendationCardProps {
  item: CVImprovement;
  onToggleComplete?: (id: string) => void;
}

export const RecommendationCard: React.FC<RecommendationCardProps> = ({
  item,
  onToggleComplete,
}) => {
  const {colors} = useTheme();
  const {t} = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [completed, setCompleted] = useState(item.completed || false);

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  const handleToggleDone = () => {
    const newState = !completed;
    setCompleted(newState);
    if (onToggleComplete) {
      onToggleComplete(item.id);
    }
  };

  const getPriorityStyle = (priority: PriorityLevel) => {
    switch (priority) {
      case 'high':
        return {
          bg: colors.errorSoft,
          color: colors.error,
          label: t('rec.criticalFix'),
        };
      case 'medium':
        return {
          bg: colors.warningSoft,
          color: colors.warning,
          label: t('rec.recommended'),
        };
      case 'low':
      default:
        return {
          bg: colors.successSoft,
          color: colors.success,
          label: t('rec.polish'),
        };
    }
  };

  const priorityMeta = getPriorityStyle(item.priority);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bgCard,
          borderColor: completed ? colors.successBorder : colors.border,
        },
        completed && styles.cardCompleted,
      ]}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.badgesRow}>
          <View
            style={[
              styles.priorityBadge,
              {backgroundColor: priorityMeta.bg},
            ]}>
            <Text style={[styles.priorityText, {color: priorityMeta.color}]}>
              {priorityMeta.label}
            </Text>
          </View>
          <View
            style={[
              styles.sectionBadge,
              {
                backgroundColor: colors.bgInput,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.sectionText, {color: colors.textSecondary}]}>
              {item.section}
            </Text>
          </View>
        </View>

        {/* Done Checkbox */}
        <TouchableOpacity
          onPress={handleToggleDone}
          hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
          style={[
            styles.checkbox,
            {
              borderColor: completed ? colors.success : colors.borderLight,
              backgroundColor: completed ? colors.success : 'transparent',
            },
          ]}
          activeOpacity={0.7}
          accessibilityLabel={
            completed ? t('rec.markIncomplete') : t('rec.markComplete')
          }>
          {completed && (
            <Icon name="checkmark" size={14} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      {/* Main Title & Description */}
      <TouchableOpacity
        onPress={toggleExpand}
        activeOpacity={0.8}
        style={styles.contentClickable}>
        <Text
          style={[
            styles.title,
            {color: colors.textPrimary},
            completed && [styles.textCrossed, {color: colors.textMuted}],
          ]}>
          {item.title}
        </Text>

        <Text
          style={[styles.description, {color: colors.textSecondary}]}
          numberOfLines={expanded ? undefined : 2}>
          {item.description}
        </Text>
      </TouchableOpacity>

      {/* Expandable Example / Suggestion Box */}
      {expanded && item.example ? (
        <View
          style={[
            styles.exampleBox,
            {
              backgroundColor: colors.accentTint,
              borderColor: colors.accentBorder,
              borderLeftColor: colors.accent,
            },
          ]}>
          <View style={styles.exampleHeader}>
            <View
              style={[
                styles.exampleIconBadge,
                {backgroundColor: colors.accentSoft},
              ]}>
              <Icon
                name="bulb"
                size={12}
                color={colors.accent}
              />
            </View>
            <Text style={[styles.exampleTitle, {color: colors.accent}]}>
              {t('rec.suggestedRewrite')}
            </Text>
          </View>
          <Text style={[styles.exampleText, {color: colors.textPrimary}]}>
            {item.example}
          </Text>
        </View>
      ) : null}

      {/* Expand / Collapse Footer */}
      {item.example ? (
        <TouchableOpacity
          onPress={toggleExpand}
          style={[styles.footerToggle, {borderTopColor: colors.border}]}
          activeOpacity={0.6}>
          <Text style={[styles.footerToggleText, {color: colors.accent}]}>
            {expanded ? t('rec.hideRewrite') : t('rec.viewRewrite')}
          </Text>
          <Icon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={ICON_SIZES.sm}
            color={colors.accent}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm + 4,
    borderWidth: 1,
  },
  cardCompleted: {
    opacity: 0.72,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs + 2,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    flex: 1,
    flexWrap: 'wrap',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  priorityText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  sectionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  sectionText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: SPACING.sm,
  },
  contentClickable: {
    marginTop: 2,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 4,
  },
  textCrossed: {
    textDecorationLine: 'line-through',
  },
  description: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  exampleBox: {
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 4,
    marginTop: SPACING.sm + 4,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  exampleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  exampleIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  exampleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  exampleText: {
    fontFamily: FONTS.mediumItalic,
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  footerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm + 4,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerToggleText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
});

export default RecommendationCard;
