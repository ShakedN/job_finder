/** A simple duration: a positive integer followed by s, m, h or d (e.g. `15m`). */
export const DURATION_PATTERN = /^[1-9]\d*[smhd]$/;

const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 } as const;

/** Converts a duration like `15m` to seconds. Throws on anything not matching DURATION_PATTERN. */
export function durationToSeconds(duration: string): number {
  if (!DURATION_PATTERN.test(duration)) {
    throw new Error(`Invalid duration "${duration}"`);
  }
  const unit = duration.slice(-1) as keyof typeof UNIT_SECONDS;
  return Number(duration.slice(0, -1)) * UNIT_SECONDS[unit];
}
