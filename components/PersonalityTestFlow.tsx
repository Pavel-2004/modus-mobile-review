import { BRSQuestion, BRSSubmitRequest, personalityTestApi, SSVSQuestion, SSVSSubmitRequest, TIPIQuestion, TIPISubmitRequest } from '@/api';
import { personalityProfileApi } from '@/api/personalityApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/hooks/useTranslation';
import { translatePersonalityScoreLabel } from '@/utils/personalityScoreLabel';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRSTest } from './tests/BrsTest';
import { SSVSTest } from './tests/SsvsTest';
import { TIPITest } from './tests/TipiTest';

interface PersonalityTestFlowProps {
  onComplete: () => void;
  onSkip: () => void;
  isRetake?: boolean;
}

export function PersonalityTestFlow({ onComplete, onSkip, isRetake = false }: PersonalityTestFlowProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();
    const { 
        profile,
        tipiResult, 
        ssvsResult, 
        brsResult,
        hasProfile,
        isGeneratingProfile,
        startPersonalityProfileGeneration,
        setTipiResult,
        setSSVSResult,
        setBRSResult,
        setTipiDraft,
        setSSVSDraft,
        setBRSDraft,
        clearTipiDraft,
        clearSSVSDraft,
        clearBRSDraft,
        clearProfile,
        tipiDraft,
        ssvsDraft,
        brsDraft,
      } = usePersonalityContext();
    const { user } = useAuth();
    const [currentTest, setCurrentTest] = useState<'intro' | 'tipi' | 'ssvs' | 'brs' | 'complete' | 'generating'>('intro');
    const [isLoading, setIsLoading] = useState(false);
    const [tipiQuestions, setTipiQuestions] = useState<TIPIQuestion[]>([]);
    const [ssvsQuestions, setSSVSQuestions] = useState<SSVSQuestion[]>([]);
    const [brsQuestions, setBRSQuestions] = useState<BRSQuestion[]>([]);
    const [tipiAnswers, setTipiAnswers] = useState<TIPISubmitRequest | null>(null);
    const [ssvsAnswers, setSSVSAnswers] = useState<SSVSSubmitRequest | null>(null);
    const [brsAnswers, setBRSAnswers] = useState<BRSSubmitRequest | null>(null);
    const [currentTipIndex, setCurrentTipIndex] = useState(0);
    const rotateAnim = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(1)).current;

    const tips = useMemo(
      () => [
        t('personality.tip1'),
        t('personality.tip2'),
        t('personality.tip3'),
        t('personality.tip4'),
        t('personality.tip5'),
        t('personality.tip6'),
      ],
      [t]
    );

      // Creating profile animation
      useEffect(() => {
        if (currentTest === 'generating') {
          const rotationAnimation = Animated.loop(
            Animated.timing(rotateAnim, {
              toValue: 1,
              duration: 3000,
              easing: Easing.linear,
              useNativeDriver: true,
            })
          );
          rotationAnimation.start();
      
          // Change tip every 4 seconds
          const tipInterval = setInterval(() => {
            // Fade out
            Animated.timing(fadeAnim, {
              toValue: 0,
              duration: 300,
              useNativeDriver: true,
            }).start(() => {
              // Change tip
              setCurrentTipIndex((prev) => (prev + 1) % tips.length);
              // Fade in
              Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true,
              }).start();
            });
          }, 4000);
      
          return () => {
            rotationAnimation.stop();
            clearInterval(tipInterval);
          };
        } else {
          rotateAnim.setValue(0);
          fadeAnim.setValue(1);
        }
      }, [currentTest, tips.length]);

      // Resume generating UI if the user left and came back while the POST still runs (state lives in PersonalityProvider).
      useFocusEffect(
        useCallback(() => {
          if (isGeneratingProfile) {
            setCurrentTest('generating');
          }
        }, [isGeneratingProfile])
      );

      // When generation finishes while this screen shows the generating step, advance to results.
      useEffect(() => {
        if (currentTest !== 'generating') return;
        if (!isGeneratingProfile && profile) {
          setCurrentTest('complete');
        }
      }, [currentTest, isGeneratingProfile, profile]);

      const totalQuestionsAllTests = useMemo(
        () => tipiQuestions.length + ssvsQuestions.length + brsQuestions.length,
        [tipiQuestions.length, ssvsQuestions.length, brsQuestions.length]
      );
      
      const spin = rotateAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
      });
  
  // Sync user and load questions when starting
const handleStart = async () => {
    try {
      setIsLoading(true);   
      const existingToken = await AsyncStorage.getItem('motivaToken');
    
      if (!existingToken && user?.email) {
        try {
          console.log('🔄 No Motiva token found, syncing...');
          await personalityTestApi.auth.syncUser(user.email);
          console.log('✅ Motiva token synced');
        } catch (error) {
          console.error('❌ Failed to sync Motiva token:', error);
          showAppAlert(
            t('personality.connectionError'),
            t('personality.failedToConnectPersonalityService'),
            [
              { text: t('common.retry'), onPress: handleStart },
              { text: t('common.cancel'), onPress: onSkip, style: 'cancel' }
            ]
          );
          return;
        }
      } else if (existingToken) {
        console.log('Motiva token already exists, skipping sync');
      }

      // Load all questions in parallel
      console.log('📋 Loading questions...');
      const [tipi, ssvs, brs] = await Promise.all([
        personalityTestApi.tipi.getQuestions(),
        personalityTestApi.ssvs.getQuestions(),
        personalityTestApi.brs.getQuestions(),
      ]);
      console.log('✅ Questions loaded:', { 
        tipi: tipi.length, 
        ssvs: ssvs.length, 
        brs: brs.length 
      });
      console.log('tipi', tipi);
      console.log('ssvs', ssvs);
      console.log('brs', brs);
      setTipiQuestions(tipi);
      setSSVSQuestions(ssvs);
      setBRSQuestions(brs);
      
      console.log('✅ Questions loaded:', { 
        tipi: tipi.length, 
        ssvs: ssvs.length, 
        brs: brs.length 
      });
      
      // Start with TIPI test
      setCurrentTest('tipi');
      
    } catch (error) {
      console.error('❌ Error starting personality test:', error);
      showAppAlert(
        t('common.error'),
        t('personality.failedToLoadPersonalityTestsShort'),
        [
          { text: t('common.retry'), onPress: handleStart },
          { text: t('common.skip'), onPress: onSkip, style: 'cancel' }
        ]
      );
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle TIPI completion
  const handleTIPIComplete = async (answers: TIPISubmitRequest) => {
    console.log('✅ TIPI completed:', answers);
    setTipiAnswers(answers);
    const tipiResultData = await personalityTestApi.tipi.submitResponses(answers);
    console.log('✅ TIPI result:', tipiResultData);
    
    if (tipiResultData && !tipiResultData.error) {
      setTipiResult(tipiResultData);
      setCurrentTest('ssvs');
    } else {
      showAppAlert(
        t('common.error'),
        t('personality.submitTestFailed', { n: 1 }),
        [{ text: t('common.retry'), onPress: () => handleTIPIComplete(answers) }, { text: t('common.skip'), onPress: onSkip, style: 'cancel' }]
      );
    }
  }
  
  // Handle SSVS completion
  const handleSSVSComplete = async (answers: SSVSSubmitRequest) => {
    console.log('✅ SSVS completed:', answers);
    setSSVSAnswers(answers);
    const ssvsResultData = await personalityTestApi.ssvs.submitResponses(answers);
    console.log('✅ SSVS result:', ssvsResultData);
    
    if (ssvsResultData && !ssvsResultData.error) {
      setSSVSResult(ssvsResultData);
      setCurrentTest('brs');
    } else {
      showAppAlert(
        t('common.error'),
        t('personality.submitTestFailed', { n: 2 }),
        [{ text: t('common.retry'), onPress: () => handleSSVSComplete(answers) }, { text: t('common.skip'), onPress: onSkip, style: 'cancel' }]
      );
    }
  };
  
  // Handle BRS completion and submit all
  const handleBRSComplete = async (answers: BRSSubmitRequest) => {
    console.log('✅ BRS completed:', answers);
    setBRSAnswers(answers);
    const brsResultData = await personalityTestApi.brs.submitResponses(answers);
    console.log('✅ BRS result:', brsResultData);
    
    if (brsResultData && !brsResultData.error) {
      setBRSResult(brsResultData);
      setCurrentTest('generating');
      startPersonalityProfileGeneration({ onSkipAfterFailure: onSkip });
    } else {
      showAppAlert(
        t('common.error'),
        t('personality.submitTestFailed', { n: 3 }),
        [{ text: t('common.retry'), onPress: () => handleBRSComplete(answers) }, { text: t('common.skip'), onPress: onSkip, style: 'cancel' }]
      );
    }
  };
  
  const handleTakePersonalityTest = async () => {
    if (hasProfile || profile) {
      showAppAlert(
        t('personality.retakeWarning'),
        t('personality.retakeWarningBody'),
        [
          {
            text: t('common.continue'),
            style: 'destructive',
            onPress: async () => {
              try {
                await personalityProfileApi.deleteProfile();
                clearTipiDraft();
                clearSSVSDraft();
                clearBRSDraft();
                clearProfile();
                console.log('✅ Profile deleted successfully');
                setCurrentTest('intro');
              } catch (error) {
                console.error('❌ Error deleting profile:', error);
                showAppAlert(
                  t('common.error'),
                  t('personality.failedToDeleteProfileShort')
                );
              }
            },
          },
          {
            text: t('common.cancel'),
            style: 'cancel',
          },
        ],
        { cancelable: true, icon: <Ionicons name="warning" size={44} color="#FFFFFF" /> }
      );
      return; 
    }
    clearTipiDraft();
    clearSSVSDraft();
    clearBRSDraft();
    setCurrentTest('intro');
  };

  const handleBackToSettings = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      router.replace('/settings');
    }
  }, [navigation]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {currentTest === 'intro' && (
        <>
        <View style={styles.introSettingsHeader}>
          <View style={styles.introHeaderRow}>
            <TouchableOpacity
              onPress={handleBackToSettings}
              style={styles.introBackTouchable}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t('personality.backToSettingsA11y')}
            >
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.content, styles.introMainContent]}>
            <Ionicons style={styles.introSparklesIcon} name="sparkles" size={64} color="#0D9488" />
          <AppText style={styles.introPersonalityTitle}>{t('personality.personalityAssessment')}</AppText>
          <AppText style={styles.introBodyDescription}>
            {t('personality.introBody')}
          </AppText>
          
          <View style={styles.testsInfo}>
            <View style={styles.testItem}>
              <Ionicons name="checkmark-circle" size={24} color="#0D9488" />
              <AppText style={styles.testText}>{t('personality.test1')}</AppText>
            </View>
            <View style={styles.testItem}>
              <Ionicons name="checkmark-circle" size={24} color="#0D9488" />
              <AppText style={styles.testText}>{t('personality.test2')}</AppText>
            </View>
            <View style={styles.testItem}>
              <Ionicons name="checkmark-circle" size={24} color="#0D9488" />
              <AppText style={styles.testText}>{t('personality.test3')}</AppText>
            </View>
          </View>

          <TouchableOpacity 
            style={styles.primaryButton}
            onPress={() => handleStart()}
          >
            <AppText style={styles.primaryButtonText}>{t('personality.startAssessment')}</AppText>
          </TouchableOpacity>
          {!isRetake && (
            <TouchableOpacity 
              style={styles.skipButton}
              onPress={onSkip}
            >
              <AppText style={styles.skipButtonText}>{t('personality.skipForNow')}</AppText>
            </TouchableOpacity>
          )}
        </View>
        </>
      )}

      {/* Componentes de cada test */}
        {currentTest === 'tipi' && (
        <TIPITest
            questions={tipiQuestions}
            initialAnswers={tipiDraft}
            onSaveDraft={setTipiDraft}
            onComplete={handleTIPIComplete}
            onBack={() => setCurrentTest('intro')}
            totalQuestionsAllTests={totalQuestionsAllTests}
            priorAnsweredCount={0}
        />
        )}

        {currentTest === 'ssvs' && (
        <SSVSTest
            questions={ssvsQuestions}
            initialAnswers={ssvsDraft}
            onSaveDraft={setSSVSDraft}
            onComplete={handleSSVSComplete}
            onBack={() => setCurrentTest('tipi')}
            totalQuestionsAllTests={totalQuestionsAllTests}
            priorAnsweredCount={tipiQuestions.length}
        />
        )}

        {currentTest === 'brs' && (
        <BRSTest
            questions={brsQuestions}
            initialAnswers={brsDraft}
            onSaveDraft={setBRSDraft}
            onComplete={handleBRSComplete}
            onBack={() => setCurrentTest('ssvs')}
            totalQuestionsAllTests={totalQuestionsAllTests}
            priorAnsweredCount={tipiQuestions.length + ssvsQuestions.length}
        />
        )}

        {/* Generating Profile */}
        {currentTest === 'generating' && (
        <View style={styles.content}>
            <View style={styles.loadingContainer}>
            {/* Animated Sparkles */}
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <Ionicons name="sparkles" size={72} color="#0D9488" />
            </Animated.View>
            
            <AppText style={styles.loadingTitle}>{t('personality.analyzingResults')}</AppText>
            <AppText style={styles.loadingDescription}>
                {t('personality.generatingProfileDetail')}
            </AppText>

            <View style={styles.backgroundDisclaimerCard}>
              <View style={styles.backgroundDisclaimerIconWrap}>
                <Ionicons name="layers-outline" size={22} color="#0D9488" />
              </View>
              <AppText style={styles.backgroundDisclaimerText}>
                {t('personality.generatingProfileBackgroundDisclaimer')}
              </AppText>
            </View>
            
            {/* Progress indicator */}
            <View style={styles.progressDots}>
                {tips.map((_, index) => (
                <View
                    key={index}
                    style={[
                    styles.progressDot,
                    currentTipIndex === index && styles.progressDotActive
                    ]}
                />
                ))}
            </View>
            
            {/* Animated Tip */}
            <View style={styles.tipCard}>
                <Animated.View style={{ opacity: fadeAnim }}>
                <View style={styles.tipHeader}>
                    <Ionicons name="bulb-outline" size={24} color="#0D9488" /> 
                    <AppText style={styles.tipTitle}>{t('personality.didYouKnow')}</AppText>
                </View>
                <AppText style={styles.tipText}>{tips[currentTipIndex]}</AppText>
                </Animated.View>
            </View>
            
            {/* Subtle progress bar */}
            <View style={styles.subtleProgress}>
                <View style={styles.subtleProgressBar}>
                <Animated.View 
                    style={[
                    styles.subtleProgressFill,
                    { 
                        width: `${((currentTipIndex + 1) / tips.length) * 100}%` 
                    }
                    ]} 
                />
                </View>
                <AppText style={styles.subtleProgressText}>
                {t('personality.progressOf', { current: currentTipIndex + 1, total: tips.length })}
                </AppText>
            </View>
            </View>
        </View>
        )}
        
        {/* Complete - Results Screen */}
        {currentTest === 'complete' && (
        <ScrollView 
            style={styles.container}
            contentContainerStyle={styles.resultsContent}
            showsVerticalScrollIndicator={false}
        >
            <View style={styles.resultsHeader}>
            <Ionicons name="checkmark-circle-outline" size={64} color="#0D9488" />
            <AppText style={styles.title}>{t('personality.profileCreated')}</AppText>
            <AppText style={styles.description}>
                {t('personality.profileCreatedMessage')}
            </AppText>
            </View>

            {/* Profile Summary Card */}
            <View style={styles.resultCard}>
            <View style={styles.resultCardHeader}>
                <Ionicons name="person-circle-outline" size={24} color="#0D9488" />
                <AppText style={styles.resultCardTitle}>{t('personality.yourPersonalityType')}</AppText>
            </View>
            <AppText style={styles.profileDescription}>
                {profile?.description || t('personality.profileFallbackDescription')}
            </AppText>
            </View>

            {/* TIPI Results */}
            <View style={styles.resultCard}>
            <View style={styles.resultCardHeader}>
                <Ionicons name="people-outline" size={24} color="#0D9488" />
                <AppText style={styles.resultCardTitle}>{t('personality.test1')}</AppText>
            </View>
            <View style={styles.traitsGrid}>
                <View style={styles.traitItem}>
                <AppText style={styles.traitLabel}>{t('personality.traitExtraversion')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult?.data.tipiScore.extraversion.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.traitItem}>
                <AppText style={styles.traitLabel}>{t('personality.traitAgreeableness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult?.data.tipiScore.agreeableness.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.traitItem}>
                <AppText style={styles.traitLabel}>{t('personality.traitConscientiousness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult?.data.tipiScore.conscientiousness.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.traitItem}>
                <AppText style={styles.traitLabel}>{t('personality.traitEmotionalStability')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult?.data.tipiScore.emotionalStability.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.traitItem}>
                <AppText style={styles.traitLabel}>{t('personality.traitOpenness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult?.data.tipiScore.opennessToExperience.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
            </View>
            </View>

            {/* SSVS Results */}
            <View style={styles.resultCard}>
            <View style={styles.resultCardHeader}>
                <Ionicons name="heart-outline" size={24} color="#0D9488" />
                <AppText style={styles.resultCardTitle}>{t('personality.test2')}</AppText>
            </View>
            <View style={styles.valuesGrid}>
                <View style={styles.valueItem}>
                <AppText style={styles.valueLabel}>{t('personality.valueSelfEnhancement')}</AppText>
                <AppText style={styles.valueValue}>
                  {translatePersonalityScoreLabel(ssvsResult?.data.valueScore.selfEnhancement.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.valueItem}>
                <AppText style={styles.valueLabel}>{t('personality.valueSelfTranscendence')}</AppText>
                <AppText style={styles.valueValue}>
                  {translatePersonalityScoreLabel(ssvsResult?.data.valueScore.selfTranscendence.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.valueItem}>
                <AppText style={styles.valueLabel}>{t('personality.valueOpennessToChange')}</AppText>
                <AppText style={styles.valueValue}>
                  {translatePersonalityScoreLabel(ssvsResult?.data.valueScore.opennessToChange.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
                <View style={styles.valueItem}>
                <AppText style={styles.valueLabel}>{t('personality.valueConservation')}</AppText>
                <AppText style={styles.valueValue}>
                  {translatePersonalityScoreLabel(ssvsResult?.data.valueScore.conservation.label) ||
                    t('personality.notApplicable')}
                </AppText>
                </View>
            </View>
            </View>

            {/* BRS Results */}
            <View style={styles.resultCard}>
            <View style={styles.resultCardHeader}>
                <Ionicons name="shield-checkmark-outline" size={24} color="#0D9488" />
                <AppText style={styles.resultCardTitle}>{t('personality.test3')}</AppText>
            </View>
            <View style={styles.resilienceContainer}>
                <AppText style={styles.resilienceValue}>
                  {translatePersonalityScoreLabel(brsResult?.data.resilienceScore.resilience.label) ||
                    t('personality.notApplicable')}
                </AppText>
                <AppText style={styles.resilienceDescription}>
                {brsResult 
                    ? t('personality.resilienceScoreLine', { score: brsResult.data.resilienceScore.resilience.score.toFixed(2) })
                    : t('personality.noDataAvailable')}
                </AppText>
            </View>
            </View>

            {/* Actions */}
            <View style={styles.actionsContainer}>
            <TouchableOpacity 
                style={styles.primaryButton}
                onPress={onComplete}
            >
                <AppText style={styles.primaryButtonText}>
                  {t('personality.backToSettings')}
                </AppText>
            </TouchableOpacity>

            {!isRetake && (  
              <TouchableOpacity 
                style={styles.secondaryButton}
                onPress={handleTakePersonalityTest}
              >
                <Ionicons name="refresh" size={20} color="#ffffff" />
                <AppText style={styles.secondaryButtonText}>{t('personality.retakeTests')}</AppText>
              </TouchableOpacity>
            )}
            </View>
        </ScrollView>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  /** Intro start screen only — shifts main block up without affecting generating/results */
  introMainContent: {
    marginTop: -32,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
    lineHeight: 32,
    fontFamily: 'Outfit-SemiBold',
  },
  description: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 0,
  },
  /** Start Assessment intro only — mismo look que title/description, con offsets pedidos */
  introPersonalityTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 32,
    fontFamily: 'Outfit-SemiBold',
  },
  introBodyDescription: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: -8,
    marginBottom: 16,
  },
  introSparklesIcon: {
    marginBottom: 32,
  },
  /** Intro screen only — aligned with app/settings/general header pattern */
  introSettingsHeader: {
    width: '100%',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  introHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  introBackTouchable: {
    padding: 8,
  },
  introBackLabel: {
    fontSize: 24,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
  },
  testsInfo: {
    width: '100%',
    gap: 16,
    marginBottom: 48,
  },
  testItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  testText: {
    fontSize: 16,
    color: '#ffffff',
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: '#0D9488',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  skipButton: {
    paddingVertical: 12,
  },
  skipButtonText: {
    color: '#D2D2D2',
    fontSize: 14,
    fontWeight: '600',
  },loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
  },
  loadingTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 32,
    fontFamily: 'Outfit-SemiBold',
  },
  loadingDescription: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  backgroundDisclaimerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    width: '100%',
    maxWidth: 400,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.35)',
    backgroundColor: 'rgba(13, 148, 136, 0.08)',
  },
  backgroundDisclaimerIconWrap: {
    paddingTop: 2,
  },
  backgroundDisclaimerText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.78)',
    lineHeight: 20,
  },
  progressDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#114644',
  },
  progressDotActive: {
    backgroundColor: '#0D9488',
    width: 24,
  },
  tipCard: {
    width: '100%',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    padding: 24,
    minHeight: 140,
    justifyContent: 'center',
  },
  tipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  tipTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0D9488',
  },
  tipText: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.85)',
    lineHeight: 22,
  },
  subtleProgress: {
    width: '100%',
    gap: 8,
  },
  subtleProgressBar: {
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  subtleProgressFill: {
    height: '100%',
    backgroundColor: '#0D9488',
    borderRadius: 2,
  },
  subtleProgressText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
  },
  resultsContent: {
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 40,
    gap: 16,
  },
  resultsHeader: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  resultCard: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  resultCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  resultCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  profileDescription: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: 22,
  },
  traitsGrid: {
    gap: 12,
  },
  traitItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  traitLabel: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  traitValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D9488',
  },
  valuesGrid: {
    gap: 12,
  },
  valueItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  valueLabel: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  valueValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D9488',
  },
  resilienceContainer: {
    gap: 12,
  },
  resilienceValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D9488',
  },
  resilienceDescription: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 20,
  },
  actionsContainer: {
    gap: 12,
    marginTop: 8,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  secondaryButtonText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
});