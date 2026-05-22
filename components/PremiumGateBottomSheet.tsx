import {
  derivePremiumGatePresentation,
  type PremiumBillingUiFlags,
} from '@/api/subscriptionApi';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { Diamond } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GOLD = '#f5c542';
const TEAL = '#0D9488';
const TEAL_MUTED = '#5eead4';
const BG_SHEET = '#0a0a0b';
const TEXT_MUTED = '#9ca3af';

export interface PremiumGateBottomSheetProps {
  visible: boolean;
  onRequestClose: () => void;
  billingUi: PremiumBillingUiFlags;
  promoCodeInput: string;
  setPromoCodeInput: (t: string) => void;
  promoSubmitting: boolean;
  isStartingTrial: boolean;
  isGeneratingSubLink: boolean;
  onApplyPromo: () => void;
  onStartTrial: () => void;
  onOpenManageAccount: () => void;
}

export function PremiumGateBottomSheet({
  visible,
  onRequestClose,
  billingUi,
  promoCodeInput,
  setPromoCodeInput,
  promoSubmitting,
  isStartingTrial,
  isGeneratingSubLink,
  onApplyPromo,
  onStartTrial,
  onOpenManageAccount,
}: PremiumGateBottomSheetProps) {
  const insets = useSafeAreaInsets();
  const mainRef = useRef<BottomSheetModal>(null);
  const promoRef = useRef<BottomSheetModal>(null);

  const mainSnapPoints = useMemo(() => ['52%', '88%'], []);
  const promoSnapPoints = useMemo(() => ['45%', '65%'], []);

  useEffect(() => {
    if (visible) {
      mainRef.current?.present();
    } else {
      promoRef.current?.dismiss();
      mainRef.current?.dismiss();
    }
  }, [visible]);

  const handleMainDismiss = useCallback(() => {
    onRequestClose();
  }, [onRequestClose]);

  const closeMain = useCallback(() => {
    mainRef.current?.dismiss();
    onRequestClose();
  }, [onRequestClose]);

  const openPromoSheet = useCallback(() => {
    promoRef.current?.present();
  }, []);

  const closePromoSheet = useCallback(() => {
    promoRef.current?.dismiss();
  }, []);

  const bottomPad = Math.max(insets.bottom + 16, 32);
  const presentation = derivePremiumGatePresentation(billingUi);
  const busyTrialOrCheckout = isStartingTrial || isGeneratingSubLink;

  const featuresList = (
    <View style={styles.features}>
      <View style={styles.featureRow}>
        <Ionicons name="checkmark-circle" size={20} color={TEAL} />
        <AppText style={styles.featureText}>Meeting notes and Ask AI</AppText>
      </View>
      <View style={styles.featureRow}>
        <Ionicons name="checkmark-circle" size={20} color={TEAL} />
        <AppText style={styles.featureText}>Fact Check and Explain</AppText>
      </View>
      <View style={styles.featureRow}>
        <Ionicons name="checkmark-circle" size={20} color={TEAL} />
        <AppText style={styles.featureText}>Full summary &amp; premium tools</AppText>
      </View>
    </View>
  );

  const footerLinks = (
    <View style={[styles.footerLinks, { paddingBottom: bottomPad }]}>
      <TouchableOpacity onPress={openPromoSheet} style={styles.promoLinkWrap} hitSlop={8}>
        <AppText style={styles.promoLinkText}>Have a promo code?</AppText>
      </TouchableOpacity>
      <TouchableOpacity onPress={closeMain} style={styles.maybeLaterWrap} hitSlop={8}>
        <AppText style={styles.maybeLaterText}>Maybe later</AppText>
      </TouchableOpacity>
    </View>
  );

  let headline = 'Premium is required';
  let subhead =
    'Manage your account to continue using meeting notes, Fact Check, Explain, full summaries, Ask AI, and more.';
  let showManageAccountCta = true;
  let showTrialCta = false;
  let showManageSecondary = false;

  if (presentation === 'trial') {
    headline = 'Premium is required';
    subhead =
      'Activate your trial to unlock meeting notes, Fact Check, Explain, full summaries, Ask AI, and more.';
    showManageAccountCta = false;
    showTrialCta = true;
  } else if (presentation === 'both') {
    headline = 'Premium is required';
    subhead =
      'Start with a free trial, or manage your account to continue with premium access. Meeting notes, Fact Check, Explain, summaries, and Ask AI are included.';
    showManageAccountCta = true;
    showTrialCta = true;
    showManageSecondary = true;
  }

  return (
    <>
      <BottomSheetModal
        ref={mainRef}
        snapPoints={mainSnapPoints}
        enablePanDownToClose
        onDismiss={handleMainDismiss}
        bottomInset={8}
        handleIndicatorStyle={styles.handleIndicator}
        backgroundStyle={styles.sheetBackground}
      >
        <View style={styles.sheetInner}>
          <BottomSheetScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topBar}>
              <View style={styles.premiumPill}>
                <Diamond size={14} color={GOLD} strokeWidth={2.2} />
                <AppText style={styles.premiumPillText}>PREMIUM</AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeCircle}
                onPress={closeMain}
                hitSlop={12}
              >
                <Ionicons name="close" size={20} color="#e5e5e5" />
              </Pressable>
            </View>

            <AppText style={styles.headline}>{headline}</AppText>
            <AppText style={styles.subhead}>{subhead}</AppText>

            {featuresList}

            <View style={styles.ctaBlock}>
              {showTrialCta && (
                <TouchableOpacity
                  style={[
                    styles.primaryGold,
                    busyTrialOrCheckout && styles.primaryGoldDisabled,
                  ]}
                  onPress={onStartTrial}
                  disabled={busyTrialOrCheckout}
                  activeOpacity={0.9}
                >
                  {isStartingTrial ? (
                    <ActivityIndicator size="small" color="#0A0A0A" />
                  ) : (
                    <AppText style={styles.primaryGoldText}>Activate free trial</AppText>
                  )}
                </TouchableOpacity>
              )}

              {showManageAccountCta && (
                <TouchableOpacity
                  style={[
                    showManageSecondary ? styles.choosePlanOutlined : styles.primaryGold,
                    busyTrialOrCheckout && styles.primaryGoldDisabled,
                    showTrialCta && showManageSecondary && styles.choosePlanStacked,
                  ]}
                  onPress={onOpenManageAccount}
                  disabled={busyTrialOrCheckout}
                  activeOpacity={0.9}
                >
                  {isGeneratingSubLink && !showTrialCta ? (
                    <>
                      <ActivityIndicator size="small" color={showManageSecondary ? TEAL_MUTED : '#0A0A0A'} />
                      <AppText
                        style={
                          showManageSecondary ? styles.choosePlanOutlinedText : styles.primaryGoldText
                        }
                      >
                        Opening Manage Account…
                      </AppText>
                    </>
                  ) : isGeneratingSubLink && showTrialCta ? (
                    <>
                      <ActivityIndicator size="small" color={TEAL_MUTED} />
                      <AppText style={styles.choosePlanOutlinedText}>Opening Manage Account…</AppText>
                    </>
                  ) : (
                    <AppText
                      style={
                        showManageSecondary ? styles.choosePlanOutlinedText : styles.primaryGoldText
                      }
                    >
                      Manage Account
                    </AppText>
                  )}
                </TouchableOpacity>
              )}
            </View>

            {footerLinks}
          </BottomSheetScrollView>
        </View>
      </BottomSheetModal>

      {/* Promo code — separate sheet */}
      <BottomSheetModal
        ref={promoRef}
        snapPoints={promoSnapPoints}
        enablePanDownToClose
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        bottomInset={8}
        handleIndicatorStyle={styles.handleIndicator}
        backgroundStyle={styles.sheetBackground}
      >
        <BottomSheetView style={[styles.promoSheetBody, { paddingBottom: bottomPad }]}>
          <View style={styles.planSheetHeader}>
            <AppText style={styles.planSheetTitle}>Promo code</AppText>
            <Pressable onPress={closePromoSheet} style={styles.closeCircleSmall} hitSlop={10}>
              <Ionicons name="close" size={20} color="#e5e5e5" />
            </Pressable>
          </View>
          <AppText style={styles.promoSheetHint}>
            Enter a complimentary access code. If it matches an active offer, your account upgrades
            immediately.
          </AppText>
          <BottomSheetTextInput
            style={styles.promoInput}
            placeholder="Enter code"
            placeholderTextColor="#6b7280"
            value={promoCodeInput}
            onChangeText={setPromoCodeInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity
            style={[
              styles.primaryGold,
              (promoSubmitting || !promoCodeInput.trim()) && styles.primaryGoldDisabled,
            ]}
            onPress={onApplyPromo}
            disabled={promoSubmitting || !promoCodeInput.trim()}
          >
            {promoSubmitting ? (
              <ActivityIndicator size="small" color="#0A0A0A" />
            ) : (
              <AppText style={styles.primaryGoldText}>Apply code</AppText>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={closePromoSheet} style={styles.promoCancelWrap}>
            <AppText style={styles.maybeLaterText}>Cancel</AppText>
          </TouchableOpacity>
        </BottomSheetView>
      </BottomSheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  sheetBackground: {
    backgroundColor: BG_SHEET,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleIndicator: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    width: 36,
  },
  sheetInner: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 4,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    paddingRight: 2,
  },
  premiumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 197, 66, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 197, 66, 0.25)',
  },
  premiumPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GOLD,
    letterSpacing: 1.6,
  },
  closeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeCircleSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    fontSize: 26,
    fontWeight: '800',
    color: '#fafafa',
    marginBottom: 10,
    letterSpacing: -0.3,
    lineHeight: 32,
  },
  subhead: {
    fontSize: 15,
    color: TEXT_MUTED,
    lineHeight: 22,
    marginBottom: 24,
  },
  features: {
    width: '100%',
    gap: 14,
    marginBottom: 28,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  featureText: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.88)',
    flex: 1,
    lineHeight: 22,
    paddingTop: 1,
  },
  ctaBlock: {
    width: '100%',
    gap: 0,
    marginBottom: 8,
  },
  primaryGold: {
    backgroundColor: GOLD,
    borderRadius: 14,
    paddingVertical: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    minHeight: 54,
  },
  primaryGoldDisabled: {
    opacity: 0.55,
  },
  primaryGoldText: {
    color: '#0A0A0A',
    fontSize: 17,
    fontWeight: '800',
  },
  choosePlanOutlined: {
    backgroundColor: 'transparent',
    borderRadius: 14,
    paddingVertical: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
    minHeight: 54,
  },
  choosePlanOutlinedText: {
    color: '#fafafa',
    fontSize: 17,
    fontWeight: '700',
  },
  choosePlanStacked: {
    marginTop: 12,
  },
  footerLinks: {
    width: '100%',
    alignItems: 'center',
    marginTop: 20,
    gap: 16,
  },
  promoLinkWrap: {
    paddingVertical: 4,
  },
  promoLinkText: {
    color: TEAL_MUTED,
    fontSize: 16,
    fontWeight: '600',
  },
  maybeLaterWrap: {
    paddingVertical: 4,
  },
  maybeLaterText: {
    color: TEXT_MUTED,
    fontSize: 15,
    fontWeight: '500',
  },
  planSheetBody: {
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  planSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  planSheetTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#fafafa',
  },
  planSheetSubtitle: {
    fontSize: 14,
    color: TEXT_MUTED,
    marginBottom: 20,
    lineHeight: 20,
  },
  planCardAnnual: {
    backgroundColor: GOLD,
    borderRadius: 16,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 8,
    position: 'relative',
  },
  saveBadge: {
    position: 'absolute',
    top: -12,
    right: 14,
    backgroundColor: '#1a1a1c',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 197, 66, 0.4)',
  },
  saveBadgeText: {
    color: GOLD,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  planCardTitleLight: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0A0A0A',
    marginBottom: 4,
  },
  planCardPriceLight: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(10,10,10,0.75)',
  },
  planCardMonthly: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 16,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  planCardDisabled: {
    opacity: 0.6,
  },
  planCardTitleDark: {
    fontSize: 17,
    fontWeight: '800',
    color: '#fafafa',
    marginBottom: 4,
  },
  planCardPriceDark: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  promoSheetBody: {
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  promoSheetHint: {
    fontSize: 14,
    color: TEXT_MUTED,
    lineHeight: 20,
    marginBottom: 16,
  },
  promoInput: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    color: '#ffffff',
    fontSize: 16,
    marginBottom: 16,
  },
  promoCancelWrap: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
});
