import type { BillingState } from '@/api/subscriptionApi';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type WelcomePopupVariant = 'free_trial' | 'subscribe';

interface BillingStatusWelcomeModalProps {
  visible: boolean;
  variant: WelcomePopupVariant | null;
  billingState?: BillingState;
  trialEndsAt?: string | null;
  onClose: () => void;
}

const trialFeatureRows: Array<{ icon: keyof typeof Ionicons.glyphMap; title: string; subtitle: string }> = [
  { icon: 'eye-off-outline', title: 'Invisible in meetings', subtitle: 'Private layer, no bot participant.' },
  { icon: 'flash-outline', title: 'Real-time guidance', subtitle: 'Live support during the conversation.' },
  { icon: 'checkmark-done-outline', title: 'Instant suggestions', subtitle: 'Get actionable prompts on the spot.' },
  { icon: 'shield-checkmark-outline', title: 'One-tap fact check', subtitle: 'Verify claims with sources quickly.' },
  { icon: 'bulb-outline', title: 'Explain mode', subtitle: 'Break down complex terms instantly.' },
  { icon: 'sparkles-outline', title: 'Smart highlights', subtitle: 'Save what matters while you talk.' },
  { icon: 'documents-outline', title: 'Context support', subtitle: 'Upload files and add context.' },
  { icon: 'lock-closed-outline', title: 'Privacy-first', subtitle: 'No raw audio or video storage.' },
  { icon: 'share-social-outline', title: 'One-click sharing', subtitle: 'Share your summary in seconds.' },
];

function formatTrialEnd(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function BillingStatusWelcomeModal({
  visible,
  variant,
  billingState,
  trialEndsAt,
  onClose,
}: BillingStatusWelcomeModalProps) {
  const insets = useSafeAreaInsets();
  const trialEndLabel = formatTrialEnd(trialEndsAt);
  if (!visible || !variant) return null;

  const isTrial = variant === 'free_trial';

  return (
    <Modal visible={visible} transparent={false} animationType="fade" statusBarTranslucent>
      <LinearGradient colors={['#090909', '#0A0A0A', '#0A0A0A']} style={styles.screen}>
        <LinearGradient
          colors={['rgba(13, 148, 136, 0.22)', 'rgba(13, 148, 136, 0.06)', 'rgba(13, 148, 136, 0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.topGlow}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(13, 148, 136, 0.14)', 'rgba(13, 148, 136, 0.04)', 'rgba(13, 148, 136, 0)']}
          start={{ x: 0.5, y: 1 }}
          end={{ x: 0.5, y: 0 }}
          style={styles.bottomGlow}
          pointerEvents="none"
        />
        <View style={[styles.inner, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topRow}>
            <View style={styles.badge}>
              <Ionicons name={isTrial ? 'sparkles' : 'card-outline'} size={14} color="#0D9488" />
              <AppText style={styles.badgeText}>
                {isTrial
                  ? `TRIAL • 10 DAYS${trialEndLabel ? ` • ENDS ${trialEndLabel.toUpperCase()}` : ''}`
                  : 'PREMIUM'}
              </AppText>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <Ionicons name="close" size={20} color="#D2D2D2" />
            </TouchableOpacity>
          </View>

          <AppText style={styles.title}>{isTrial ? 'Modus is fully unlocked.' : 'Unlock premium access.'}</AppText>
          <AppText style={styles.subtitle}>
            {isTrial
              ? `Every premium capability is on for your trial${trialEndLabel ? ` through ${trialEndLabel}` : ''}.`
              : `This account is currently ${billingState === 'inactive' ? 'inactive' : 'without a subscription'}. Continue using Modus and upgrade anytime.`}
          </AppText>

          {isTrial ? (
            <ScrollView
              style={styles.featuresScroll}
              contentContainerStyle={[
                styles.featuresContent,
                { paddingBottom: Math.max(insets.bottom + 110, 140) },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {trialFeatureRows.map((feature) => (
                  <View key={feature.title} style={styles.featureRow}>
                    <View style={styles.featureIconWrap}>
                      <Ionicons name={feature.icon} size={17} color="#0D9488" />
                    </View>
                    <View style={styles.featureTextWrap}>
                      <AppText style={styles.featureTitle}>{feature.title}</AppText>
                      <AppText style={styles.featureSubtitle}>{feature.subtitle}</AppText>
                    </View>
                  </View>
              ))}
            </ScrollView>
          ) : (
            <View style={[styles.subscribeInfoWrap, { paddingBottom: Math.max(insets.bottom + 110, 140) }]}>
              <View style={styles.subscribeBullet}>
                <Ionicons name="checkmark-circle" size={18} color="#0D9488" />
                <AppText style={styles.subscribeText}>Live suggestions while you speak</AppText>
              </View>
              <View style={styles.subscribeBullet}>
                <Ionicons name="checkmark-circle" size={18} color="#0D9488" />
                <AppText style={styles.subscribeText}>Fact Check and Explain on demand</AppText>
              </View>
              <View style={styles.subscribeBullet}>
                <Ionicons name="checkmark-circle" size={18} color="#0D9488" />
                <AppText style={styles.subscribeText}>Smarter highlights and one-click sharing</AppText>
              </View>
            </View>
          )}
        </View>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TouchableOpacity style={styles.continueBtn} onPress={onClose} activeOpacity={0.85}>
            <AppText style={styles.continueText}>Continue</AppText>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    position: 'relative',
  },
  topGlow: {
    position: 'absolute',
    top: -40,
    left: -20,
    right: -20,
    height: 280,
  },
  bottomGlow: {
    position: 'absolute',
    left: -20,
    right: -20,
    bottom: -30,
    height: 180,
  },
  inner: {
    flex: 1,
    paddingHorizontal: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.45)',
    backgroundColor: 'rgba(13, 148, 136, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: {
    fontSize: 11,
    color: '#0D9488',
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 52,
    lineHeight: 54,
    fontWeight: '800',
    fontFamily: 'Outfit-SemiBold',
    letterSpacing: -1.1,
    marginBottom: 10,
    maxWidth: '88%',
  },
  subtitle: {
    color: '#D2D2D2',
    fontSize: 17,
    lineHeight: 26,
    marginBottom: 20,
    opacity: 0.82,
  },
  featuresScroll: {
    flex: 1,
  },
  featuresContent: {
    gap: 0,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 12,
  },
  featureIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(28, 28, 28, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 21,
    marginBottom: 1,
  },
  featureSubtitle: {
    color: '#D2D2D2',
    fontSize: 16,
    lineHeight: 19,
    opacity: 0.76,
  },
  subscribeInfoWrap: {
    flex: 1,
    gap: 12,
    paddingTop: 8,
  },
  subscribeBullet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  subscribeText: {
    color: '#D2D2D2',
    fontSize: 15,
    flex: 1,
    lineHeight: 21,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: 'rgba(10, 10, 10, 0.72)',
  },
  continueBtn: {
    backgroundColor: '#0D9488',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
  },
  continueText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
