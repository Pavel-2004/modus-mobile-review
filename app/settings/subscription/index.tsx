import {
  derivePremiumGatePresentation,
  getSubscriptionAuthLink,
  invoiceRefundRequestPending,
  isSubscriptionStatusActive,
  subscriptionApi,
  type BillingInvoice,
  type PremiumBillingUiFlags,
  type SubscriptionDetailsResponse,
  type SubscriptionBillingInterval,
} from '@/api/subscriptionApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT = '#0D9488';
const PAGE_BG = '#0A0A0A';
const CARD_BG = '#1C1C1C';
const MUTED = '#9ca3af';

function formatMoneyDisplay(cents: number, currency: string): string {
  const amount = (cents ?? 0) / 100;
  const cur = (currency || 'usd').toLowerCase();
  if (cur === 'usd') {
    return `$${amount.toFixed(2)}`;
  }
  return `${cur.toUpperCase()} ${amount.toFixed(2)}`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatMonthYear(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary);
}

export default function SubscriptionSettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionDetailsResponse | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [openingCheckout, setOpeningCheckout] = useState(false);
  const [startingTrial, setStartingTrial] = useState(false);
  const [billingGate, setBillingGate] = useState<PremiumBillingUiFlags>({});
  const [canceling, setCanceling] = useState(false);
  const [showAllInvoices, setShowAllInvoices] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const refetchAll = useCallback(async (opts?: { onError?: (msg: string) => void }) => {
    try {
      const sub = await subscriptionApi.getSubscription();
      setSubscription(sub);
    } catch (e) {
      setSubscription(null);
      const msg = e instanceof Error ? e.message : t('subscription.failedToLoadSubscription');
      opts?.onError?.(msg);
    }
    try {
      const inv = await subscriptionApi.getInvoices();
      setInvoices(inv.invoices);
    } catch (e) {
      setInvoices([]);
      const msg = e instanceof Error ? e.message : t('subscription.failedToLoadInvoices');
      opts?.onError?.(msg);
    }
    try {
      const pa = await subscriptionApi.checkPremiumAccess();
      setBillingGate({
        canStartFreeTrial: pa.canStartFreeTrial,
        canSubscribeCheckout: pa.canSubscribeCheckout,
      });
    } catch {
      setBillingGate({});
    }
  }, [t]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetchAll({
        onError: (msg) => showAppAlert(t('subscription.couldNotRefresh'), msg),
      });
    } finally {
      setRefreshing(false);
    }
  }, [refetchAll, t]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await refetchAll();
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [refetchAll])
  );

  const handleBack = () => router.back();

  const openCheckout = async (interval: SubscriptionBillingInterval = 'month') => {
    try {
      setOpeningCheckout(true);
      await WebBrowser.warmUpAsync();
      const authUrl = await getSubscriptionAuthLink(interval);
      const result = await WebBrowser.openBrowserAsync(authUrl);
      if (result.type !== 'opened') {
        showAppAlert(
          t('subscription.openInBrowser'),
          t('alerts.openBrowserFallbackBody'),
          [
            { text: t('alerts.openLink'), onPress: () => Linking.openURL(authUrl).catch(() => {}) },
            { text: t('common.cancel'), style: 'cancel' },
          ]
        );
      }
    } catch (error) {
      console.error('Subscription checkout:', error);
      showAppAlert(
        t('common.error'),
        error instanceof Error ? error.message : t('subscription.couldNotOpenCheckout')
      );
    } finally {
      setOpeningCheckout(false);
      try {
        await WebBrowser.coolDownAsync();
      } catch {
        /* ignore */
      }
    }
  };

  const startTrialFromSettings = async () => {
    try {
      setStartingTrial(true);
      await subscriptionApi.startFreeTrial();
      showAppAlert(t('premium.freeTrialActive'), t('premium.premiumFeaturesUnlocked'));
      await refetchAll();
    } catch (error) {
      console.error('Start free trial:', error);
      showAppAlert(
        t('common.error'),
        error instanceof Error ? error.message : t('subscription.couldNotStartTrialShort')
      );
    } finally {
      setStartingTrial(false);
    }
  };

  const handleCancelSubscription = () => {
    const sub = subscription?.subscription;
    const end = formatDate(sub?.currentPeriodEnd);
    showAppAlert(
      t('subscription.cancelSubscriptionTitle'),
      t('subscription.cancelSubscriptionBody', { date: end }),
      [
        { text: t('subscription.keepSubscription'), style: 'cancel' },
        {
          text: t('subscription.cancelAtPeriodEnd'),
          style: 'destructive',
          onPress: async () => {
            try {
              setCanceling(true);
              await subscriptionApi.cancelSubscription(true);
              showAppAlert(t('subscription.scheduledCancellationTitle'), t('subscription.scheduledCancellationBody'));
              await refetchAll();
            } catch (e) {
              showAppAlert(
                t('common.error'),
                e instanceof Error ? e.message : t('subscription.couldNotCancelSubscription')
              );
            } finally {
              setCanceling(false);
            }
          },
        },
      ]
    );
  };

  const quickDownload = async (inv: BillingInvoice) => {
    try {
      setDownloadingId(inv.id);
      const buf = await subscriptionApi.downloadInvoice(inv.id);
      const dir = FileSystem.cacheDirectory;
      if (!dir) {
        showAppAlert(t('subscription.download'), t('subscription.fileStorageUnavailable'));
        return;
      }
      const safeName = inv.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `${dir}invoice_${safeName}.pdf`;
      const base64 = arrayBufferToBase64(buf);
      await FileSystem.writeAsStringAsync(path, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      try {
        await Share.share({
          url: path,
          message: t('subscription.invoiceShareLabel', { number: inv.number || inv.id }),
        });
      } catch {
        showAppAlert(t('subscription.savedInvoice'), t('subscription.pdfSavedToCache'));
      }
    } catch (e) {
      showAppAlert(t('subscription.download'), e instanceof Error ? e.message : t('subscription.downloadFailed'));
    } finally {
      setDownloadingId(null);
    }
  };

  const subDoc = subscription?.subscription;
  const stripeLive = subscription?.stripeSubscription;
  const status = stripeLive?.status ?? subDoc?.status;
  const isOnFreeTrial = subscription?.isOnFreeTrial === true || subscription?.billingState === 'free_trial';
  const isPaidSubscription =
    subscription?.isPaidSubscription === true || subscription?.billingState === 'paid';
  const trialDaysLeft =
    typeof subscription?.trialDaysLeft === 'number' ? Math.max(0, subscription.trialDaysLeft) : null;
  const showTrialDaysLeft = isOnFreeTrial && !isPaidSubscription && trialDaysLeft != null;
  const cancelPending = Boolean(subDoc?.cancelAtPeriodEnd);
  const liveActive = Boolean(
    subscription?.hasSubscription && subDoc && isSubscriptionStatusActive(status)
  );
  const showCancel = liveActive && !cancelPending;
  const showUpgrade = !liveActive;
  const gatePresentation = derivePremiumGatePresentation(billingGate);
  const heroBusy = openingCheckout || startingTrial;

  const primaryItem = stripeLive?.items?.[0];
  const planTitle = useMemo(() => {
    if (!subscription?.hasSubscription && !liveActive) {
      return t('subscription.noActivePlan');
    }
    const raw = (subDoc?.planType || '').replace(/_/g, ' ').trim();
    if (!raw) {
      return primaryItem ? t('subscription.subscriptionFallbackName') : t('subscription.yourPlanFallback');
    }
    const titled = raw
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    return /plan$/i.test(titled) ? titled : t('subscription.planNameFormatted', { name: titled });
  }, [subscription?.hasSubscription, liveActive, subDoc?.planType, primaryItem, t]);

  const priceLine =
    primaryItem != null
      ? `${formatMoneyDisplay(primaryItem.unitAmount, primaryItem.currency)} /${primaryItem.interval === 'year' ? 'yr' : 'mo'}`
      : null;

  const statusStripeBadge = useMemo(() => {
    const s = (status || '').toLowerCase();
    if (s === 'active') return { label: t('subscription.active'), tone: 'active' as const };
    if (s === 'trialing') return { label: t('subscription.trial'), tone: 'active' as const };
    if (s === 'past_due' || s === 'unpaid') return { label: t('subscription.attention'), tone: 'warn' as const };
    if (s === 'canceled' || s === 'cancelled') return { label: t('subscription.ended'), tone: 'muted' as const };
    const rawStatus = status ? status.replace(/_/g, ' ') : '—';
    return { label: t('subscription.statusRaw', { status: rawStatus }), tone: 'muted' as const };
  }, [status, t]);

  const badgeInfo = cancelPending
    ? { label: t('subscription.cancellingBadge'), tone: 'warn' as const }
    : statusStripeBadge;

  const INVOICE_PREVIEW = 4;
  const hasMoreInvoices = invoices.length > INVOICE_PREVIEW;
  const visibleInvoices =
    showAllInvoices || !hasMoreInvoices ? invoices : invoices.slice(0, INVOICE_PREVIEW);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />
        }
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity onPress={handleBack} style={styles.backButton} hitSlop={12}>
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
            </TouchableOpacity>
            <AppText style={styles.headerTitle} includeFontPadding={false}>
              {t('subscription.subscriptionScreenTitle')}
            </AppText>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={ACCENT} style={styles.loader} />
          ) : (
            <>
              {/* Hero plan card */}
              <LinearGradient
                colors={['#134e4a', '#0f766e', '#0d5c55']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroCard}
              >
                <View style={styles.heroTopRow}>
                  <AppText style={styles.heroPlanName} numberOfLines={2}>
                    {planTitle}
                  </AppText>
                  {subscription?.hasSubscription && subDoc ? (
                    <View
                      style={[
                        styles.statusBadge,
                        badgeInfo.tone === 'active' && styles.statusBadgeActive,
                        badgeInfo.tone === 'warn' && styles.statusBadgeWarn,
                        badgeInfo.tone === 'muted' && styles.statusBadgeMuted,
                      ]}
                    >
                      {badgeInfo.tone === 'active' && <View style={styles.statusDot} />}
                      <AppText
                        style={[
                          styles.statusBadgeText,
                          badgeInfo.tone === 'active' && styles.statusBadgeTextOnGreen,
                        ]}
                      >
                        {badgeInfo.label}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                <View style={styles.heroMidRow}>
                  <View style={styles.heroPriceBlock}>
                    {priceLine ? (
                      <AppText style={styles.heroPrice}>{priceLine}</AppText>
                    ) : (
                      <AppText style={styles.heroPriceMuted}>
                        {showUpgrade ? t('subscription.subscribeToUnlockPremium') : '—'}
                      </AppText>
                    )}
                  </View>
                  <View style={styles.heroMedalWrap} pointerEvents="none">
                    <Ionicons name="ribbon" size={72} color="rgba(255,255,255,0.12)" />
                  </View>
                </View>

                {cancelPending && subDoc && (
                  <AppText style={styles.heroFootnote}>
                    {t('subscription.accessUntil', { date: formatDate(subDoc.currentPeriodEnd) })}
                  </AppText>
                )}

                {showTrialDaysLeft && (
                  <AppText style={styles.heroFootnote}>
                    {trialDaysLeft === 1
                      ? t('subscription.trialDaysLeftSingular', { days: trialDaysLeft })
                      : t('subscription.trialDaysLeftPlural', { days: trialDaysLeft })}
                  </AppText>
                )}

                {showCancel && (
                  <TouchableOpacity
                    onPress={handleCancelSubscription}
                    disabled={canceling}
                    style={styles.cancelLinkWrap}
                    activeOpacity={0.7}
                  >
                    <AppText style={styles.cancelLink}>
                      {canceling ? t('subscription.updatingEllipsis') : t('subscription.cancelSubscription')}
                    </AppText>
                  </TouchableOpacity>
                )}

                {showUpgrade && gatePresentation === 'trial' && (
                  <TouchableOpacity
                    style={[styles.heroUpgradeBtn, heroBusy && styles.buttonDisabled]}
                    onPress={() => void startTrialFromSettings()}
                    disabled={heroBusy}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="sparkles" size={18} color="#0f766e" />
                    <AppText style={styles.heroUpgradeBtnText}>
                      {startingTrial ? t('subscription.startingEllipsis') : t('premium.activateFreeTrial')}
                    </AppText>
                  </TouchableOpacity>
                )}

                {showUpgrade && gatePresentation === 'subscribe' && (
                  <>
                    {openingCheckout ? (
                      <View style={[styles.heroUpgradeBtn, styles.heroCheckoutLoading]}>
                        <ActivityIndicator size="small" color="#0f766e" />
                        <AppText style={styles.heroUpgradeBtnText}>{t('subscription.openingCheckoutEllipsis')}</AppText>
                      </View>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={[styles.heroUpgradeBtn, heroBusy && styles.buttonDisabled]}
                          onPress={() => void openCheckout('month')}
                          disabled={heroBusy}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="open-outline" size={18} color="#0f766e" />
                          <AppText style={styles.heroUpgradeBtnText}>{t('subscription.subscribeMonthly')}</AppText>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.heroUpgradeBtn,
                            styles.heroUpgradeBtnStacked,
                            heroBusy && styles.buttonDisabled,
                          ]}
                          onPress={() => void openCheckout('year')}
                          disabled={heroBusy}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="calendar-outline" size={18} color="#0f766e" />
                          <AppText style={styles.heroUpgradeBtnText}>{t('subscription.subscribeYearly')}</AppText>
                        </TouchableOpacity>
                      </>
                    )}
                  </>
                )}

                {showUpgrade && gatePresentation === 'both' && (
                  <>
                    <TouchableOpacity
                      style={[styles.heroUpgradeBtn, heroBusy && styles.buttonDisabled]}
                      onPress={() => void startTrialFromSettings()}
                      disabled={heroBusy}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="sparkles" size={18} color="#0f766e" />
                      <AppText style={styles.heroUpgradeBtnText}>
                        {startingTrial ? t('subscription.startingEllipsis') : t('premium.activateFreeTrial')}
                      </AppText>
                    </TouchableOpacity>
                    {openingCheckout ? (
                      <View style={[styles.heroUpgradeBtn, styles.heroUpgradeBtnStacked, styles.heroCheckoutLoading]}>
                        <ActivityIndicator size="small" color="#0f766e" />
                        <AppText style={styles.heroUpgradeBtnText}>{t('subscription.openingCheckoutEllipsis')}</AppText>
                      </View>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={[
                            styles.heroUpgradeBtn,
                            styles.heroUpgradeBtnStacked,
                            heroBusy && styles.buttonDisabled,
                          ]}
                          onPress={() => void openCheckout('month')}
                          disabled={heroBusy}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="open-outline" size={18} color="#0f766e" />
                          <AppText style={styles.heroUpgradeBtnText}>{t('subscription.subscribeMonthly')}</AppText>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.heroUpgradeBtn,
                            styles.heroUpgradeBtnStacked,
                            heroBusy && styles.buttonDisabled,
                          ]}
                          onPress={() => void openCheckout('year')}
                          disabled={heroBusy}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="calendar-outline" size={18} color="#0f766e" />
                          <AppText style={styles.heroUpgradeBtnText}>{t('subscription.subscribeYearly')}</AppText>
                        </TouchableOpacity>
                      </>
                    )}
                  </>
                )}
              </LinearGradient>

              {/* Next bill + Payment */}
              <View style={styles.infoRow}>
                <View style={styles.infoCard}>
                  <AppText style={styles.infoLabel}>{t('subscription.nextBill')}</AppText>
                  <AppText style={styles.infoValue}>
                    {subDoc?.currentPeriodEnd ? formatDate(subDoc.currentPeriodEnd) : '—'}
                  </AppText>
                </View>
                <View style={styles.infoCard}>
                  <AppText style={styles.infoLabel}>{t('subscription.payment')}</AppText>
                  <View style={styles.paymentRow}>
                    <Ionicons name="card-outline" size={20} color={MUTED} />
                    <AppText style={styles.infoValue} numberOfLines={1}>
                      •••• ••••
                    </AppText>
                  </View>
                  <AppText style={styles.paymentHint}>{t('subscription.manageCardInCheckout')}</AppText>
                </View>
              </View>

              {/* Billing history */}
              <View style={styles.billingHeader}>
                <AppText style={styles.billingTitle}>{t('subscription.billingHistory')}</AppText>
                {hasMoreInvoices ? (
                  <TouchableOpacity onPress={() => setShowAllInvoices((v) => !v)} hitSlop={8}>
                    <AppText style={styles.viewAllLink}>
                      {showAllInvoices ? t('subscription.showLess') : t('subscription.viewAll')}
                    </AppText>
                  </TouchableOpacity>
                ) : null}
              </View>

              {invoices.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <AppText style={styles.emptyHistoryText}>{t('subscription.noInvoicesYet')}</AppText>
                </View>
              ) : (
                visibleInvoices.map((inv) => {
                  const paidDate = inv.paidAt || inv.createdAt;
                  const statusUpper = (inv.status || '').toUpperCase();
                  const refundPending = invoiceRefundRequestPending(inv);
                  return (
                    <View key={inv.id} style={styles.invoiceCard}>
                      <TouchableOpacity
                        style={styles.invoiceCardMain}
                        onPress={() =>
                          router.push(`/settings/subscription/${encodeURIComponent(inv.id)}`)
                        }
                        activeOpacity={0.85}
                      >
                        <View style={styles.invoiceIconSquare}>
                          <Ionicons name="document-text-outline" size={22} color={ACCENT} />
                        </View>
                        <View style={styles.invoiceTextCol}>
                          <AppText style={styles.invoiceMonthYear}>{formatMonthYear(paidDate)}</AppText>
                          <AppText style={styles.invoiceSubDate}>{formatShortDate(paidDate)}</AppText>
                          {refundPending && (
                            <View style={styles.refundPendingPill}>
                              <Ionicons name="time-outline" size={11} color="#fbbf24" />
                              <AppText style={styles.refundPendingPillText}>
                                {t('subscription.refundRequestPendingBadge')}
                              </AppText>
                            </View>
                          )}
                        </View>
                        <View style={styles.invoiceRightCol}>
                          <AppText style={styles.invoiceAmount}>
                            {formatMoneyDisplay(inv.total, inv.currency)}
                          </AppText>
                          <View style={styles.paidPill}>
                            <AppText style={styles.paidPillText}>{statusUpper || '—'}</AppText>
                          </View>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.invoiceDownloadBtn}
                        onPress={() => quickDownload(inv)}
                        disabled={downloadingId === inv.id}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        {downloadingId === inv.id ? (
                          <ActivityIndicator size="small" color={ACCENT} />
                        ) : (
                          <Ionicons name="download-outline" size={22} color={MUTED} />
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PAGE_BG,
  },
  scrollView: {
    flex: 1,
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
    marginTop: 48,
  },
  heroCard: {
    borderRadius: 24,
    padding: 22,
    paddingBottom: 20,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  heroPlanName: {
    flex: 1,
    fontSize: 26,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 32,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  statusBadgeActive: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
  },
  statusBadgeWarn: {
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
  },
  statusBadgeMuted: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ade80',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.9)',
    textTransform: 'capitalize',
  },
  statusBadgeTextOnGreen: {
    color: '#dcfce7',
  },
  heroMidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    minHeight: 72,
  },
  heroPriceBlock: {
    flex: 1,
  },
  heroPrice: {
    fontSize: 28,
    lineHeight: 36,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '700',
    color: '#ffffff',
  },
  heroPriceMuted: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 22,
  },
  heroMedalWrap: {
    position: 'absolute',
    right: -8,
    top: -4,
  },
  heroFootnote: {
    marginTop: 8,
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
  },
  cancelLinkWrap: {
    marginTop: 20,
    alignSelf: 'center',
    paddingVertical: 6,
  },
  cancelLink: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.92)',
    textDecorationLine: 'underline',
    textDecorationColor: 'rgba(255,255,255,0.5)',
  },
  heroUpgradeBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    paddingVertical: 14,
    borderRadius: 14,
  },
  heroUpgradeBtnStacked: {
    marginTop: 10,
  },
  heroCheckoutLoading: {
    opacity: 1,
  },
  heroUpgradeBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f766e',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  infoCard: {
    flex: 1,
    backgroundColor: CARD_BG,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: MUTED,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '700',
    color: '#f3f4f6',
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paymentHint: {
    marginTop: 6,
    fontSize: 11,
    color: 'rgba(255,255,255,0.38)',
  },
  billingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  billingTitle: {
    fontSize: 18,
    fontFamily: 'Outfit-SemiBold',
    fontWeight: '700',
    color: '#ffffff',
  },
  viewAllLink: {
    fontSize: 15,
    fontWeight: '600',
    color: ACCENT,
  },
  emptyHistory: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyHistoryText: {
    color: MUTED,
    fontSize: 15,
  },
  invoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD_BG,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  invoiceCardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 8,
    gap: 12,
    minWidth: 0,
  },
  invoiceIconSquare: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(13, 148, 136, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceTextCol: {
    flex: 1,
    minWidth: 0,
  },
  invoiceMonthYear: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f9fafb',
    fontFamily: 'Outfit-SemiBold',
  },
  invoiceSubDate: {
    fontSize: 13,
    color: MUTED,
    marginTop: 3,
  },
  refundPendingPill: {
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
  refundPendingPillText: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  invoiceRightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  invoiceAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f3f4f6',
  },
  paidPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  paidPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
    letterSpacing: 0.3,
  },
  invoiceDownloadBtn: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.06)',
  },
});
