import type { User } from './authApi';
import { authApi } from './authApi';

export interface PremiumAccessResponse {
  success: boolean;
  /** True if trialing, active premium subscription, or lifetimeAccess */
  hasAccess: boolean;
  reason?: string;
  /** From user document — promo users always get hasAccess true */
  lifetimeAccess?: boolean;
  /** Subscription/trial active (may be false for lifetime users with no Stripe sub) */
  isActive?: boolean;
  isTrialing?: boolean;
  trialEnd?: string | null;
  /** Same meaning as trialEnd; prefer when API sends this field */
  trialEndsAt?: string | null;
  /** Billing UI flags (from GET premium-access, status, start-free-trial) */
  canStartFreeTrial?: boolean;
  canSubscribeCheckout?: boolean;
  isOnFreeTrial?: boolean;
  isPaidSubscription?: boolean;
  billingState?: BillingState;
  subscription?: {
    planType: string;
    currentPeriodEnd: string | number;
    cancelAtPeriodEnd: boolean;
  } | null;
}

export type BillingState =
  | 'free_trial'
  | 'paid'
  | 'inactive'
  | 'no_subscription'
  | 'lifetime';

export interface SubscriptionStatusResponse {
  success: boolean;
  hasSubscription?: boolean;
  isActive?: boolean;
  lifetimeAccess?: boolean;
  isOnFreeTrial: boolean;
  isPaidSubscription: boolean;
  billingState: BillingState;
  trialEndsAt?: string | null;
  canStartFreeTrial?: boolean;
  canSubscribeCheckout?: boolean;
}

/** Shapes premium gate UI (modal, settings). */
export type PremiumBillingUiFlags = Pick<
  PremiumAccessResponse,
  'canStartFreeTrial' | 'canSubscribeCheckout'
>;

export type PremiumGatePresentation = 'trial' | 'manage' | 'both';

/**
 * Prefer free-trial CTA when the server allows it; otherwise manage account.
 * When both flags are absent (older API), show both actions (trial first).
 */
export function derivePremiumGatePresentation(flags: PremiumBillingUiFlags): PremiumGatePresentation {
  const t = flags.canStartFreeTrial;
  const c = flags.canSubscribeCheckout;
  if (t === true) return 'trial';
  if (c === true) return 'manage';
  if (t === undefined && c === undefined) return 'both';
  return 'manage';
}

/** POST /api/subscription/start-free-trial */
export interface StartFreeTrialResponse {
  success: boolean;
  message?: string;
  subscription?: unknown;
  canStartFreeTrial?: boolean;
  canSubscribeCheckout?: boolean;
  isOnFreeTrial?: boolean;
  user?: User;
  token?: string;
  expiresIn?: string;
}

export interface StripeSubscriptionItem {
  priceId: string;
  unitAmount: number;
  currency: string;
  interval: string;
}

export interface SubscriptionDetailsResponse {
  success: boolean;
  hasSubscription: boolean;
  isActive?: boolean;
  lifetimeAccess?: boolean;
  isOnFreeTrial?: boolean;
  trialEndsAt?: string | null;
  trialDaysLeft?: number | null;
  isPaidSubscription?: boolean;
  billingState?: BillingState;
  canStartFreeTrial?: boolean;
  canSubscribeCheckout?: boolean;
  subscription?: {
    id: string;
    status: string;
    planType: string;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    currentPeriodStart?: string;
    currentPeriodEnd?: string;
    cancelAtPeriodEnd?: boolean;
    canceledAt?: string | null;
    trialStart?: string | null;
    trialEnd?: string | null;
  };
  stripeSubscription?: {
    id: string;
    status: string;
    cancelAtPeriodEnd: boolean;
    currentPeriodStart?: string;
    currentPeriodEnd?: string;
    canceledAt?: string | null;
    items?: StripeSubscriptionItem[];
  };
  source?: string;
}

export interface BillingInvoice {
  id: string;
  number?: string | null;
  status: string;
  currency: string;
  amountDue: number;
  amountPaid: number;
  total: number;
  subtotal: number;
  periodStart?: string | null;
  periodEnd?: string | null;
  createdAt?: string | null;
  paidAt?: string | null;
  invoicePdfUrl?: string | null;
  hostedInvoiceUrl?: string | null;
  refundEligible: boolean;
  refundWindowEndsAt?: string | null;
  isFake?: boolean;
  /**
   * Optional pending-refund flags emitted by the backend. Names vary across
   * API revisions, so {@link invoiceRefundRequestPending} normalises the
   * detection logic. Mirrors the desktop client.
   */
  refundRequestPending?: boolean;
  refundPending?: boolean;
  hasPendingRefundRequest?: boolean;
  refundRequestStatus?: string | null;
  refundRequestedAt?: string | null;
  refundRequestSubmittedAt?: string | null;
}

/** 14 days, matching the server-side refund window used by desktop. */
export const REFUND_RECENT_MS = 14 * 24 * 60 * 60 * 1000;

interface NormalizedInvoicesResponse {
  invoices: BillingInvoice[];
  source: string | null;
}

/**
 * Accepts the various shapes the invoices endpoint may return:
 * `{ invoices }`, `{ data }`, or `{ items }`. Mirrors desktop so both
 * clients tolerate the same backend variations.
 */
export function normalizeInvoicesFromResponse(data: unknown): NormalizedInvoicesResponse {
  if (!data || typeof data !== 'object') return { invoices: [], source: null };
  const obj = data as Record<string, unknown>;
  const raw = Array.isArray(obj.invoices)
    ? obj.invoices
    : Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.items)
        ? obj.items
        : [];
  const source = typeof obj.source === 'string' ? obj.source : null;
  return { invoices: raw as BillingInvoice[], source };
}

/**
 * Detail endpoint may return either the invoice as the top-level object
 * (`{ id, ... }`) or wrapped under `{ invoice: { id, ... } }`. Returns
 * `null` when neither shape is recognisable.
 */
export function parseInvoiceDetailPayload(data: unknown): BillingInvoice | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  const wrapped = obj.invoice;
  if (
    wrapped &&
    typeof wrapped === 'object' &&
    (wrapped as { id?: unknown }).id != null
  ) {
    return wrapped as BillingInvoice;
  }
  if (obj.id != null) return obj as unknown as BillingInvoice;
  return null;
}

/**
 * Tolerant check for "this invoice already has a refund request submitted".
 * Different backend revisions use different field names; keep this in sync
 * with the desktop client so UX stays consistent.
 */
export function invoiceRefundRequestPending(inv: Partial<BillingInvoice> | null | undefined): boolean {
  if (!inv || typeof inv !== 'object') return false;
  if (
    inv.refundRequestPending === true ||
    inv.refundPending === true ||
    inv.hasPendingRefundRequest === true
  ) {
    return true;
  }
  const st = inv.refundRequestStatus;
  if (typeof st === 'string') {
    const s = st.toLowerCase();
    if (['pending', 'submitted', 'open', 'processing'].includes(s)) return true;
  }
  if (inv.refundRequestedAt != null && inv.refundRequestedAt !== '') return true;
  if (inv.refundRequestSubmittedAt != null && inv.refundRequestSubmittedAt !== '') return true;
  return false;
}

/**
 * Returns only paid invoices whose `paidAt`/`createdAt` falls within the
 * last 14 days. Used by any "recent payments" picker (e.g. the support
 * "request refund" flow on desktop). Pure client-side filter — not a
 * separate endpoint.
 */
export function filterPaidInvoicesLastTwoWeeks(
  invoices: BillingInvoice[] | null | undefined,
  nowMs: number = Date.now()
): BillingInvoice[] {
  const cutoff = nowMs - REFUND_RECENT_MS;
  return (invoices || []).filter((inv) => {
    const status = (inv.status || '').toLowerCase();
    if (status !== 'paid') return false;
    const raw = inv.paidAt || inv.createdAt;
    if (!raw) return false;
    const t = new Date(raw).getTime();
    if (Number.isNaN(t)) return false;
    return t >= cutoff;
  });
}

/**
 * Thrown by {@link SubscriptionApi.requestRefund} when the backend rejects
 * the refund request. Carries the optional `refundWindowEndsAt` so the UI
 * can append "the window ends on …" to the user-facing error message,
 * matching the desktop behavior.
 */
export class RefundRequestError extends Error {
  refundWindowEndsAt?: string | null;
  constructor(message: string, refundWindowEndsAt?: string | null) {
    super(message);
    this.name = 'RefundRequestError';
    this.refundWindowEndsAt = refundWindowEndsAt ?? null;
  }
}

function baseUrl(): string {
  return authApi.getBaseUrl();
}

export interface SubscriptionAuthLinkResponse {
  success: boolean;
  authUrl?: string;
  magicLink?: string;
  webMagicLink?: string;
  appMagicLink?: string | null;
  expiresIn?: number;
}

function pickString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function pickManageAccountMagicLink(data: Record<string, unknown>): string | null {
  return (
    pickString(data.appMagicLink) ??
    pickString(data.webMagicLink) ??
    pickString(data.magicLink) ??
    pickString(data.authUrl)
  );
}

/** Best-effort message from JSON error bodies (Express, Stripe proxies, etc.). */
function extractManageAccountLinkErrorMessage(
  data: Record<string, unknown>,
  response: Response,
  rawBody: string
): string {
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim() : undefined;

  const fromMessage = str(data.message);
  if (fromMessage) return fromMessage;

  if (typeof data.error === 'string') {
    const e = str(data.error);
    if (e) return e;
  }
  if (data.error && typeof data.error === 'object' && data.error !== null) {
    const nested = str((data.error as { message?: unknown }).message);
    if (nested) return nested;
  }

  const detail = str(data.detail);
  if (detail) return detail;

  const desc = str(data.description) ?? str(data.reason);
  if (desc) return desc;

  if (Array.isArray(data.errors) && data.errors.length > 0) {
    const first = data.errors[0];
    const line =
      typeof first === 'string'
        ? first
        : first && typeof first === 'object' && 'message' in first
          ? str((first as { message?: unknown }).message)
          : undefined;
    if (line) return line;
  }

  const trimmed = rawBody.trim();
  if (trimmed && Object.keys(data).length === 0) {
    return trimmed.length > 600 ? `${trimmed.slice(0, 600)}…` : trimmed;
  }

  if (!response.ok) {
    const statusPart = `HTTP ${response.status}`;
    const textPart = response.statusText ? ` ${response.statusText}` : '';
    return `${statusPart}${textPart}`.trim();
  }

  return 'Failed to open manage account';
}

/**
 * Short-lived account-management magic links from POST /api/subscription/auth-link.
 * App deep-link (`appMagicLink`) is preferred when available; web link is fallback.
 */
export async function getManageAccountMagicLink(): Promise<string> {
  const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/auth-link`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const rawBody = await response.text();
  let data: Record<string, unknown> = {};
  if (rawBody) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      /* non-JSON body */
    }
  }
  const url = pickManageAccountMagicLink(data);
  const ok =
    response.ok &&
    url &&
    (data.success === true || data.success === undefined);
  if (!ok) {
    throw new Error(extractManageAccountLinkErrorMessage(data, response, rawBody));
  }
  return url;
}

export function isSubscriptionStatusActive(status: string | undefined): boolean {
  if (!status) return false;
  const s = status.toLowerCase();
  return s === 'active' || s === 'trialing';
}

class SubscriptionApi {
  async getSubscriptionStatus(): Promise<SubscriptionStatusResponse> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `HTTP error! status: ${response.status}`);
    }
    return data as SubscriptionStatusResponse;
  }

  async checkPremiumAccess(): Promise<PremiumAccessResponse> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/premium-access`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `HTTP error! status: ${response.status}`);
    }
    return data as PremiumAccessResponse;
  }

  /**
   * Creates Stripe customer + trial when canStartFreeTrial (no subscription row).
   * Pair with SIGNUP_AUTO_STRIPE_TRIAL=false if trials start only from this action.
   */
  async startFreeTrial(): Promise<StartFreeTrialResponse> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/start-free-trial`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `Could not start free trial (${response.status})`);
    }
    const user = data.user as User | undefined;
    if (user?.id) {
      await authApi.persistAuthSession(user, data.token, data.expiresIn);
    }
    return data as StartFreeTrialResponse;
  }

  async getSubscription(): Promise<SubscriptionDetailsResponse> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription`, {
      method: 'GET',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `Failed to load subscription (${response.status})`);
    }
    return data as SubscriptionDetailsResponse;
  }

  async cancelSubscription(cancelAtPeriodEnd: boolean = true): Promise<{ success: boolean; message?: string }> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/cancel`, {
      method: 'POST',
      body: JSON.stringify({ cancelAtPeriodEnd }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `Could not cancel subscription (${response.status})`);
    }
    return data as { success: boolean; message?: string };
  }

  async getInvoices(): Promise<{ invoices: BillingInvoice[]; source: string | null }> {
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/invoices`, {
      method: 'GET',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `Failed to load invoices (${response.status})`);
    }
    return normalizeInvoicesFromResponse(data);
  }

  async getInvoice(invoiceId: string): Promise<BillingInvoice> {
    const response = await authApi.authenticatedFetch(
      `${baseUrl()}/api/subscription/invoices/${encodeURIComponent(invoiceId)}`,
      { method: 'GET' }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || `Failed to load invoice (${response.status})`);
    }
    const inv = parseInvoiceDetailPayload(data);
    if (!inv) {
      throw new Error('Invalid invoice response');
    }
    return inv;
  }

  async downloadInvoice(invoiceId: string): Promise<ArrayBuffer> {
    const response = await authApi.authenticatedFetch(
      `${baseUrl()}/api/subscription/invoices/${encodeURIComponent(invoiceId)}/download`,
      { method: 'GET' }
    );
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err?.message || `Download failed (${response.status})`);
    }
    return response.arrayBuffer();
  }

  /**
   * Lifetime promo (e.g. modus10) after trial/subscription inactive.
   * POST /api/subscription/redeem-promo
   */
  async redeemLifetimePromo(promoCode: string): Promise<User> {
    const trimmed = promoCode.trim();
    if (!trimmed) {
      throw new Error('Enter a promo code');
    }
    const response = await authApi.authenticatedFetch(`${baseUrl()}/api/subscription/redeem-promo`, {
      method: 'POST',
      body: JSON.stringify({ promoCode: trimmed }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || 'Could not apply promo code');
    }
    const user = data.user as User | undefined;
    if (!user?.id) {
      throw new Error('Invalid server response');
    }
    const token =
      typeof data.token === 'string' && data.token.length > 0 ? data.token : await authApi.getToken();
    if (!token) {
      throw new Error('Not authenticated');
    }
    await authApi.persistAuthSession(user, token, data.expiresIn);
    return user;
  }

  /**
   * POST /api/subscription/invoices/{invoiceId}/refund-request
   *
   * Body matches desktop: empty `{}` when no reason, `{ reason }` when the
   * user provided one. Considered successful only when both the HTTP
   * status is OK **and** `data.success === true`. Otherwise throws
   * {@link RefundRequestError}, carrying `refundWindowEndsAt` if the
   * server returned it (so callers can render "the window ends on …").
   */
  async requestRefund(
    invoiceId: string,
    reason?: string
  ): Promise<{ success: true; message?: string }> {
    const response = await authApi.authenticatedFetch(
      `${baseUrl()}/api/subscription/invoices/${encodeURIComponent(invoiceId)}/refund-request`,
      {
        method: 'POST',
        body: JSON.stringify(reason?.trim() ? { reason: reason.trim() } : {}),
      }
    );
    const data = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      refundWindowEndsAt?: string | null;
    };
    if (response.ok && data.success === true) {
      return { success: true, message: data.message };
    }
    const fallback = `Refund request failed (${response.status})`;
    throw new RefundRequestError(data.message || fallback, data.refundWindowEndsAt ?? null);
  }
}

export const subscriptionApi = new SubscriptionApi();
