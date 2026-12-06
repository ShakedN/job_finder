import { useHealth } from './useHealth';

type Tone = 'ok' | 'warn' | 'down' | 'pending';

const tones: Record<Tone, { dot: string; ring: string }> = {
  ok: { dot: 'bg-emerald-500', ring: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  warn: { dot: 'bg-amber-500', ring: 'border-amber-200 bg-amber-50 text-amber-800' },
  down: { dot: 'bg-rose-500', ring: 'border-rose-200 bg-rose-50 text-rose-800' },
  pending: {
    dot: 'bg-slate-400 animate-pulse',
    ring: 'border-slate-200 bg-slate-50 text-slate-600',
  },
};

export function HealthBadge() {
  const { data, isPending, isError } = useHealth();

  const [tone, label]: [Tone, string] = isPending
    ? ['pending', 'Checking API…']
    : isError
      ? ['down', 'API unreachable']
      : data.status === 'ok'
        ? ['ok', 'API healthy']
        : ['warn', 'API degraded — database down'];

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium ${tones[tone].ring}`}
    >
      <span className={`h-2.5 w-2.5 rounded-full ${tones[tone].dot}`} aria-hidden />
      {label}
    </span>
  );
}
