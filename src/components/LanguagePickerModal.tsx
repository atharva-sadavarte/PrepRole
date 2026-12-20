import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TouchableWithoutFeedback,
} from 'react-native';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {SUPPORTED_LANGUAGES, LanguageOption} from '../i18n/languages';
import {FONTS, RADIUS, SPACING} from '../lib/theme';
import Icon from './Icon';

interface LanguagePickerModalProps {
  visible: boolean;
  selectedCode?: string;
  subtitle?: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

const INDIA_LANGUAGES = SUPPORTED_LANGUAGES.filter(l => l.region === 'india');
const GLOBAL_LANGUAGES = SUPPORTED_LANGUAGES.filter(l => l.region === 'global');

export const LanguagePickerModal: React.FC<LanguagePickerModalProps> = ({
  visible,
  selectedCode,
  subtitle,
  onSelect,
  onClose,
}) => {
  const {colors} = useTheme();
  const {language, t} = useLanguage();
  const activeCode = selectedCode || language;

  const renderRow = (lang: LanguageOption) => {
    const selected = activeCode === lang.code;
    return (
      <TouchableOpacity
        key={lang.code}
        onPress={() => onSelect(lang.code)}
        activeOpacity={0.8}
        style={[
          styles.langRow,
          {
            backgroundColor: selected ? colors.accentTint : colors.bgInput,
            borderColor: selected ? colors.primaryStart : colors.border,
          },
        ]}>
        <View style={styles.langInfo}>
          <Text
            style={[
              styles.langNative,
              {
                color: selected ? colors.primaryStart : colors.textPrimary,
                fontFamily: selected ? FONTS.bold : FONTS.semiBold,
              },
            ]}>
            {lang.nativeLabel}
          </Text>
          {lang.nativeLabel !== lang.label && (
            <Text style={[styles.langEnglish, {color: colors.textSecondary}]}>
              {lang.label}
            </Text>
          )}
        </View>
        <View style={styles.langRight}>
          <Text
            style={[
              styles.langCodeBadge,
              {
                color: selected ? colors.primaryStart : colors.textMuted,
              },
            ]}>
            {lang.shortCode}
          </Text>
          {selected && (
            <Icon name="checkmark-circle" size={18} color={colors.primaryStart} />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                },
              ]}>
              <View style={styles.headerRow}>
                <View style={styles.headerTitleCol}>
                  <Text style={[styles.title, {color: colors.textPrimary}]}>
                    {t('lang.title')}
                  </Text>
                  <Text style={[styles.subtitle, {color: colors.textSecondary}]}>
                    {subtitle || t('lang.subtitle')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                  style={[styles.closeBtn, {backgroundColor: colors.bgInput}]}>
                  <Icon name="close" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.listScroll}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}>
                <Text
                  style={[styles.sectionLabel, {color: colors.primaryStart}]}>
                  {t('lang.indiaSection')}
                </Text>
                {INDIA_LANGUAGES.map(renderRow)}

                <Text
                  style={[
                    styles.sectionLabel,
                    styles.sectionGap,
                    {color: colors.textMuted},
                  ]}>
                  {t('lang.globalSection')}
                </Text>
                {GLOBAL_LANGUAGES.map(renderRow)}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md + 4,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '82%',
    borderRadius: RADIUS.xl + 2,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  headerTitleCol: {
    flex: 1,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listScroll: {
    maxHeight: 420,
  },
  listContent: {
    gap: 8,
    paddingBottom: SPACING.xs,
  },
  sectionLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  sectionGap: {
    marginTop: SPACING.sm + 4,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
  },
  langInfo: {
    flex: 1,
    gap: 1,
  },
  langNative: {
    fontSize: 14.5,
  },
  langEnglish: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  langRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langCodeBadge: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
});

export default LanguagePickerModal;
