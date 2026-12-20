import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
  ActivityIndicator,
  Image,
  ScrollView,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import LinearGradient from '../components/LinearGradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { supabase } from '../lib/supabase';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { SPACING, RADIUS, FONTS } from '../lib/theme';
import Icon from '../components/Icon';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import EmailVerificationModal from '../components/EmailVerificationModal';
import LegalDocumentModal, { LegalDocumentType } from '../components/LegalDocumentModal';
import {
  signInWithEmail,
  signUpWithEmail,
  isValidEmail,
  isValidPassword,
} from '../services/authService';

const GOOGLE_WEB_CLIENT_ID =
  '879098542160-7374vk24bv0i9llla0ie3lr0b2o6ge4s.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID = ''; // Add iOS OAuth Client ID + reversed URL scheme in Info.plist for iOS Google Sign-In

if (Platform.OS === 'android' || GOOGLE_IOS_CLIENT_ID) {
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    ...(GOOGLE_IOS_CLIENT_ID ? { iosClientId: GOOGLE_IOS_CLIENT_ID } : {}),
    offlineAccess: true,
  });
}

type AuthMode = 'signin' | 'signup';
type FocusField = 'name' | 'email' | 'password' | 'confirm' | null;

const AuthScreen = () => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();

  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [focusedField, setFocusedField] = useState<FocusField>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [emailLoading, setEmailLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [showForgotModal, setShowForgotModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('');
  const [legalModalType, setLegalModalType] = useState<LegalDocumentType | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleSwitchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setFocusedField(null);
  };

  const handleEmailAuth = async () => {
    const cleanEmail = email.trim();
    const cleanPassword = password;

    if (!cleanEmail) {
      Alert.alert(t('auth.required'), t('auth.enterEmail'));
      return;
    }

    if (!isValidEmail(cleanEmail)) {
      Alert.alert(t('auth.invalidEmail'), t('auth.enterValidEmail'));
      return;
    }

    if (!cleanPassword) {
      Alert.alert(t('auth.required'), t('auth.enterPassword'));
      return;
    }

    if (authMode === 'signin') {
      try {
        setEmailLoading(true);
        const result = await signInWithEmail(cleanEmail, cleanPassword);

        if (!result.success) {
          if (result.isEmailUnconfirmed) {
            setUnconfirmedEmail(cleanEmail);
            setShowVerificationModal(true);
          } else {
            Alert.alert(
              t('auth.signInFailed'),
              result.message || t('auth.signInErrorTitle'),
            );
          }
        }
      } catch (err: any) {
        Alert.alert(t('common.error'), err?.message || t('auth.signInErrorTitle'));
      } finally {
        setEmailLoading(false);
      }
    } else {
      const cleanName = fullName.trim();
      if (!cleanName) {
        Alert.alert(t('auth.required'), t('auth.enterFullName'));
        return;
      }

      if (!isValidPassword(cleanPassword)) {
        Alert.alert(
          t('auth.passwordTooShort'),
          t('auth.passwordMinLength'),
        );
        return;
      }

      if (cleanPassword !== confirmPassword) {
        Alert.alert(t('auth.passwordMismatch'), t('auth.passwordsDontMatch'));
        return;
      }

      try {
        setEmailLoading(true);
        const result = await signUpWithEmail(
          cleanEmail,
          cleanPassword,
          cleanName,
        );

        if (!result.success) {
          if (result.isAlreadyRegistered) {
            Alert.alert(
              t('auth.accountExists'),
              result.message,
              [
                { text: t('common.cancel'), style: 'cancel' },
                {
                  text: t('auth.switchToSignIn'),
                  onPress: () => handleSwitchMode('signin'),
                },
              ],
            );
          } else {
            Alert.alert(t('auth.regFailed'), result.message);
          }
        } else if (result.requiresConfirmation) {
          setUnconfirmedEmail(cleanEmail);
          setShowVerificationModal(true);
        }
      } catch (err: any) {
        Alert.alert(t('common.error'), err?.message || t('auth.regFailed'));
      } finally {
        setEmailLoading(false);
      }
    }
  };

  const handleGoogleSignIn = async () => {
    if (Platform.OS === 'ios' && !GOOGLE_IOS_CLIENT_ID) {
      Alert.alert(
        t('auth.iosGoogleUnavailableTitle'),
        t('auth.iosGoogleUnavailableMsg'),
      );
      return;
    }

    try {
      setGoogleLoading(true);
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();

      if (response.type === 'cancelled') {
        return;
      }

      const idToken = response?.data?.idToken;

      if (!idToken) {
        throw new Error(
          'No ID token received from Google. Please verify webClientId configuration.',
        );
      }

      const { error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (error) {
        Alert.alert(t('auth.authFailedTitle'), error.message);
      }
    } catch (error: any) {
      if (
        error.code !== statusCodes.SIGN_IN_CANCELLED &&
        error.code !== statusCodes.IN_PROGRESS
      ) {
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          Alert.alert(
            t('auth.playServicesTitle'),
            t('auth.playServicesMsg'),
          );
        } else if (String(error.code) === '10') {
          Alert.alert(
            t('auth.googleConfigErrTitle'),
            t('auth.googleConfigErrMsg'),
          );
        } else {
          Alert.alert(
            t('auth.signInErrorTitle'),
            error?.message || `Error code: ${error?.code || 'unknown'}`,
          );
        }
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const topInset =
    Platform.OS === 'android'
      ? (StatusBar.currentHeight || 24) + SPACING.md
      : Math.max(insets.top, 20) + SPACING.sm;

  return (
    <View style={[styles.container, { backgroundColor: colors.bgDark }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <LinearGradient
        colors={[colors.bgDark, colors.gradientMiddle, colors.gradientEnd]}
        style={styles.gradient}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}>
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: topInset,
                paddingBottom: Math.max(insets.bottom, 16) + SPACING.lg,
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}>
            <Animated.View
              style={[
                styles.contentWrapper,
                { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
              ]}>
              {/* Editorial Brand Lockup */}
              <View style={styles.brandHeader}>
                <View
                  style={[
                    styles.logoBadgeFrame,
                    {
                      backgroundColor: colors.accentTint,
                      borderColor: colors.accentBorder,
                    },
                  ]}>
                  <Image
                    source={require('../assets/brand_icon.png')}
                    style={styles.logoBadgeImage}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.brandTextCol}>
                  <Text style={[styles.logoTitle, { color: colors.textPrimary }]}>
                    PrepRole
                  </Text>
                  <Text style={[styles.logoTagline, { color: colors.accent }]}>
                    {t('auth.badge')}
                  </Text>
                </View>
              </View>

              {/* Headline */}
              <View style={styles.headerTextBlock}>
                <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
                  {authMode === 'signin'
                    ? t('auth.welcomeBack')
                    : t('auth.createAccountTitle')}
                </Text>
                <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
                  {authMode === 'signin'
                    ? t('auth.signInSub')
                    : t('auth.signUpSub')}
                </Text>
              </View>

              {/* Segmented Mode Switcher */}
              <View
                style={[
                  styles.tabContainer,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                  },
                ]}>
                <TouchableOpacity
                  style={[
                    styles.tabButton,
                    authMode === 'signin' && [
                      styles.tabButtonActive,
                      {
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                        shadowColor: colors.cardShadow,
                      },
                    ],
                  ]}
                  onPress={() => handleSwitchMode('signin')}
                  activeOpacity={0.85}>
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color:
                          authMode === 'signin'
                            ? colors.textPrimary
                            : colors.textMuted,
                        fontFamily:
                          authMode === 'signin' ? FONTS.bold : FONTS.medium,
                      },
                    ]}>
                    {t('auth.tabSignIn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.tabButton,
                    authMode === 'signup' && [
                      styles.tabButtonActive,
                      {
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                        shadowColor: colors.cardShadow,
                      },
                    ],
                  ]}
                  onPress={() => handleSwitchMode('signup')}
                  activeOpacity={0.85}>
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color:
                          authMode === 'signup'
                            ? colors.textPrimary
                            : colors.textMuted,
                        fontFamily:
                          authMode === 'signup' ? FONTS.bold : FONTS.medium,
                      },
                    ]}>
                    {t('auth.tabCreate')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Form Surface */}
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                    shadowColor: colors.cardShadow,
                  },
                ]}>
                {authMode === 'signup' && (
                  <View style={styles.inputGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                      {t('auth.fullName')}
                    </Text>
                    <View
                      style={[
                        styles.inputContainer,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor:
                            focusedField === 'name'
                              ? colors.primaryStart
                              : colors.border,
                        },
                      ]}>
                      <Icon
                        name="person-outline"
                        size={18}
                        color={
                          focusedField === 'name'
                            ? colors.primaryStart
                            : colors.textMuted
                        }
                        style={styles.fieldIcon}
                      />
                      <TextInput
                        style={[styles.textInput, { color: colors.textPrimary }]}
                        placeholder={t('auth.fullNamePlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="words"
                        autoCorrect={false}
                        value={fullName}
                        onFocus={() => setFocusedField('name')}
                        onBlur={() => setFocusedField(null)}
                        onChangeText={setFullName}
                      />
                    </View>
                  </View>
                )}

                <View style={styles.inputGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    {t('auth.emailLabel')}
                  </Text>
                  <View
                    style={[
                      styles.inputContainer,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor:
                          focusedField === 'email'
                            ? colors.primaryStart
                            : colors.border,
                      },
                    ]}>
                    <Icon
                      name="mail-outline"
                      size={18}
                      color={
                        focusedField === 'email'
                          ? colors.primaryStart
                          : colors.textMuted
                      }
                      style={styles.fieldIcon}
                    />
                    <TextInput
                      style={[styles.textInput, { color: colors.textPrimary }]}
                      placeholder={t('auth.emailPlaceholder')}
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={email}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setEmail}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <View style={styles.labelRow}>
                    <Text
                      style={[
                        styles.fieldLabelInline,
                        { color: colors.textSecondary },
                      ]}>
                      {t('auth.passwordLabel')}
                    </Text>
                    {authMode === 'signin' && (
                      <TouchableOpacity
                        onPress={() => setShowForgotModal(true)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Text
                          style={[
                            styles.forgotPasswordText,
                            { color: colors.primaryStart },
                          ]}>
                          {t('auth.forgotPassword')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View
                    style={[
                      styles.inputContainer,
                      {
                        backgroundColor: colors.bgInput,
                        borderColor:
                          focusedField === 'password'
                            ? colors.primaryStart
                            : colors.border,
                      },
                    ]}>
                    <Icon
                      name="lock-closed-outline"
                      size={18}
                      color={
                        focusedField === 'password'
                          ? colors.primaryStart
                          : colors.textMuted
                      }
                      style={styles.fieldIcon}
                    />
                    <TextInput
                      style={[styles.textInput, { color: colors.textPrimary }]}
                      placeholder={
                        authMode === 'signup'
                          ? t('auth.passwordPlaceholderSignUp')
                          : t('auth.passwordPlaceholderSignIn')
                      }
                      placeholderTextColor={colors.textMuted}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      value={password}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Icon
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {authMode === 'signup' && (
                  <View style={styles.inputGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                      {t('auth.confirmPassword')}
                    </Text>
                    <View
                      style={[
                        styles.inputContainer,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor:
                            focusedField === 'confirm'
                              ? colors.primaryStart
                              : colors.border,
                        },
                      ]}>
                      <Icon
                        name="lock-closed-outline"
                        size={18}
                        color={
                          focusedField === 'confirm'
                            ? colors.primaryStart
                            : colors.textMuted
                        }
                        style={styles.fieldIcon}
                      />
                      <TextInput
                        style={[styles.textInput, { color: colors.textPrimary }]}
                        placeholder={t('auth.confirmPasswordPlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        secureTextEntry={!showConfirmPassword}
                        autoCapitalize="none"
                        value={confirmPassword}
                        onFocus={() => setFocusedField('confirm')}
                        onBlur={() => setFocusedField(null)}
                        onChangeText={setConfirmPassword}
                      />
                      <TouchableOpacity
                        onPress={() =>
                          setShowConfirmPassword(!showConfirmPassword)
                        }
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Icon
                          name={
                            showConfirmPassword
                              ? 'eye-off-outline'
                              : 'eye-outline'
                          }
                          size={18}
                          color={colors.textMuted}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <TouchableOpacity
                  onPress={handleEmailAuth}
                  disabled={emailLoading || googleLoading}
                  activeOpacity={0.88}
                  style={styles.submitButtonWrapper}>
                  <LinearGradient
                    colors={[colors.primaryStart, colors.primaryEnd]}
                    style={styles.submitGradientButton}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}>
                    {emailLoading ? (
                      <View style={styles.loadingRow}>
                        <ActivityIndicator size="small" color="#FFFFFF" />
                        <Text style={styles.loadingTextWhite}>
                          {authMode === 'signin'
                            ? t('auth.signingIn')
                            : t('auth.creatingAccount')}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.submitButtonText}>
                        {authMode === 'signin'
                          ? t('auth.tabSignIn')
                          : t('auth.tabCreate')}
                      </Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              {/* Divider */}
              <View style={styles.dividerRow}>
                <View
                  style={[styles.dividerLine, { backgroundColor: colors.border }]}
                />
                <Text style={[styles.dividerText, { color: colors.textMuted }]}>
                  {t('auth.orContinue')}
                </Text>
                <View
                  style={[styles.dividerLine, { backgroundColor: colors.border }]}
                />
              </View>

              {/* Google Sign-In Button */}
              <TouchableOpacity
                style={[styles.googleButton, { borderColor: colors.border }]}
                onPress={handleGoogleSignIn}
                disabled={googleLoading || emailLoading}
                activeOpacity={0.88}>
                {googleLoading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color="#1F1F1F" />
                    <Text style={styles.loadingTextDark}>
                      {t('auth.connecting')}
                    </Text>
                  </View>
                ) : (
                  <>
                    <Image
                      source={require('../assets/google_logo.png')}
                      style={styles.googleLogo}
                      resizeMode="contain"
                    />
                    <Text style={styles.googleButtonText}>
                      {t('auth.continueGoogle')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Legal Footer */}
              <Text style={[styles.termsText, { color: colors.textMuted }]}>
                {t('auth.agreePrefix')}
                <Text
                  style={[styles.termsLink, { color: colors.primaryStart }]}
                  onPress={() => setLegalModalType('terms')}>
                  {t('auth.termsOfService')}
                </Text>
                {t('auth.andFullWord')}
                <Text
                  style={[styles.termsLink, { color: colors.primaryStart }]}
                  onPress={() => setLegalModalType('privacy')}>
                  {t('auth.privacyPolicy')}
                </Text>
                .
              </Text>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>

      <ForgotPasswordModal
        visible={showForgotModal}
        initialEmail={email}
        onClose={() => setShowForgotModal(false)}
        onSuccess={() => {
          setShowForgotModal(false);
          handleSwitchMode('signin');
        }}
      />

      <EmailVerificationModal
        visible={showVerificationModal}
        email={unconfirmedEmail}
        onClose={() => setShowVerificationModal(false)}
        onContinueToSignIn={() => {
          setShowVerificationModal(false);
          handleSwitchMode('signin');
        }}
      />

      {legalModalType && (
        <LegalDocumentModal
          visible={Boolean(legalModalType)}
          type={legalModalType}
          onClose={() => setLegalModalType(null)}
        />
      )}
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
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
  },
  contentWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  logoBadgeFrame: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadgeImage: {
    width: 30,
    height: 30,
  },
  brandTextCol: {
    marginLeft: SPACING.sm + 4,
  },
  logoTitle: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    letterSpacing: -0.2,
    lineHeight: 25,
  },
  logoTagline: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 1.4,
    marginTop: 1,
  },
  headerTextBlock: {
    marginBottom: SPACING.md + 4,
  },
  heroTitle: {
    fontFamily: FONTS.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    marginBottom: 6,
  },
  heroSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  tabContainer: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 13.5,
    letterSpacing: 0.1,
  },
  formCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg - 2,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: SPACING.md + 2,
  },
  inputGroup: {
    marginBottom: SPACING.sm + 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  fieldLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    marginBottom: 6,
    letterSpacing: 0.1,
  },
  fieldLabelInline: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    letterSpacing: 0.1,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  fieldIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontFamily: FONTS.regular,
    fontSize: 14,
    paddingVertical: 0,
  },
  forgotPasswordText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  submitButtonWrapper: {
    marginTop: SPACING.xs,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  submitGradientButton: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
  },
  submitButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingTextWhite: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#FFFFFF',
    marginLeft: 8,
  },
  loadingTextDark: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#1F1F1F',
    marginLeft: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginHorizontal: SPACING.sm + 2,
  },
  googleButton: {
    backgroundColor: '#FFFFFF',
    height: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: SPACING.md + 2,
  },
  googleLogo: {
    width: 20,
    height: 20,
    marginRight: 10,
  },
  googleButtonText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: '#1F1F1F',
    letterSpacing: 0.1,
  },
  termsText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: SPACING.sm,
  },
  termsLink: {
    fontFamily: FONTS.semiBold,
  },
});

export default AuthScreen;
