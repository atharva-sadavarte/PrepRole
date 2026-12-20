import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import LinearGradient from './LinearGradient';
import {useTheme} from '../context/ThemeContext';
import {useLanguage} from '../context/LanguageContext';
import {SPACING, RADIUS, FONTS} from '../lib/theme';
import Icon from './Icon';
import {resendVerificationEmail} from '../services/authService';

interface EmailVerificationModalProps {
  visible: boolean;
  email: string;
  onClose: () => void;
  onContinueToSignIn: () => void;
}

export const EmailVerificationModal: React.FC<EmailVerificationModalProps> = ({
  visible,
  email,
  onClose,
  onContinueToSignIn,
}) => {
  const {colors} = useTheme();
  const {t} = useLanguage();
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(60);

  useEffect(() => {
    let interval: any;
    if (visible && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [visible, resendTimer]);

  // Reset timer when opened
  useEffect(() => {
    if (visible) {
      setResendTimer(60);
    }
  }, [visible]);

  const handleResend = async () => {
    if (resendTimer > 0 || !email) return;

    try {
      setLoading(true);
      const res = await resendVerificationEmail(email);
      if (res.success) {
        setResendTimer(60);
        Alert.alert(
          t('verify.emailResent'),
          t('verify.emailResentMsg', {email}),
        );
      } else {
        Alert.alert(t('forgot.resendFailedTitle'), res.message);
      }
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('forgot.genericError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={[styles.overlay, {backgroundColor: colors.overlay}]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              shadowColor: colors.cardShadow,
            },
          ]}>
          {/* Header Icon */}
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: colors.accentTint,
                borderColor: colors.accentBorder,
              },
            ]}>
            <Icon
              name="mail-unread-outline"
              size={26}
              color={colors.primaryStart}
            />
          </View>

          <Text style={[styles.title, {color: colors.textPrimary}]}>
            {t('verify.title')}
          </Text>

          <Text style={[styles.body, {color: colors.textSecondary}]}>
            {t('verify.sentTo')}
          </Text>
          <Text style={[styles.emailHighlight, {color: colors.primaryStart}]}>
            {email}
          </Text>

          <Text style={[styles.instructions, {color: colors.textMuted}]}>
            {t('verify.instructions')}
          </Text>

          {/* Action: Proceed to Sign In */}
          <TouchableOpacity
            onPress={onContinueToSignIn}
            activeOpacity={0.88}
            style={styles.buttonWrapper}>
            <LinearGradient
              colors={[colors.primaryStart, colors.primaryEnd]}
              style={styles.gradientButton}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}>
              <Text style={styles.buttonText}>{t('verify.backSignIn')}</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Resend Link */}
          <View style={styles.resendRow}>
            <Text style={[styles.resendHint, {color: colors.textMuted}]}>
              {t('verify.didntReceive')}{' '}
            </Text>
            <TouchableOpacity
              onPress={handleResend}
              disabled={resendTimer > 0 || loading}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.primaryStart} />
              ) : (
                <Text
                  style={[
                    styles.resendLink,
                    {
                      color:
                        resendTimer > 0
                          ? colors.textMuted
                          : colors.primaryStart,
                    },
                  ]}>
                  {resendTimer > 0
                    ? t('forgot.resendIn', {sec: resendTimer})
                    : t('verify.resendEmail')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  card: {
    width: '100%',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg + 4,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 2,
  },
  emailHighlight: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    textAlign: 'center',
    marginVertical: 4,
  },
  instructions: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: SPACING.xs,
    marginBottom: SPACING.lg,
  },
  buttonWrapper: {
    width: '100%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  gradientButton: {
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
  },
  buttonText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  resendHint: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
  },
  resendLink: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
});

export default EmailVerificationModal;

