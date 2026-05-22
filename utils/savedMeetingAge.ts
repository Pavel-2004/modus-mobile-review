/** Max age (in full 24h periods) for an unsaved draft to appear on Home / Past main list — matches desktop. */
export const MAIN_LIST_UNSAVED_MAX_AGE_DAYS = 2;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function rootCreatedAtMs(createdAt: string | Date | undefined | null): number | null {
  if (createdAt == null || createdAt === '') return null;
  const t = createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * True iff root `createdAt` is strictly older than `days` × 24h (wall clock), same rule as desktop
 * `isCreatedAtOlderThanDays` / savedMeetingAge.
 */
export function isCreatedAtOlderThanDays(
  createdAt: string | Date | undefined | null,
  days: number
): boolean {
  const t = rootCreatedAtMs(createdAt);
  if (t == null) return false;
  return Date.now() - t > days * MS_PER_DAY;
}

/** Draft may appear on Home / Past “All” merged list: not older than MAIN_LIST_UNSAVED_MAX_AGE_DAYS × 24h. */
export function isUnsavedDraftEligibleForMainHomePastList(
  createdAt: string | Date | undefined | null
): boolean {
  return !isCreatedAtOlderThanDays(createdAt, MAIN_LIST_UNSAVED_MAX_AGE_DAYS);
}
