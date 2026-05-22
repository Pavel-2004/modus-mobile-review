import { personalityProfileApi } from '@/api/personalityApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

interface ProfileSummaryModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ProfileSummaryModal({ visible, onClose }: ProfileSummaryModalProps) {
  const { t } = useTranslation();
  const router = useRouter();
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

    const handleTakePersonalityTest = async () => {
        if (!hasProfile && !profile) {
          onClose();
          router.push('/settings/personality-assessment');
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
                try {
                  await personalityProfileApi.deleteProfile();
                  clearTipiDraft();
                  clearSSVSDraft();
                  clearBRSDraft();
                  clearProfile();
                  
                  console.log(' Profile deleted successfully');
                  
                  onClose();
                  
                  await loadProfile();
                  await checkTestCompletion();
                  
                  router.push('/settings/personality-assessment');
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
      };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity 
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="sparkles" size={24} color="#0D9488" />
              <AppText style={styles.title}>{t('personality.yourPersonalityProfileTitle')}</AppText>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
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
                      {tipiResult.data.tipiScore.extraversion.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.traitAgreeableness')}</AppText>
                    <AppText style={styles.traitValue}>
                      {tipiResult.data.tipiScore.agreeableness.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.traitConscientiousness')}</AppText>
                    <AppText style={styles.traitValue}>
                      {tipiResult.data.tipiScore.conscientiousness.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.traitEmotionalStability')}</AppText>
                    <AppText style={styles.traitValue}>
                      {tipiResult.data.tipiScore.emotionalStability.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.traitOpenness')}</AppText>
                    <AppText style={styles.traitValue}>
                      {tipiResult.data.tipiScore.opennessToExperience.label}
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
                      {ssvsResult.data.valueScore.selfEnhancement.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.valueSelfTranscendence')}</AppText>
                    <AppText style={styles.traitValue}>
                      {ssvsResult.data.valueScore.selfTranscendence.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.valueOpennessToChange')}</AppText>
                    <AppText style={styles.traitValue}>
                      {ssvsResult.data.valueScore.opennessToChange.label}
                    </AppText>
                  </View>
                  <View style={styles.traitRow}>
                    <AppText style={styles.traitLabel}>{t('personality.valueConservation')}</AppText>
                    <AppText style={styles.traitValue}>
                      {ssvsResult.data.valueScore.conservation.label}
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
                    {brsResult.data.resilienceScore.resilience.label}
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
                <Ionicons name="refresh" size={20} color="#000000" />
                <AppText style={styles.secondaryButtonText}>{t('personality.retakeTests')}</AppText>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  container: {
    backgroundColor: '#1A1B1D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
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
    backgroundColor: 'rgba(63, 63, 63, 0.1)',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  cardHeader: { 
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  cardTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  description: {
    color: 'rgba(255, 255, 255, 0.8)',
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
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
  },
  traitValue: {
    color: '#57D6D2',
    fontSize: 13,
    fontWeight: '600',
  },
  resilienceValue: {
    color: '#57D6D2',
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
    backgroundColor: '#57D6D2',
    marginBottom: 20,
    boxShadow: '4px 4px 8px rgba(0, 0, 0, 0.8), inset -4px -4px 8px rgba(255, 255, 255, 0.11)',
  },
  
  secondaryButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '600',
  },
});