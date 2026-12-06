import { HealthBadge } from '../features/health/HealthBadge';

export function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-4 text-center">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">JobRadar</h1>
        <p className="mt-2 text-slate-600">Junior developer roles in Israel, scored for you.</p>
      </div>
      <HealthBadge />
    </main>
  );
}
