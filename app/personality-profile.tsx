import { personalityProfileApi } from '@/api/personalityApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useTranslation } from '@/hooks/useTranslation';
import { translatePersonalityScoreLabel } from '@/utils/personalityScoreLabel';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PersonalityProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { 
    profile, 
    tipiResult, 
    ssvsResult, 
    brsResult, 
    hasProfile, 
    clearTipiDraft, 
    clearSSVSDraft, 
    clearBRSDraft, 
    clearProfile, 
    loadProfile, 
    checkTestCompletion 
  } = usePersonalityContext();
  const [isLoading, setIsLoading] = useState(false);

  const handleTakePersonalityTest = async () => {
    if (!hasProfile && !profile) {
      router.replace('/settings/personality-assessment');
      return;
    }

    showAppAlert(
      t('personality.retakeWarning'),
      t('personality.retakeWarningBody'),
      [
        {
          text: t('common.continue'),
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await personalityProfileApi.deleteProfile();
              clearTipiDraft();
              clearSSVSDraft();
              clearBRSDraft();
              clearProfile();
              await loadProfile();
              await checkTestCompletion();
              router.replace('/settings/personality-assessment');
            } catch (error) {
              console.error('❌ Error deleting profile:', error);
              showAppAlert(
                t('common.error'),
                t('personality.failedToDeleteProfileShort')
              );
            } finally {
              setIsLoading(false);
            }
          },
        },
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
      ],
      { cancelable: true, icon: <Ionicons name="warning-outline" size={44} color="#FFFFFF" /> }
    );
  };
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0D9488" />
        <AppText style={styles.loadingText}>{t('personality.preparingTest')}</AppText>
      </View>
    );
  }
  return (
    <View
      style={styles.container}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
        <View style={styles.headerContent}>
          <View style={styles.headerLeft}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
            </TouchableOpacity>
            <View style={styles.titleRow}>
              <Ionicons name="sparkles" size={24} color="#0D9488" />
              <AppText style={styles.headerTitle}>{t('personality.personalityProfile')}</AppText>
            </View>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Description */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="person-circle-outline" size={20} color="#0D9488" />
            <AppText style={styles.cardTitle}>{t('personality.profileSummary')}</AppText>
          </View>
          <AppText style={styles.description}>
            {profile?.description || t('personality.profileDescriptionPlaceholder')}
          </AppText>
        </View>

        {/* TIPI Results */}
        {tipiResult && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="people-outline" size={20} color="#0D9488" />
              <AppText style={styles.cardTitle}>{t('personality.test1')}</AppText>
            </View>
            <View style={styles.traits}>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.traitExtraversion')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult.data.tipiScore.extraversion.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.traitAgreeableness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult.data.tipiScore.agreeableness.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.traitConscientiousness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult.data.tipiScore.conscientiousness.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.traitEmotionalStability')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult.data.tipiScore.emotionalStability.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.traitOpenness')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(tipiResult.data.tipiScore.opennessToExperience.label)}
                </AppText>
              </View>
            </View>
          </View>
        )}

        {/* SSVS Results */}
        {ssvsResult && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="heart-outline" size={20} color="#0D9488" />
              <AppText style={styles.cardTitle}>{t('personality.test2')}</AppText>
            </View>
            <View style={styles.traits}>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.valueSelfEnhancement')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(ssvsResult.data.valueScore.selfEnhancement.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.valueSelfTranscendence')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(ssvsResult.data.valueScore.selfTranscendence.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.valueOpennessToChange')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(ssvsResult.data.valueScore.opennessToChange.label)}
                </AppText>
              </View>
              <View style={styles.traitRow}>
                <AppText style={styles.traitLabel}>{t('personality.valueConservation')}</AppText>
                <AppText style={styles.traitValue}>
                  {translatePersonalityScoreLabel(ssvsResult.data.valueScore.conservation.label)}
                </AppText>
              </View>
            </View>
          </View>
        )}

        {/* BRS Results */}
        {brsResult && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#0D9488" />
              <AppText style={styles.cardTitle}>{t('personality.test3')}</AppText>
            </View>
            <View style={{ gap: 8 }}>
              <AppText style={styles.resilienceValue}>
                {translatePersonalityScoreLabel(brsResult.data.resilienceScore.resilience.label)}
              </AppText>
              <AppText style={styles.traitLabel}>
                {t('personality.resilienceScoreLine', { score: brsResult.data.resilienceScore.resilience.score.toFixed(2) })}
              </AppText>
            </View>
          </View>
        )}
        
        <TouchableOpacity 
          style={styles.secondaryButton}
          onPress={handleTakePersonalityTest}
        >
          <Ionicons name="refresh" size={20} color="#ffffff" />
          <AppText style={styles.secondaryButtonText}>{t('personality.retakeTests')}</AppText>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  backButton: {
    padding: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
  },
  body: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  cardHeader: { 
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
  },
  cardTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '600',
  },
  description: {
    color: '#D2D2D2',
    fontSize: 14,
    lineHeight: 20,
  },
  traits: {
    gap: 10,
  },
  traitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  traitLabel: {
    color: '#D2D2D2',
    fontSize: 13,
  },
  traitValue: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
  },
  resilienceValue: {
    color: '#0D9488',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    backgroundColor: '#0D9488',
    marginTop: 8,
    marginBottom: 20,
  },
  secondaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    backgroundColor: '#0A0A0A',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: 'Outfit-Regular',
  },
});

