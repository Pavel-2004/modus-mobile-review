import {
  filterPaidInvoicesLastTwoWeeks,
  invoiceRefundRequestPending,
  RefundRequestError,
  subscriptionApi,
  type BillingInvoice,
} from '@/api/subscriptionApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT = '#0D9488';
const PAGE_BG = '#0A0A0A';
const CARD_BG = '#1C1C1C';
const MUTED = '#9ca3af';
const WARN = '#fbbf24';

function formatMoneyDisplay(cents: number, currency: string): string {
  const amount = (cents ?? 0) / 100;
  const cur = (currency || 'usd').toLowerCase();
  if (cur === 'usd') {
    return `$${amount.toFixed(2)}`;
  }
  return `${cur.toUpperCase()} ${amount.toFixed(2)}`;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatLongDate(iso: string | null | undefined): string {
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

/**
 * Support → "Request a refund" flow.
 *
 * Mirrors the desktop SupportView refund flow:
 *  1. List paid invoices from the last 14 days (purely client-side filter).
 *  2. If none → explain the user is outside the refund window and direct
 *     them to a regular support ticket.
 *  3. If some → user picks one. We fetch the detail to check
 *     `refundEligible` and pending state, then present an optional reason
 *     input + Submit button, with the same confirmation dialog and error
 *     handling (including `refundWindowEndsAt`) as the subscription
 *     detail screen.
 */
export default function RefundRequestScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string>('');
  const [recentInvoices, setRecentInvoices] = useState<BillingInvoice[]>([]);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string>('');
  const [detail, setDetail] = useState<BillingInvoice | null>(null);

  const [refundReason, setRefundReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Mirrors desktop's `localRefundPendingByInvoiceId`: the backend may not
  // expose the pending flag immediately after a successful POST, so track
  // it locally per invoice id until a refresh confirms it.
  const [localPendingByInvoiceId, setLocalPendingByInvoiceId] = useState<
    Record<string, true | undefined>
  >({});

  const [keyboardHeight, setKeyboardHeight] = useState(0);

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

  const loadRecentInvoices = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const { invoices } = await subscriptionApi.getInvoices();
      const recent = filterPaidInvoicesLastTwoWeeks(invoices);
      setRecentInvoices(recent);
      // If the previously selected invoice was filtered out, clear it.
      setSelectedInvoiceId((prev) =>
        prev && recent.some((inv) => inv.id === prev) ? prev : null
      );
    } catch (e) {
      setRecentInvoices([]);
      setListError(
        e instanceof Error ? e.message : t('support.refundCouldNotLoadPayments')
      );
    } finally {
      setLoadingList(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void loadRecentInvoices();
    }, [loadRecentInvoices])
  );

  // Whenever the user picks a different invoice, fetch its detail so we
  // can check `refundEligible` (the list itself is not authoritative).
  useEffect(() => {
    if (!selectedInvoiceId) {
      setDetail(null);
      setDetailError('');
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDetail(true);
      setDetailError('');
      setDetail(null);
      try {
        const inv = await subscriptionApi.getInvoice(selectedInvoiceId);
        if (cancelled) return;
        setDetail(inv);
        if (invoiceRefundRequestPending(inv)) {
          setLocalPendingByInvoiceId((prev) => {
            if (!prev[inv.id]) return prev;
            const next = { ...prev };
            delete next[inv.id];
            return next;
          });
        }
      } catch (e) {
        if (cancelled) return;
        setDetailError(
          e instanceof Error ? e.message : t('subscription.couldNotLoadInvoice')
        );
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedInvoiceId, t]);

  const handleBack = () => router.back();

  const goToSupportTicket = () => {
    router.replace('/settings/support');
  };

  const isLocallyPending = selectedInvoiceId
    ? Boolean(localPendingByInvoiceId[selectedInvoiceId])
    : false;
  const isRemotelyPending = invoiceRefundRequestPending(detail ?? undefined);
  const refundPending = isLocallyPending || isRemotelyPending;
  const canSubmit = Boolean(detail?.refundEligible) && !refundPending && !submitting;

  const submitRefund = useCallback(async () => {
    if (!selectedInvoiceId || !detail?.refundEligible) return;
    if (refundPending || submitting) return;
    try {
      setSubmitting(true);
      const res = await subscriptionApi.requestRefund(
        selectedInvoiceId,
        refundReason.trim() || undefined
      );
      // Mark this invoice as locally pending until the API reflects it.
      setLocalPendingByInvoiceId((prev) => ({ ...prev, [selectedInvoiceId]: true }));
      setRefundReason('');
      showAppAlert(
        t('support.refundSentTitle'),
        res.message || t('support.refundSentFallbackBody')
      );
      // Refresh detail (and the list, for the pending pill).
      try {
        const fresh = await subscriptionApi.getInvoice(selectedInvoiceId);
        setDetail(fresh);
        if (invoiceRefundRequestPending(fresh)) {
          setLocalPendingByInvoiceId((prev) => {
            if (!prev[fresh.id]) return prev;
            const next = { ...prev };
            delete next[fresh.id];
            return next;
          });
        }
      } catch {
        /* keep optimistic state if the refresh fails */
      }
      void loadRecentInvoices();
    } catch (e) {
      const baseMsg =
        e instanceof Error ? e.message : t('support.refundFailedFallbackBody');
      const extra =
        e instanceof RefundRequestError && e.refundWindowEndsAt
          ? `\n\n${t('support.refundWindowEndsLine', {
              date: formatLongDate(e.refundWindowEndsAt),
            })}`
          : '';
      showAppAlert(t('support.refundFailedTitle'), baseMsg + extra);
    } finally {
      setSubmitting(false);
    }
  }, [
    detail?.refundEligible,
    loadRecentInvoices,
    refundPending,
    refundReason,
    selectedInvoiceId,
    submitting,
    t,
  ]);

  const handleSendPress = () => {
    if (!canSubmit) return;
    showAppAlert(
      t('support.refundConfirmTitle'),
      t('support.refundConfirmBody'),
      [
        { text: t('support.refundConfirmCancel'), style: 'cancel' },
        {
          text: t('support.refundConfirmSend'),
          onPress: () => {
            void submitRefund();
          },
        },
      ]
    );
  };

  const scrollBottomPad =
    insets.bottom + 32 + (Platform.OS === 'android' ? keyboardHeight : 0);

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
              <AppText style={styles.headerTitle}>
                {t('support.refundScreenTitle')}
              </AppText>
            </View>

            <AppText style={styles.intro}>{t('support.refundScreenIntro')}</AppText>

            {loadingList ? (
              <View style={styles.loadingBlock}>
                <ActivityIndicator size="large" color={ACCENT} />
                <AppText style={styles.loadingText}>
                  {t('support.refundLoadingPayments')}
                </AppText>
              </View>
            ) : listError ? (
              <View style={styles.errorBlock}>
                <Ionicons name="alert-circle-outline" size={20} color="#ef4444" />
                <AppText style={styles.errorText}>{listError}</AppText>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => void loadRecentInvoices()}
                  activeOpacity={0.85}
                >
                  <AppText style={styles.secondaryButtonText}>
                    {t('support.tryAgain')}
                  </AppText>
                </TouchableOpacity>
              </View>
            ) : recentInvoices.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons name="time-outline" size={28} color={WARN} />
                </View>
                <AppText style={styles.emptyTitle}>
                  {t('support.refundNoRecentPaymentsTitle')}
                </AppText>
                <AppText style={styles.emptyBody}>
                  {t('support.refundNoRecentPaymentsBody')}
                </AppText>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={goToSupportTicket}
                  activeOpacity={0.85}
                >
                  <Ionicons name="help-buoy-outline" size={18} color="#ffffff" />
                  <AppText style={styles.primaryButtonText}>
                    {t('support.refundOpenSupportTicket')}
                  </AppText>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.section}>
                  <AppText style={styles.sectionTitle}>
                    {t('support.refundPickerTitle')}
                  </AppText>
                  <AppText style={styles.sectionSubtitle}>
                    {t('support.refundSelectInvoiceHint')}
                  </AppText>
                  <View style={styles.invoiceList}>
                    {recentInvoices.map((inv) => {
                      const selected = inv.id === selectedInvoiceId;
                      const pendingPill =
                        invoiceRefundRequestPending(inv) ||
                        Boolean(localPendingByInvoiceId[inv.id]);
                      const paidDate = inv.paidAt || inv.createdAt;
                      return (
                        <TouchableOpacity
                          key={inv.id}
                          style={[styles.invoiceRow, selected && styles.invoiceRowSelected]}
                          onPress={() => setSelectedInvoiceId(inv.id)}
                          activeOpacity={0.85}
                        >
                          <View style={styles.invoiceIconSquare}>
                            <Ionicons
                              name={selected ? 'radio-button-on' : 'radio-button-off'}
                              size={20}
                              color={selected ? ACCENT : MUTED}
                            />
                          </View>
                          <View style={styles.invoiceTextCol}>
                            <AppText style={styles.invoiceTitle}>
                              {inv.number || inv.id}
                            </AppText>
                            <AppText style={styles.invoiceSubDate}>
                              {formatShortDate(paidDate)}
                            </AppText>
                            {pendingPill && (
                              <View style={styles.pendingPill}>
                                <Ionicons name="time-outline" size={11} color={WARN} />
                                <AppText style={styles.pendingPillText}>
                                  {t('subscription.refundRequestPendingBadge')}
                                </AppText>
                              </View>
                            )}
                          </View>
                          <AppText style={styles.invoiceAmount}>
                            {formatMoneyDisplay(inv.total, inv.currency)}
                          </AppText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {selectedInvoiceId && (
                  <View style={styles.section}>
                    <AppText style={styles.sectionTitle}>
                      {t('support.refundSelectedTitle')}
                    </AppText>

                    {loadingDetail ? (
                      <View style={styles.detailLoadingRow}>
                        <ActivityIndicator size="small" color={ACCENT} />
                        <AppText style={styles.loadingText}>
                          {t('support.refundLoadingInvoiceDetail')}
                        </AppText>
                      </View>
                    ) : detailError ? (
                      <AppText style={styles.errorTextInline}>{detailError}</AppText>
                    ) : detail ? (
                      <>
                        {refundPending ? (
                          <View style={styles.pendingCard}>
                            <View style={styles.pendingCardHeader}>
                              <Ionicons name="time-outline" size={18} color={WARN} />
                              <AppText style={styles.pendingTitle}>
                                {t('support.refundAlreadyPendingTitle')}
                              </AppText>
                            </View>
                            <AppText style={styles.pendingBody}>
                              {t('support.refundAlreadyPendingBody')}
                            </AppText>
                          </View>
                        ) : !detail.refundEligible ? (
                          <View style={styles.notEligibleCard}>
                            <View style={styles.pendingCardHeader}>
                              <Ionicons name="alert-circle-outline" size={18} color="#ef4444" />
                              <AppText style={styles.notEligibleTitle}>
                                {t('support.refundNotEligibleTitle')}
                              </AppText>
                            </View>
                            <AppText style={styles.pendingBody}>
                              {t('support.refundNotEligibleBody')}
                            </AppText>
                            <TouchableOpacity
                              style={[styles.primaryButton, styles.primaryButtonInline]}
                              onPress={goToSupportTicket}
                              activeOpacity={0.85}
                            >
                              <Ionicons name="help-buoy-outline" size={18} color="#ffffff" />
                              <AppText style={styles.primaryButtonText}>
                                {t('support.refundOpenSupportTicket')}
                              </AppText>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <>
                            {detail.refundWindowEndsAt && (
                              <AppText style={styles.refundWindowLine}>
                                {t('support.refundEligibleUntilLine', {
                                  date: formatLongDate(detail.refundWindowEndsAt),
                                })}
                              </AppText>
                            )}
                            <AppText style={styles.fieldLabel}>
                              {t('support.refundReasonLabel')}
                            </AppText>
                            <AppTextInput
                              style={styles.reasonInput}
                              placeholder={t('support.refundReasonPlaceholder')}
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
                              style={[
                                styles.submitButton,
                                !canSubmit && styles.buttonDisabled,
                              ]}
                              onPress={handleSendPress}
                              disabled={!canSubmit}
                              activeOpacity={0.85}
                            >
                              <AppText style={styles.submitButtonText}>
                                {submitting
                                  ? t('support.refundSubmittingButton')
                                  : t('support.refundSubmitButton')}
                              </AppText>
                            </TouchableOpacity>
                          </>
                        )}
                      </>
                    ) : null}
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
    backgroundColor: PAGE_BG,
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
    marginBottom: 16,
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
  intro: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  loadingBlock: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: MUTED,
    fontSize: 14,
  },
  errorBlock: {
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    color: '#fecaca',
    fontSize: 14,
    textAlign: 'center',
  },
  errorTextInline: {
    color: '#fecaca',
    fontSize: 13,
    marginTop: 8,
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    backgroundColor: 'rgba(251, 191, 36, 0.06)',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyBody: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ACCENT,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignSelf: 'stretch',
    marginTop: 4,
  },
  primaryButtonInline: {
    marginTop: 12,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.45)',
    marginTop: 4,
  },
  secondaryButtonText: {
    color: ACCENT,
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
  },
  sectionSubtitle: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 18,
  },
  invoiceList: {
    marginTop: 6,
    gap: 8,
  },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD_BG,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  invoiceRowSelected: {
    borderColor: ACCENT,
    backgroundColor: 'rgba(13, 148, 136, 0.10)',
  },
  invoiceIconSquare: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceTextCol: {
    flex: 1,
    minWidth: 0,
  },
  invoiceTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f9fafb',
    fontFamily: 'Outfit-SemiBold',
  },
  invoiceSubDate: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  invoiceAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f3f4f6',
  },
  pendingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  pendingPillText: {
    color: WARN,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  detailLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  pendingCard: {
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    borderRadius: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    padding: 14,
    gap: 6,
    marginTop: 6,
  },
  pendingCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingTitle: {
    color: WARN,
    fontSize: 14,
    fontWeight: '700',
  },
  pendingBody: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    lineHeight: 18,
  },
  notEligibleCard: {
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    padding: 14,
    gap: 8,
    marginTop: 6,
  },
  notEligibleTitle: {
    color: '#fca5a5',
    fontSize: 14,
    fontWeight: '700',
  },
  refundWindowLine: {
    color: ACCENT,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  fieldLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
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
    marginTop: 6,
  },
  submitButton: {
    marginTop: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitButtonText: {
    color: WARN,
    fontSize: 15,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
