// Export all API modules from a single entry point
export { AuthApi, authApi } from './authApi';
export type { ApiError, AuthResponse, LoginRequest, SignupRequest, User } from './authApi';

export { MeetingApi, meetingApi } from './meetingApi';
export type { MeetingExplainRequest, MeetingFactCheckRequest, MeetingSuggestionRequest } from './meetingApi';

export { WebSocketApi, websocketApi } from './websocketApi';
export type { WebSocketConfig, WebSocketMessage } from './websocketApi';

export { getManageAccountMagicLink, isSubscriptionStatusActive, subscriptionApi } from './subscriptionApi';
export type {
  BillingInvoice,
  PremiumAccessResponse,
  SubscriptionAuthLinkResponse,
  SubscriptionDetailsResponse,
} from './subscriptionApi';

export { personalityTestApi, syncModusApi } from './personalityApi';
export type { BRSQuestion, BRSResult, BRSSubmitRequest, PersonalityProfile, SSVSQuestion, SSVSResult, SSVSSubmitRequest, SyncProfileResponse, TIPIQuestion, TIPIResult, TIPIScore, TIPISubmitRequest } from './personalityApi';

export { supportApi } from './supportApi';
export type {
  CreateSupportTicketPayload,
  CreateSupportTicketResponse,
  GetSupportTicketsParams,
  ListSupportTicketsResponse,
  SupportTicket
} from './supportApi';

