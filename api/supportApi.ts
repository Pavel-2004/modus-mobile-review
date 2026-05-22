import { authApi } from './authApi';

const MODUS_API_BASE = `${authApi.getBaseUrl()}/api`;

/**
 * POST /api/support/tickets
 *
 * Backend contract – request body (JSON) and auth:
 * - Authorization: Bearer <authToken> (required)
 * - category (string, optional): 'Billing' | 'Account' | 'Transcription' | 'Smart Summary'
 * - subject (string, required): ticket subject
 * - message (string, required): ticket message/description
 * - userEmail (string, optional): user email from auth (sent when available)
 *
 * Backend should return JSON, e.g. { ticketId: '#12345' } so the UI can show the ticket id.
 */

export interface CreateSupportTicketPayload {
  category?: string;
  subject: string;
  message: string;
}

export interface CreateSupportTicketResponse {
  ticketId?: string;
  [key: string]: unknown;
}

/** Ticket from GET /api/support/tickets */
export interface SupportTicket {
  id: string;
  ticketId: string;
  category: string | null;
  subject: string;
  message: string;
  userEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListSupportTicketsResponse {
  tickets: SupportTicket[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  has_next: boolean;
}

/**
 * Create a support ticket.
 *
 * @param payload - category, subject, message
 * @returns Backend response (e.g. { ticketId: '#12345' })
 */
export async function createSupportTicket({
  category,
  subject,
  message,
}: CreateSupportTicketPayload): Promise<CreateSupportTicketResponse> {
  const token = await authApi.getToken();
  if (!token) {
    throw new Error('No authentication token found');
  }

  const user = await authApi.getCurrentUser();
  const body = {
    category: category || undefined,
    subject: (subject || '').trim() || undefined,
    message: (message || '').trim() || undefined,
    ...(user?.email && { userEmail: user.email }),
  };

  const response = await authApi.authenticatedFetch(`${MODUS_API_BASE}/support/tickets`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { message?: string }).message || `Support ticket failed: ${response.status}`
    );
  }

  return response.json();
}

export interface GetSupportTicketsParams {
  page?: number;
  limit?: number;
}

/**
 * List support tickets for the authenticated user.
 *
 * @param params - page (default 1), limit (default 20, max 100)
 * @returns Paginated list of tickets
 */
export async function getSupportTickets(
  params: GetSupportTicketsParams = {}
): Promise<ListSupportTicketsResponse> {
  const { page = 1, limit = 20 } = params;
  const query = new URLSearchParams({
    page: String(page),
    limit: String(Math.min(limit, 100)),
  });

  const response = await authApi.authenticatedFetch(
    `${MODUS_API_BASE}/support/tickets?${query}`
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { message?: string }).message || `Failed to load tickets: ${response.status}`
    );
  }

  return response.json();
}

export const supportApi = {
  createSupportTicket,
  getSupportTickets,
};
