import React, {useState, useEffect, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StatusBar,
  Animated,
  ActivityIndicator,
  Alert,
  Platform,
  TurboModuleRegistry,
  NativeModules,
  KeyboardAvoidingView,
} from 'react-native';
import WadhwaniBackdrop, {
  getWadhwaniSurface,
} from '../components/WadhwaniBackdrop';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../context/ThemeContext';
import {RADIUS, SPACING, ICON_SIZES, FONTS} from '../lib/theme';
import {analyzeCVWithAI} from '../services/aiService';
import {saveAnalysis, uploadResumeFile} from '../services/resumeService';
import {getPdfBase64} from '../services/pdfService';
import Icon from '../components/Icon';
import ScreenHeader from '../components/ScreenHeader';
import StepProgressBar from '../components/StepProgressBar';
import PdfPreviewModal from '../components/PdfPreviewModal';
import PaywallModal from '../components/PaywallModal';
import {useQuota} from '../context/QuotaContext';
import type {Session} from '@supabase/supabase-js';

interface CVUploadScreenProps {
  session: Session;
  navigation: any;
}

const POPULAR_ROLES = [
  'Full Stack Developer',
  'React Native Engineer',
  'Frontend Engineer',
  'Backend Developer',
  'DevOps Engineer',
  'Data Scientist',
  'Product Manager',
];

const LOADING_STEPS = [
  'Reading resume structure & content...',
  'Benchmarking qualifications against target role...',
  'Evaluating quantifiable metrics & impact...',
  'Checking ATS readability & keyword density...',
  'Crafting personalized improvement recommendations...',
];

export const CVUploadScreen: React.FC<CVUploadScreenProps> = ({
  session,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();
  const {
    isPro,
    creditsRemaining,
    refreshQuota,
    showPaywall,
    paywallReason,
    openPaywall,
    closePaywall,
  } = useQuota();

  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [showJDInput, setShowJDInput] = useState(false);
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  const [focusedField, setFocusedField] = useState<'role' | 'jd' | 'cv' | null>(
    null,
  );
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    uri: string;
    size?: number;
    type?: string;
  } | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    refreshQuota();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 380,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim, refreshQuota]);

  useEffect(() => {
    let interval: any;
    let loop: Animated.CompositeAnimation | undefined;
    if (loading) {
      interval = setInterval(() => {
        setLoadingStep(prev => (prev + 1) % LOADING_STEPS.length);
      }, 2000);

      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    }
    return () => {
      clearInterval(interval);
      loop?.stop();
    };
  }, [loading, pulseAnim]);

  const handlePickDocument = async () => {
    try {
      const isAvailable =
        !!TurboModuleRegistry?.get?.('RNDocumentPicker') ||
        !!NativeModules?.RNDocumentPicker;

      if (!isAvailable) {
        Alert.alert(
          'Document Picker Unavailable',
          'Document picking is not available. Please switch to the "Paste Text" tab to paste your resume content directly.',
          [
            {
              text: 'Switch to Paste Text',
              onPress: () => setActiveTab('paste'),
            },
            {text: 'Cancel', style: 'cancel'},
          ],
        );
        return;
      }

      const {pick: pickDoc, types: docTypes} = require('@react-native-documents/picker');
      const [res] = await pickDoc({
        type: [docTypes.pdf, docTypes.docx, docTypes.plainText],
        mode: 'open',
      });

      if (res) {
        setSelectedFile({
          name: res.name || 'Resume Document',
          uri: res.uri,
          size: res.size || undefined,
          type: res.type || undefined,
        });
      }
    } catch (err: any) {
      if (err?.code !== 'DOCUMENT_PICKER_CANCELED') {
        console.error('File pick error:', err);
        Alert.alert(
          'File Picker Notice',
          'Could not pick file. Please switch to the "Paste Text" tab to paste your resume text.',
        );
      }
    }
  };

  const resetForm = () => {
    setTargetRole('');
    setJobDescription('');
    setShowJDInput(false);
    setSelectedFile(null);
    setPastedText('');
    setActiveTab('upload');
    setShowPdfPreview(false);
  };

  const handleAnalyze = async () => {
    if (!isPro && creditsRemaining <= 0) {
      Alert.alert(
        'No Scans Remaining',
        'You have used all your free resume scans. Upgrade to PrepRole Pro to get unlimited scans, role-tailored ATS feedback, and interview drills.',
        [
          {text: 'Upgrade to Pro', onPress: () => openPaywall('out_of_credits')},
          {text: 'Cancel', style: 'cancel'},
        ],
      );
      return;
    }

    if (!targetRole.trim()) {
      Alert.alert(
        'Target Role Required',
        'Please enter the job title you want to benchmark your resume against.',
      );
      return;
    }

    const trimmedPaste = pastedText.trim();
    const hasPastedText = trimmedPaste.length >= 50;
    const hasFile = selectedFile !== null;

    if (trimmedPaste.length > 0 && trimmedPaste.length < 50) {
      Alert.alert(
        'Resume Text Too Short',
        'Please provide at least 50 characters of resume text to receive an accurate evaluation.',
      );
      return;
    }

    if (!hasPastedText && !hasFile) {
      Alert.alert(
        'Resume Required',
        'Please upload a resume file (PDF, DOCX) or paste your resume text to continue.',
      );
      return;
    }

    setLoading(true);
    setLoadingStep(0);

    try {
      const cvContent = hasPastedText ? trimmedPaste : undefined;
      let pdfBase64: string | undefined;

      if (hasFile && selectedFile?.uri) {
        try {
          pdfBase64 = await getPdfBase64(selectedFile.uri);
        } catch (readErr: any) {
          console.error('Failed to read PDF as base64:', readErr);
        }
      }

      if (!cvContent && !pdfBase64) {
        setLoading(false);
        Alert.alert(
          'Resume Unreadable',
          'Unable to extract text from the selected file. Please make sure it is a valid PDF document or switch to the "Paste Text" tab.',
        );
        return;
      }

      const result = await analyzeCVWithAI({
        cvText: cvContent,
        pdfBase64,
        targetRole: targetRole.trim(),
        jobDescription: jobDescription.trim() || undefined,
      });

      await refreshQuota();

      let uploadedFilePath: string | undefined;
      if (selectedFile) {
        const uploadRes = await uploadResumeFile(
          session.user.id,
          selectedFile.uri,
          selectedFile.name,
          selectedFile.type,
        );
        if (uploadRes?.path) {
          uploadedFilePath = uploadRes.path;
        }
      }

      const savedRecord = await saveAnalysis(
        session.user.id,
        result,
        selectedFile?.name || 'Pasted Resume',
        uploadedFilePath,
      );

      setLoading(false);
      resetForm();
      navigation.navigate('CVScoreResult', {analysis: savedRecord});
    } catch (error: any) {
      setLoading(false);
      if (
        error?.code === 'QUOTA_EXCEEDED' ||
        error?.message?.includes('free CV scans') ||
        error?.message?.includes('QUOTA_EXCEEDED')
      ) {
        openPaywall('out_of_credits');
        return;
      }
      Alert.alert(
        'Analysis Incomplete',
        error?.message ||
          'Could not complete resume analysis. Please verify your connection and try again.',
      );
    }
  };

  const hasRole = targetRole.trim().length > 0;
  const hasResumeContent =
    (activeTab === 'upload' && Boolean(selectedFile)) ||
    (activeTab === 'paste' && pastedText.trim().length >= 50);

  const quotaPill = (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        if (isPro) {
          Alert.alert(
            'PrepRole Pro Active',
            'Your account has unlimited AI resume scans. You can analyze as many resume versions as you need.',
            [
              {
                text: 'Subscription Details',
                onPress: () => openPaywall('pro_info'),
              },
              {text: 'Got It', style: 'default'},
            ],
          );
        } else {
          openPaywall(creditsRemaining === 0 ? 'out_of_credits' : 'upgrade');
        }
      }}
      style={[
        styles.quotaPill,
        {
          backgroundColor:
            !isPro && creditsRemaining === 0
              ? colors.errorSoft
              : colors.accentTint,
          borderColor:
            !isPro && creditsRemaining === 0
              ? colors.errorBorder
              : colors.accentBorder,
        },
      ]}>
      <Icon
        name={isPro ? 'diamond' : 'flash'}
        size={12}
        color={
          !isPro && creditsRemaining === 0 ? colors.error : colors.primaryStart
        }
      />
      <Text
        style={[
          styles.quotaPillText,
          {
            color:
              !isPro && creditsRemaining === 0
                ? colors.error
                : colors.primaryStart,
          },
        ]}
        numberOfLines={1}>
        {isPro ? 'PRO' : `${creditsRemaining} LEFT`}
      </Text>
    </TouchableOpacity>
  );

  const stepperSlot = (
    <StepProgressBar
      steps={[
        {
          label: 'Target Role',
          status: hasRole ? 'done' : 'active',
        },
        {
          label: 'Resume & JD',
          status: hasResumeContent
            ? 'done'
            : hasRole
            ? 'active'
            : 'pending',
        },
      ]}
    />
  );

  const {cardSurface, cardBorder, cardShadowStyle} = getWadhwaniSurface(
    colors,
    isDark,
  );

  return (
    <View style={[styles.container, {backgroundColor: colors.bgDark}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <WadhwaniBackdrop>
        <ScreenHeader
          title="Resume Analyzer"
          subtitle="Instant ATS match & role diagnostics"
          rightSlot={quotaPill}
          bottomSlot={stepperSlot}
        />

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            contentContainerStyle={[
              styles.scrollContent,
              {paddingBottom: Math.max(insets.bottom, 24) + 32},
            ]}>
            <Animated.View style={{opacity: fadeAnim}}>
              {/* Step 1: Target Role */}
              <View
                style={[
                  styles.sectionCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.stepNumberPill,
                      {backgroundColor: colors.primaryStart},
                    ]}>
                    <Text style={styles.stepNumberText}>1</Text>
                  </View>
                  <Text
                    style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                    Target Job Role
                  </Text>
                  <Text style={[styles.requiredStar, {color: colors.error}]}>
                    *
                  </Text>
                </View>
                <Text
                  style={[
                    styles.sectionSubtitle,
                    {color: colors.textSecondary},
                  ]}>
                  Enter the role you are applying for so AI benchmarks keywords accurately.
                </Text>

                <View
                  style={[
                    styles.inputRow,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor:
                        focusedField === 'role'
                          ? colors.primaryStart
                          : colors.border,
                    },
                  ]}>
                  <Icon
                    name="briefcase-outline"
                    size={17}
                    color={
                      focusedField === 'role'
                        ? colors.primaryStart
                        : colors.textMuted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.textInputInner, {color: colors.textPrimary}]}
                    placeholder="e.g. Senior Full Stack Engineer"
                    placeholderTextColor={colors.textMuted}
                    value={targetRole}
                    onFocus={() => setFocusedField('role')}
                    onBlur={() => setFocusedField(null)}
                    onChangeText={setTargetRole}
                  />
                  {targetRole.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setTargetRole('')}
                      hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                      <Icon
                        name="close-circle"
                        size={18}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                <Text style={[styles.chipsLabel, {color: colors.textMuted}]}>
                  Quick Select
                </Text>
                <View style={styles.chipsContainer}>
                  {POPULAR_ROLES.map((role, idx) => {
                    const selected = targetRole === role;
                    return (
                      <TouchableOpacity
                        key={idx}
                        activeOpacity={0.75}
                        style={[
                          styles.roleChip,
                          {
                            backgroundColor: selected
                              ? colors.accentTint
                              : colors.bgInput,
                            borderColor: selected
                              ? colors.accent
                              : colors.border,
                          },
                        ]}
                        onPress={() => setTargetRole(role)}>
                        <Text
                          style={[
                            styles.roleChipText,
                            {
                              color: selected
                                ? colors.accent
                                : colors.textSecondary,
                              fontFamily: selected
                                ? FONTS.bold
                                : FONTS.medium,
                            },
                          ]}>
                          {role}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Step 2: Optional Job Description */}
              <View
                style={[
                  styles.sectionCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <TouchableOpacity
                  onPress={() => setShowJDInput(!showJDInput)}
                  style={styles.accordionHeader}
                  activeOpacity={0.75}>
                  <View style={styles.accordionLeft}>
                    <View
                      style={[
                        styles.stepBadgeOptional,
                        {
                          backgroundColor: colors.accentTint,
                          borderColor: colors.accentBorder,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.stepNumberOptionalText,
                          {color: colors.primaryStart},
                        ]}>
                        2
                      </Text>
                    </View>
                    <View style={styles.accordionTitleCol}>
                      <View style={styles.accordionTitleRow}>
                        <Text
                          style={[
                            styles.sectionTitle,
                            {color: colors.textPrimary},
                          ]}>
                          Job Description
                        </Text>
                        <View
                          style={[
                            styles.optionalPill,
                            {backgroundColor: colors.accentTint},
                          ]}>
                          <Text
                            style={[
                              styles.optionalPillText,
                              {color: colors.accent},
                            ]}>
                            OPTIONAL
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.optionalTag,
                          {color: colors.textSecondary},
                        ]}>
                        Paste JD for laser-focused keyword matching
                      </Text>
                    </View>
                  </View>
                  <Icon
                    name={showJDInput ? 'chevron-up' : 'chevron-down'}
                    size={ICON_SIZES.md}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>

                {showJDInput && (
                  <View style={styles.accordionContent}>
                    <TextInput
                      style={[
                        styles.textAreaInput,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor:
                            focusedField === 'jd'
                              ? colors.primaryStart
                              : colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                      placeholder="Paste requirements, responsibilities, or tech stack from the job post..."
                      placeholderTextColor={colors.textMuted}
                      value={jobDescription}
                      onFocus={() => setFocusedField('jd')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setJobDescription}
                      multiline
                      numberOfLines={4}
                      textAlignVertical="top"
                    />
                  </View>
                )}
              </View>

              {/* Step 3: Resume Source */}
              <View
                style={[
                  styles.sectionCard,
                  cardShadowStyle,
                  {
                    backgroundColor: cardSurface,
                    borderColor: cardBorder,
                  },
                ]}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.stepNumberPill,
                      {backgroundColor: colors.primaryStart},
                    ]}>
                    <Text style={styles.stepNumberText}>3</Text>
                  </View>
                  <Text
                    style={[styles.sectionTitle, {color: colors.textPrimary}]}>
                    Your Resume / CV
                  </Text>
                  <Text style={[styles.requiredStar, {color: colors.error}]}>
                    *
                  </Text>
                </View>
                <Text
                  style={[
                    styles.sectionSubtitle,
                    {color: colors.textSecondary},
                  ]}>
                  Upload a PDF, DOCX, or TXT file, or paste your CV text directly.
                </Text>

                {/* Minimalist Underlined Tab Selector */}
                <View
                  style={[
                    styles.tabsContainer,
                    {borderBottomColor: colors.border},
                  ]}>
                  <TouchableOpacity
                    style={[
                      styles.tabButton,
                      activeTab === 'upload' && {
                        borderBottomColor: colors.primaryStart,
                      },
                    ]}
                    onPress={() => setActiveTab('upload')}>
                    <Icon
                      name="cloud-upload-outline"
                      size={16}
                      color={
                        activeTab === 'upload'
                          ? colors.primaryStart
                          : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.tabText,
                        {
                          color:
                            activeTab === 'upload'
                              ? colors.textPrimary
                              : colors.textSecondary,
                          fontFamily:
                            activeTab === 'upload'
                              ? FONTS.bold
                              : FONTS.medium,
                        },
                      ]}>
                      Upload File
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.tabButton,
                      activeTab === 'paste' && {
                        borderBottomColor: colors.primaryStart,
                      },
                    ]}
                    onPress={() => setActiveTab('paste')}>
                    <Icon
                      name="clipboard-outline"
                      size={16}
                      color={
                        activeTab === 'paste'
                          ? colors.primaryStart
                          : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.tabText,
                        {
                          color:
                            activeTab === 'paste'
                              ? colors.textPrimary
                              : colors.textSecondary,
                          fontFamily:
                            activeTab === 'paste' ? FONTS.bold : FONTS.medium,
                        },
                      ]}>
                      Paste Text
                    </Text>
                  </TouchableOpacity>
                </View>

                {activeTab === 'upload' ? (
                  selectedFile ? (
                    <View
                      style={[
                        styles.fileCard,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor: colors.accentBorder,
                        },
                      ]}>
                      <View
                        style={[
                          styles.fileIconBox,
                          {backgroundColor: colors.accentTint},
                        ]}>
                        <Icon
                          name="document-text"
                          size={22}
                          color={colors.primaryStart}
                        />
                      </View>
                      <View style={styles.fileDetails}>
                        <Text
                          style={[
                            styles.fileName,
                            {color: colors.textPrimary},
                          ]}
                          numberOfLines={1}>
                          {selectedFile.name}
                        </Text>
                        <Text
                          style={[
                            styles.fileSize,
                            {color: colors.textSecondary},
                          ]}>
                          {selectedFile.size
                            ? `${(selectedFile.size / 1024).toFixed(1)} KB • Ready`
                            : 'Ready to analyze'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setShowPdfPreview(true)}
                        style={[
                          styles.fileActionBtn,
                          {
                            backgroundColor: colors.accentTint,
                            borderColor: colors.accentBorder,
                          },
                        ]}
                        activeOpacity={0.7}>
                        <Icon
                          name="eye-outline"
                          size={18}
                          color={colors.accent}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setSelectedFile(null)}
                        style={[
                          styles.fileActionBtn,
                          {
                            backgroundColor: colors.errorSoft,
                            borderColor: colors.errorBorder,
                          },
                        ]}
                        activeOpacity={0.7}>
                        <Icon
                          name="trash-outline"
                          size={17}
                          color={colors.error}
                        />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={handlePickDocument}
                      style={[
                        styles.uploadDottedBox,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor: colors.accentBorder,
                        },
                      ]}
                      activeOpacity={0.75}>
                      <View
                        style={[
                          styles.uploadIconCircle,
                          {backgroundColor: colors.accentTint},
                        ]}>
                        <Icon
                          name="cloud-upload-outline"
                          size={28}
                          color={colors.primaryStart}
                        />
                      </View>
                      <Text
                        style={[
                          styles.uploadTitle,
                          {color: colors.textPrimary},
                        ]}>
                        Select Resume File
                      </Text>
                      <Text
                        style={[
                          styles.uploadSubtitle,
                          {color: colors.textSecondary},
                        ]}>
                        PDF, DOCX, or TXT supported
                      </Text>
                      <View
                        style={[
                          styles.browseButton,
                          {backgroundColor: colors.primaryStart},
                        ]}>
                        <Text style={styles.browseButtonText}>Browse Files</Text>
                      </View>
                    </TouchableOpacity>
                  )
                ) : (
                  <View>
                    <TextInput
                      style={[
                        styles.cvTextArea,
                        {
                          backgroundColor: colors.bgInput,
                          borderColor:
                            focusedField === 'cv'
                              ? colors.primaryStart
                              : colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                      placeholder="Paste your CV text here (Summary, Skills, Work Experience, Education)..."
                      placeholderTextColor={colors.textMuted}
                      value={pastedText}
                      onFocus={() => setFocusedField('cv')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setPastedText}
                      multiline
                      numberOfLines={8}
                      textAlignVertical="top"
                    />
                    <View style={styles.pasteFooter}>
                      <Text
                        style={[
                          styles.charCount,
                          {
                            color:
                              pastedText.trim().length >= 50
                                ? colors.success
                                : colors.textMuted,
                          },
                        ]}>
                        {pastedText.length} characters{' '}
                        {pastedText.trim().length < 50 ? '(min 50)' : '✓'}
                      </Text>
                      {pastedText.length > 0 && (
                        <TouchableOpacity onPress={() => setPastedText('')}>
                          <Text
                            style={[
                              styles.clearTextLink,
                              {color: colors.accent},
                            ]}>
                            Clear
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}
              </View>

              {/* Primary CTA */}
              <TouchableOpacity
                onPress={handleAnalyze}
                disabled={loading}
                activeOpacity={0.88}
                style={[
                  styles.analyzeButton,
                  {backgroundColor: colors.primaryStart},
                ]}>
                <Icon
                  name={!isPro && creditsRemaining <= 0 ? 'diamond' : 'sparkles'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.analyzeButtonText}>
                  {!isPro && creditsRemaining <= 0
                    ? 'Upgrade to Pro to Analyze'
                    : 'Analyze & Score Resume'}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Loading Overlay */}
        {loading && (
          <View style={[styles.loadingOverlay, {backgroundColor: colors.overlay}]}>
            <Animated.View
              style={[
                styles.loadingCard,
                cardShadowStyle,
                {
                  backgroundColor: cardSurface,
                  borderColor: cardBorder,
                  transform: [{scale: pulseAnim}],
                },
              ]}>
              <View
                style={[
                  styles.loadingCircle,
                  {
                    backgroundColor: colors.accentTint,
                    borderColor: colors.accentBorder,
                  },
                ]}>
                <Icon name="sparkles" size={28} color={colors.primaryStart} />
              </View>
              <ActivityIndicator
                size="small"
                color={colors.accent}
                style={styles.loadingSpinner}
              />
              <Text style={[styles.loadingTitle, {color: colors.textPrimary}]}>
                Analyzing Your Resume
              </Text>
              <Text style={[styles.loadingStepText, {color: colors.accent}]}>
                {LOADING_STEPS[loadingStep]}
              </Text>
            </Animated.View>
          </View>
        )}
      </WadhwaniBackdrop>

      <PdfPreviewModal
        visible={showPdfPreview}
        fileUri={selectedFile?.uri || null}
        fileName={selectedFile?.name}
        fileSize={selectedFile?.size}
        onClose={() => setShowPdfPreview(false)}
        onReplaceFile={handlePickDocument}
      />

      <PaywallModal
        visible={showPaywall}
        currentCredits={creditsRemaining}
        isPro={isPro}
        reason={paywallReason}
        onClose={closePaywall}
        onSuccess={refreshQuota}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  quotaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  quotaPillText: {
    fontFamily: FONTS.extraBold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.md + 4,
  },
  sectionCard: {
    borderRadius: RADIUS.lg + 2,
    padding: SPACING.md + 2,
    marginBottom: SPACING.md,
    borderWidth: 1.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  stepNumberPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  stepNumberOptionalText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  stepBadgeOptional: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
  },
  requiredStar: {
    fontSize: 15,
    marginLeft: 4,
    fontFamily: FONTS.bold,
  },
  sectionSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginBottom: SPACING.md - 2,
    lineHeight: 17,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 4,
    height: 48,
  },
  inputIcon: {
    marginRight: 9,
  },
  textInputInner: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 14,
    height: '100%',
    paddingVertical: 0,
  },
  chipsLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs + 2,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  roleChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  roleChipText: {
    fontSize: 12,
  },
  accordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  accordionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: SPACING.sm,
  },
  accordionTitleCol: {
    flex: 1,
  },
  accordionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionalPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  optionalPillText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    letterSpacing: 0.6,
  },
  optionalTag: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 2,
  },
  accordionContent: {
    marginTop: SPACING.md,
  },
  textAreaInput: {
    height: 104,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 12,
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: SPACING.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 12.5,
  },
  uploadDottedBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
  },
  uploadIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm + 2,
  },
  uploadTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    marginBottom: 3,
  },
  uploadSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginBottom: SPACING.md,
  },
  browseButton: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  browseButtonText: {
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
    fontSize: 12.5,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    padding: SPACING.md - 2,
    borderWidth: 1,
    gap: 10,
  },
  fileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileDetails: {
    flex: 1,
  },
  fileName: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  fileSize: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  fileActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cvTextArea: {
    height: 170,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  pasteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  charCount: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  clearTextLink: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  analyzeButton: {
    marginTop: SPACING.xs,
    height: 52,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  analyzeButtonText: {
    fontFamily: FONTS.bold,
    color: '#FFFFFF',
    fontSize: 15,
    letterSpacing: 0.2,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
    zIndex: 999,
  },
  loadingCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  loadingCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingSpinner: {
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  loadingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    marginBottom: 6,
    textAlign: 'center',
  },
  loadingStepText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});

export default CVUploadScreen;
