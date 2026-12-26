/** For reading what a booth has kept, which may be anything by the time it comes back. */

export const isCount = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
/** A day as the daily puzzle counts them (game/daily/calendar.ts). */
export const isDay = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) < 1e6;
export const fields = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
