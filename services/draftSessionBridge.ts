/**
 * Home tab registers a handler so draft delete (e.g. from Past Sessions) can
 * end the paused/active recording session first when the draft id matches.
 */
export type DraftSessionEndIfMatchFn = (draftId: string) => Promise<void>;

let handler: DraftSessionEndIfMatchFn | null = null;

export function registerDraftSessionEndIfMatch(fn: DraftSessionEndIfMatchFn | null): void {
  handler = fn;
}

export async function endActiveSessionIfSameDraftId(draftId: string): Promise<void> {
  if (!draftId || !handler) return;
  await handler(draftId);
}
