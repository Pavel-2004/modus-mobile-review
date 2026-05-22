import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT_GREEN = '#0D9488';
const TEXT_SECONDARY = '#9CA3AF';
const SHEET_BG = '#1C1C1C';

export type ShareMeetingRecipientMode = 'self' | 'other';

/** Reduced locale for email template strings (`resolveMeetingSummaryEmailLocale` on backend). */
export type ShareMeetingEmailTemplateLocale = 'en' | 'es' | 'fr';

export interface ShareMeetingSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Signed-in user email; when missing, only “Send to someone else” is offered. */
  userEmail?: string | null;
  /** App UI language tag → initial selection for email template (en / es / fr). */
  defaultEmailTemplateLocale?: string | null;
  onShare: (
    email: string,
    recipientName?: string,
    emailTemplateLocale?: ShareMeetingEmailTemplateLocale
  ) => Promise<string | void>;
  /**
   * `gorhom`: BottomSheetModal (portal) — History, meeting-details.
   * `overlay`: BottomSheet inside a high z-index layer — required inside another RN Modal (e.g. home summary fullscreen).
   */
  presentation?: 'gorhom' | 'overlay';
}

function isPlausibleEmail(value: string): boolean {
  const t = value.trim();
  return t.length > 3 && t.includes('@') && !t.includes(' ');
}

function normalizeMeetingShareEmailLocale(raw: string | undefined | null): ShareMeetingEmailTemplateLocale {
  const primary =
    String(raw ?? 'en')
      .trim()
      .replace(/_/g, '-')
      .split('-')[0]
      ?.toLowerCase() ?? 'en';
  if (primary === 'es' || primary === 'fr') return primary;
  return 'en';
}

const EMAIL_TEMPLATE_LOCALE_OPTIONS: ShareMeetingEmailTemplateLocale[] = ['en', 'es', 'fr'];

export function ShareMeetingSheet({
  visible,
  onClose,
  userEmail,
  defaultEmailTemplateLocale,
  onShare,
  presentation = 'gorhom',
}: ShareMeetingSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const sheetModalRef = useRef<BottomSheetModal>(null);
  const [overlayLayoutKey, setOverlayLayoutKey] = useState(0);
  const selfEmail = userEmail?.trim() ?? '';
  const canSendToSelf = selfEmail.length > 0;

  const [recipientMode, setRecipientMode] = useState<ShareMeetingRecipientMode>(
    canSendToSelf ? 'self' : 'other'
  );
  const [otherEmail, setOtherEmail] = useState('');
  const [otherName, setOtherName] = useState('');
  const [emailTemplateLocale, setEmailTemplateLocale] = useState<ShareMeetingEmailTemplateLocale>(() =>
    normalizeMeetingShareEmailLocale(defaultEmailTemplateLocale)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const snapPoints = useMemo(() => ['88%', '92%'], []);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
        pressBehavior="close"
      />
    ),
    []
  );

  const resetForm = useCallback(() => {
    const self = userEmail?.trim() ?? '';
    setRecipientMode(self.length > 0 ? 'self' : 'other');
    setOtherEmail('');
    setOtherName('');
    setEmailTemplateLocale(normalizeMeetingShareEmailLocale(defaultEmailTemplateLocale));
    setLoading(false);
    setError(null);
    setSuccessMessage(null);
  }, [userEmail, defaultEmailTemplateLocale]);

  const prevVisibleRef = useRef(false);
  useEffect(() => {
    if (presentation !== 'gorhom') return;
    if (visible) {
      sheetModalRef.current?.present();
      if (!prevVisibleRef.current) {
        resetForm();
      }
    } else {
      sheetModalRef.current?.dismiss();
    }
    prevVisibleRef.current = visible;
  }, [visible, resetForm, presentation]);

  const overlayWasVisibleRef = useRef(false);
  useEffect(() => {
    if (presentation !== 'overlay') return;
    if (visible && !overlayWasVisibleRef.current) {
      resetForm();
      setOverlayLayoutKey((k) => k + 1);
    }
    overlayWasVisibleRef.current = visible;
  }, [visible, presentation, resetForm]);

  const requestClose = useCallback(() => {
    if (presentation === 'overlay') {
      onClose();
    } else {
      sheetModalRef.current?.dismiss();
    }
  }, [presentation, onClose]);

  const handleOverlayChange = useCallback(
    (index: number) => {
      if (index === -1) {
        resetForm();
        onClose();
      }
    },
    [onClose, resetForm]
  );

  const handleDismiss = useCallback(() => {
    resetForm();
    onClose();
  }, [onClose, resetForm]);

  const handleShare = useCallback(async () => {
    const email = recipientMode === 'self' ? selfEmail : otherEmail.trim();
    if (!email) {
      setError(
        recipientMode === 'self'
          ? t('share.noEmailOnFile')
          : t('share.invalidEmail')
      );
      return;
    }
    if (recipientMode === 'other' && !isPlausibleEmail(otherEmail)) {
      setError(t('share.invalidEmail'));
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const msg = await onShare(
        email,
        recipientMode === 'other' ? otherName.trim() || undefined : undefined,
        emailTemplateLocale
      );
      setSuccessMessage(
        (typeof msg === 'string' && msg.trim()) || t('share.summarySentSuccess')
      );
      setOtherEmail('');
      setOtherName('');
      setTimeout(() => {
        requestClose();
      }, 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('share.shareFailed'));
    } finally {
      setLoading(false);
    }
  }, [recipientMode, selfEmail, otherEmail, otherName, emailTemplateLocale, onShare, requestClose, t]);

  const shareDisabled =
    (recipientMode === 'self' && !canSendToSelf) ||
    (recipientMode === 'other' && !isPlausibleEmail(otherEmail));

  const scrollBottomPad = Math.max(insets.bottom, 16) + 8;

  const sheetScroll = (
    <BottomSheetScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPad }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'android' ? 'on-drag' : 'interactive'}
    >
      <View style={styles.header}>
        <AppText style={styles.title}>{t('share.shareMeeting')}</AppText>
        <Pressable
          onPress={requestClose}
          style={styles.closeHit}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={22} color="#e5e5e5" />
        </Pressable>
      </View>

        {successMessage ? (
          <View style={styles.successBlock}>
            <Ionicons name="checkmark-circle" size={48} color={ACCENT_GREEN} />
            <AppText style={styles.successText}>{successMessage}</AppText>
          </View>
        ) : (
          <>
            <AppText style={styles.sectionLabel}>{t('share.sendTo')}</AppText>
            <View style={styles.optionList}>
              {canSendToSelf ? (
                <TouchableOpacity
                  style={[
                    styles.optionRow,
                    recipientMode === 'self' && styles.optionRowSelected,
                  ]}
                  onPress={() => {
                    setRecipientMode('self');
                    setError(null);
                  }}
                  activeOpacity={0.88}
                >
                  <Ionicons
                    name={recipientMode === 'self' ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={recipientMode === 'self' ? ACCENT_GREEN : TEXT_SECONDARY}
                  />
                  <Ionicons name="person-outline" size={20} color="#D2D2D2" style={styles.optionIcon} />
                  <View style={styles.optionTextWrap}>
                    <AppText style={styles.optionTitle}>{t('share.sendToMyself')}</AppText>
                    <AppText style={styles.optionSubtitle} numberOfLines={1}>
                      {selfEmail}
                    </AppText>
                  </View>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.optionRow,
                  recipientMode === 'other' && styles.optionRowSelected,
                ]}
                onPress={() => {
                  setRecipientMode('other');
                  setError(null);
                }}
                activeOpacity={0.88}
              >
                <Ionicons
                  name={recipientMode === 'other' ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={recipientMode === 'other' ? ACCENT_GREEN : TEXT_SECONDARY}
                />
                <Ionicons name="mail-outline" size={20} color="#D2D2D2" style={styles.optionIcon} />
                <AppText style={[styles.optionTitle, styles.optionTitleSingle]}>
                  {t('share.sendToSomeoneElse')}
                </AppText>
              </TouchableOpacity>
            </View>

            <AppText style={[styles.sectionLabel, styles.sectionLabelSpaced]}>
              {t('share.emailTemplateLanguage')}
            </AppText>
            <AppText style={styles.templateHint}>{t('share.emailTemplateLanguageHint')}</AppText>
            <View style={styles.optionList}>
              {EMAIL_TEMPLATE_LOCALE_OPTIONS.map((loc) => {
                const selected = emailTemplateLocale === loc;
                const label =
                  loc === 'en'
                    ? t('share.localeEnglish')
                    : loc === 'es'
                      ? t('share.localeSpanish')
                      : t('share.localeFrench');
                return (
                  <TouchableOpacity
                    key={loc}
                    style={[styles.optionRow, selected && styles.optionRowSelected]}
                    onPress={() => {
                      setEmailTemplateLocale(loc);
                      setError(null);
                    }}
                    activeOpacity={0.88}
                  >
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selected ? ACCENT_GREEN : TEXT_SECONDARY}
                    />
                    <AppText style={[styles.optionTitle, styles.optionTitleSingle]}>{label}</AppText>
                  </TouchableOpacity>
                );
              })}
            </View>

            {recipientMode === 'other' ? (
              <View style={styles.fields}>
                <AppText style={styles.fieldLabel}>{t('share.recipientEmailRequired')}</AppText>
                <View style={styles.inputWrap}>
                  <Ionicons name="mail-outline" size={20} color={TEXT_SECONDARY} />
                  <AppTextInput
                    style={styles.input}
                    placeholder={t('share.enterEmailAddress')}
                    placeholderTextColor="#7A7A7A"
                    value={otherEmail}
                    onChangeText={setOtherEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>

                <AppText style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
                  {t('share.recipientName')}
                </AppText>
                <View style={styles.inputWrap}>
                  <Ionicons name="person-outline" size={20} color={TEXT_SECONDARY} />
                  <AppTextInput
                    style={styles.input}
                    placeholder={t('share.enterNameOptional')}
                    placeholderTextColor="#7A7A7A"
                    value={otherName}
                    onChangeText={setOtherName}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                </View>
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorRow}>
                <Ionicons name="warning-outline" size={20} color="#ef4444" />
                <AppText style={styles.errorText}>{error}</AppText>
              </View>
            ) : null}

            <View style={styles.actions}>
              <TouchableOpacity
                onPress={handleShare}
                style={[styles.primaryBtn, (shareDisabled || loading) && styles.primaryBtnDisabled]}
                disabled={shareDisabled || loading}
                activeOpacity={0.9}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="send" size={18} color="#fff" />
                    <AppText style={styles.primaryBtnText}>{t('common.share')}</AppText>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={requestClose} style={styles.secondaryBtn} disabled={loading}>
                <AppText style={styles.secondaryBtnText}>{t('common.cancel')}</AppText>
              </TouchableOpacity>
            </View>
          </>
        )}
    </BottomSheetScrollView>
  );

  if (presentation === 'overlay') {
    if (!visible) {
      return null;
    }
    return (
      <View style={styles.overlayLayer} pointerEvents="box-none">
        <BottomSheet
          key={overlayLayoutKey}
          index={0}
          snapPoints={snapPoints}
          enablePanDownToClose
          onChange={handleOverlayChange}
          backdropComponent={renderBackdrop}
          backgroundStyle={styles.sheetBackground}
          handleIndicatorStyle={styles.handleIndicator}
          bottomInset={Math.max(insets.bottom, 12) + 8}
          animateOnMount
          keyboardBehavior="interactive"
          keyboardBlurBehavior="restore"
          android_keyboardInputMode="adjustPan"
          enableContentPanningGesture
        >
          {sheetScroll}
        </BottomSheet>
      </View>
    );
  }

  return (
    <BottomSheetModal
      ref={sheetModalRef}
      snapPoints={snapPoints}
      enablePanDownToClose
      onDismiss={handleDismiss}
      bottomInset={Math.max(insets.bottom, 12) + 8}
      handleIndicatorStyle={styles.handleIndicator}
      backgroundStyle={styles.sheetBackground}
      backdropComponent={renderBackdrop}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
      enableContentPanningGesture
    >
      {sheetScroll}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200000,
    elevation: 200000,
  },
  sheetBackground: {
    backgroundColor: SHEET_BG,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleIndicator: {
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
  },
  closeHit: {
    padding: 4,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_SECONDARY,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sectionLabelSpaced: {
    marginTop: 20,
  },
  templateHint: {
    fontSize: 12,
    color: TEXT_SECONDARY,
    lineHeight: 16,
    marginBottom: 10,
    marginTop: -4,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRowSelected: {
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  optionIcon: {
    marginLeft: 4,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#EBF4F6',
  },
  optionTitleSingle: {
    flex: 1,
  },
  optionSubtitle: {
    fontSize: 13,
    color: TEXT_SECONDARY,
    marginTop: 2,
  },
  fields: {
    marginTop: 20,
  },
  fieldLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: '#EBF4F6',
    marginBottom: 8,
  },
  fieldLabelSpaced: {
    marginTop: 16,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E0E0E',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#D2D2D2',
    padding: 0,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    padding: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    color: '#fca5a5',
  },
  successBlock: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 16,
  },
  successText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#D2D2D2',
    textAlign: 'center',
  },
  actions: {
    marginTop: 24,
    gap: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: ACCENT_GREEN,
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    fontFamily: 'Outfit-SemiBold',
  },
  secondaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#D2D2D2',
    fontFamily: 'Outfit-SemiBold',
  },
});
