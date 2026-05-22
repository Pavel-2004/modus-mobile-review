/**
 * Summary Prompts API – GET /api/summary-prompts
 * Returns system and user prompts for meeting summary format selection.
 */

import { authApi } from './authApi';

export type SummaryPromptCategory = 'meeting_summary' | 'enhanced_notes';

export interface SummaryPrompt {
  _id: string;
  name: string;
  prompt: string;
  icon: string;
  user: string | null;
  isSystem: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
  /** Present when API returns catalog metadata (system prompts). */
  promptCategory?: SummaryPromptCategory;
  description?: string;
}

export interface ListSummaryPromptsResponse {
  message: string;
  prompts: SummaryPrompt[];
}

function normalizePrompt(p: unknown): SummaryPrompt | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const id = (o._id ?? o.id) as string | undefined;
  const name = (o.name ?? o.title) as string | undefined;
  if (!id || !name) return null;
  const rawCat = (o.promptCategory ?? o.prompt_category) as string | undefined;
  const promptCategory: SummaryPromptCategory | undefined =
    rawCat === 'meeting_summary' || rawCat === 'enhanced_notes' ? rawCat : undefined;
  return {
    _id: id,
    name,
    prompt: (o.prompt as string) ?? '',
    icon: (o.icon as string) ?? 'file-text',
    user: (o.user as string | null) ?? null,
    isSystem: (o.isSystem as boolean) ?? false,
    sortOrder: (o.sortOrder as number) ?? 0,
    promptCategory,
    description: typeof o.description === 'string' ? o.description : undefined,
  };
}

export const summaryPromptsApi = {
  async list(): Promise<SummaryPrompt[]> {
    try {
      const res = await authApi.authenticatedFetch(`${authApi.getBaseUrl()}/api/summary-prompts`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn('Summary prompts API error:', res.status, err);
        return [];
      }
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) {
        const out = data.map(normalizePrompt).filter((p): p is SummaryPrompt => p !== null);
        return out.sort((a, b) => a.sortOrder - b.sortOrder);
      }
      if (data && typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        const arr = obj.prompts ?? obj.data ?? obj.results ?? obj.items ?? obj.summaryPrompts;
        const list = Array.isArray(arr) ? arr : [];
        const out = list.map(normalizePrompt).filter((p): p is SummaryPrompt => p !== null);
        return out.sort((a, b) => a.sortOrder - b.sortOrder);
      }
      return [];
    } catch (e) {
      console.warn('Summary prompts API failed:', e);
      return [];
    }
  },
};
