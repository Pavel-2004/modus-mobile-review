import {
  invoiceRefundRequestPending,
  RefundRequestError,
  subscriptionApi,
} from '@/api/subscriptionApi';
import type { BillingInvoice } from '@/api/subscriptionApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/hooks/useTranslation';

function formatMoney(cents: number, currency: string): string {
  const cur = (currency || 'usd').toUpperCase();
  const amount = (cents ?? 0) / 100;
  return `${cur} ${amount.toFixed(2)}`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary);
}

export default function InvoiceDetailScreen() {
  const { t } = useTranslation();
  const { invoiceId: rawId } = useLocalSearchParams<{ invoiceId: string }>();
  const invoiceId = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [invoice, setInvoice] = useState<BillingInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  /**
   * Mirrors desktop's `localRefundPendingByInvoiceId`: the backend may not
   * surface a pending flag immediately after we POST the refund-request,
   * so we mark it pending locally and clear once the API reflects it
   * (or until the user refreshes).
   */
  const [localRefundPending, setLocalRefundPending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subShow = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const subHide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const load = useCallback(async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const inv = await subscriptionApi.getInvoice(invoiceId);
      setInvoice(inv);
      if (invoiceRefundRequestPending(inv)) {
        setLocalRefundPending(false);
      }
    } catch (e) {
      setInvoice(null);
      showAppAlert(t('subscription.invoiceDetailTitle'), e instanceof Error ? e.message : t('subscription.couldNotLoadInvoice'));
    } finally {
      setLoading(false);
    }
  }, [invoiceId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBack = () => router.back();

  const handleDownload = async () => {
    if (!invoiceId) return;
    try {
      setDownloading(true);
      const buf = await subscriptionApi.downloadInvoice(invoiceId);
      const dir = FileSystem.cacheDirectory;
      if (!dir) {
        showAppAlert(t('subscription.download'), t('subscription.fileStorageUnavailable'));
        return;
      }
      const safeName = invoiceId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `${dir}invoice_${safeName}.pdf`;
      const base64 = arrayBufferToBase64(buf);
      await FileSystem.writeAsStringAsync(path, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      try {
        await Share.share({
          url: path,
          message: t('subscription.invoiceShareLabel', { number: invoice?.number || invoiceId }),
        });
      } catch {
        showAppAlert(t('subscription.savedInvoice'), t('subscription.pdfSavedToCacheWithPath', { path }));
      }
    } catch (e) {
      showAppAlert(t('subscription.download'), e instanceof Error ? e.message : t('subscription.downloadFailed'));
    } finally {
      setDownloading(false);
    }
  };

  const handleRefundRequest = () => {
    if (!invoiceId || !invoice?.refundEligible) return;
    if (invoiceRefundRequestPending(invoice) || localRefundPending) return;
    showAppAlert(
      t('subscription.requestRefundTitle'),
      t('subscription.requestRefundBody'),
      [
        { text: t('subscription.notNow'), style: 'cancel' },
        {
          text: t('subscription.sendRequest'),
          onPress: async () => {
            try {
              setRefunding(true);
              const res = await subscriptionApi.requestRefund(
                invoiceId,
                refundReason.trim() || undefined
              );
              setLocalRefundPending(true);
              setRefundReason('');
              showAppAlert(
                t('subscription.sentTitle'),
                res.message || t('subscription.refundRequestSentFallback')
              );
              await load();
            } catch (e) {
              const msg = e instanceof Error ? e.message : t('subscription.requestFailed');
              const extra =
                e instanceof RefundRequestError && e.refundWindowEndsAt
                  ? `\n\n${t('subscription.windowEndsAt', { date: formatDate(e.refundWindowEndsAt) })}`
                  : '';
              showAppAlert(t('subscription.refund'), msg + extra);
            } finally {
              setRefunding(false);
            }
          },
        },
      ]
    );
  };

  const openHosted = () => {
    const url = invoice?.hostedInvoiceUrl || invoice?.invoicePdfUrl;
    if (url) {
      Linking.openURL(url).catch(() =>
        showAppAlert(t('subscription.browser'), t('subscription.couldNotOpenLink'))
      );
    }
  };

  const scrollBottomPad =
    insets.bottom + 32 + (Platform.OS === 'android' ? keyboardHeight : 0);

  const refundPending =
    invoiceRefundRequestPending(invoice ?? undefined) || localRefundPending;
  const showRefundForm = Boolean(invoice?.refundEligible && !refundPending);
  const refundButtonDisabled = refunding || refundPending;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scrollView}
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPad }]}
        >
        <View style={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity onPress={handleBack} style={styles.backButton} hitSlop={12}>
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
            </TouchableOpacity>
            <AppText style={styles.headerTitle} includeFontPadding={false}>
              {t('subscription.invoiceDetailTitle')}
            </AppText>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#0D9488" style={styles.loader} />
          ) : !invoice ? null : (
            <>
              <View style={styles.section}>
                <View style={styles.invoiceHeaderRow}>
                  <AppText style={styles.invoiceTitle}>{invoice.number || invoice.id}</AppText>
                  {refundPending && (
                    <View style={styles.refundPendingBadge}>
                      <Ionicons name="time-outline" size={12} color="#fbbf24" />
                      <AppText style={styles.refundPendingBadgeText}>
                        {t('subscription.refundRequestPendingBadge')}
                      </AppText>
                    </View>
                  )}
                </View>
                <AppText style={styles.sectionSubtitle}>{invoice.status}</AppText>
                <View style={styles.planRow}>
                  <AppText style={styles.muted}>{t('subscription.invoiceTotal')}</AppText>
                  <AppText style={styles.strong}>{formatMoney(invoice.total, invoice.currency)}</AppText>
                </View>
                <View style={styles.planRow}>
                  <AppText style={styles.muted}>{t('subscription.invoiceAmountPaid')}</AppText>
                  <AppText style={styles.strong}>
                    {formatMoney(invoice.amountPaid, invoice.currency)}
                  </AppText>
                </View>
                <View style={styles.planRow}>
                  <AppText style={styles.muted}>{t('subscription.invoiceCreated')}</AppText>
                  <AppText style={styles.value}>{formatDate(invoice.createdAt)}</AppText>
                </View>
                <View style={styles.planRow}>
                  <AppText style={styles.muted}>{t('subscription.invoicePaid')}</AppText>
                  <AppText style={styles.value}>{formatDate(invoice.paidAt)}</AppText>
                </View>
                {invoice.refundEligible && invoice.refundWindowEndsAt && (
                  <AppText style={styles.refundWindow}>
                    {t('subscription.refundRequestsAcceptedUntil', {
                      date: formatDate(invoice.refundWindowEndsAt),
                    })}
                  </AppText>
                )}
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, downloading && styles.buttonDisabled]}
                onPress={handleDownload}
                disabled={downloading}
                activeOpacity={0.85}
              >
                <Ionicons name="download-outline" size={20} color="#ffffff" />
                <AppText style={styles.primaryButtonText}>
                  {downloading ? t('subscription.downloadingPdf') : t('subscription.downloadPdf')}
                </AppText>
              </TouchableOpacity>

              {(invoice.hostedInvoiceUrl || invoice.invoicePdfUrl) && (
                <TouchableOpacity style={styles.secondaryButton} onPress={openHosted} activeOpacity={0.85}>
                  <Ionicons name="open-outline" size={18} color="#0D9488" />
                  <AppText style={styles.secondaryButtonText}>{t('subscription.openHostedInvoice')}</AppText>
                </TouchableOpacity>
              )}

              {refundPending && (
                <View style={styles.refundPendingCard}>
                  <View style={styles.refundPendingCardHeader}>
                    <Ionicons name="time-outline" size={18} color="#fbbf24" />
                    <AppText style={styles.refundPendingTitle}>
                      {t('subscription.refundRequestPendingTitle')}
                    </AppText>
                  </View>
                  <AppText style={styles.refundPendingBody}>
                    {t('subscription.refundRequestPendingBody')}
                  </AppText>
                </View>
              )}

              {showRefundForm && (
                <View style={styles.section}>
                  <AppText style={styles.sectionTitle}>{t('subscription.requestRefundSectionTitle')}</AppText>
                  <AppText style={styles.sectionSubtitle}>
                    {t('subscription.requestRefundSectionBody')}
                  </AppText>
                  <AppTextInput
                    style={styles.reasonInput}
                    placeholder={t('subscription.optionalReason')}
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    value={refundReason}
                    onChangeText={setRefundReason}
                    multiline
                    onFocus={() => {
                      const scroll = () =>
                        scrollRef.current?.scrollToEnd({ animated: true });
                      requestAnimationFrame(scroll);
                      setTimeout(scroll, Platform.OS === 'ios' ? 280 : 120);
                    }}
                  />
                  <TouchableOpacity
                    style={[styles.refundButton, refundButtonDisabled && styles.buttonDisabled]}
                    onPress={handleRefundRequest}
                    disabled={refundButtonDisabled}
                    activeOpacity={0.85}
                  >
                    <AppText style={styles.refundButtonText}>
                      {refunding ? t('subscription.sendingRefund') : t('subscription.requestRefundButton')}
                    </AppText>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  keyboardAvoiding: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    paddingTop: 4,
    minHeight: 44,
  },
  backButton: {
    padding: 8,
    marginLeft: -4,
  },
  headerTitle: {
    fontSize: 24,
    lineHeight: 32,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '600',
    color: '#ffffff',
    paddingTop: 2,
  },
  loader: {
    marginTop: 40,
  },
  section: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    gap: 10,
  },
  invoiceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  invoiceTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
    flexShrink: 1,
  },
  refundPendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  refundPendingBadgeText: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  refundPendingCard: {
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    borderRadius: 16,
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    padding: 16,
    marginBottom: 16,
    gap: 6,
  },
  refundPendingCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refundPendingTitle: {
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: '700',
  },
  refundPendingBody: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#9ca3af',
    lineHeight: 18,
  },
  planRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 4,
  },
  muted: {
    color: '#9ca3af',
    fontSize: 14,
  },
  value: {
    color: '#e5e7eb',
    fontSize: 14,
    flex: 1,
    textAlign: 'right',
  },
  strong: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  refundWindow: {
    marginTop: 8,
    fontSize: 13,
    color: '#0D9488',
    lineHeight: 18,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0D9488',
    paddingVertical: 16,
    borderRadius: 14,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.45)',
    marginBottom: 20,
  },
  secondaryButtonText: {
    color: '#0D9488',
    fontSize: 15,
    fontWeight: '600',
  },
  reasonInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 14,
    color: '#ffffff',
    minHeight: 88,
    textAlignVertical: 'top',
    marginTop: 8,
  },
  refundButton: {
    marginTop: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  refundButtonText: {
    color: '#fbbf24',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
