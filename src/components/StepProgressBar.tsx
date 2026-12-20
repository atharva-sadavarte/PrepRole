import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {useTheme} from '../context/ThemeContext';
import {FONTS, SPACING} from '../lib/theme';
import Icon from './Icon';

export interface StepItem {
  label: string;
  status: 'done' | 'active' | 'pending';
}

interface StepProgressBarProps {
  steps: StepItem[];
}

/**
 * Clean 1-2-3 horizontal stepper matching the minimalist step layout
 * (completed grey/success circle, solid accent active circle, outlined upcoming circle).
 */
export const StepProgressBar: React.FC<StepProgressBarProps> = ({steps}) => {
  const {colors} = useTheme();

  return (
    <View
      style={[
        styles.container,
        steps.length === 2 && styles.containerTwoSteps,
      ]}>
      {steps.map((step, index) => {
        const isDone = step.status === 'done';
        const isActive = step.status === 'active';
        const isLast = index === steps.length - 1;

        return (
          <React.Fragment key={step.label}>
            <View style={styles.stepCol}>
              <View
                style={[
                  styles.circle,
                  isDone && {
                    backgroundColor: colors.textMuted,
                    borderColor: colors.textMuted,
                  },
                  isActive && {
                    backgroundColor: colors.primaryStart,
                    borderColor: colors.primaryStart,
                  },
                  !isDone &&
                    !isActive && {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.primaryStart,
                    },
                ]}>
                {isDone ? (
                  <Icon name="checkmark" size={14} color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      styles.circleText,
                      {
                        color: isActive ? '#FFFFFF' : colors.primaryStart,
                      },
                    ]}>
                    {index + 1}
                  </Text>
                )}
              </View>
              <Text
                style={[
                  styles.label,
                  {
                    color: isActive
                      ? colors.textPrimary
                      : isDone
                      ? colors.textSecondary
                      : colors.textMuted,
                    fontFamily: isActive ? FONTS.bold : FONTS.medium,
                  },
                ]}
                numberOfLines={2}>
                {step.label}
              </Text>
            </View>

            {!isLast && (
              <View
                style={[
                  styles.connector,
                  {
                    borderColor: isDone ? colors.primaryStart : colors.borderLight,
                  },
                ]}
              />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  containerTwoSteps: {
    paddingHorizontal: SPACING.xl,
  },
  stepCol: {
    alignItems: 'center',
    width: 84,
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  circleText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  label: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 14,
  },
  connector: {
    flex: 1,
    height: 1,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    marginTop: 14,
    marginHorizontal: -6,
  },
});

export default StepProgressBar;
