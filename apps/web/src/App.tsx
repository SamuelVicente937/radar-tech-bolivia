import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from './lib/api';

function HealthStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: () => fetchHealth(),
  });

  if (isPending) {
    return <p className="text-slate-400">Checking API…</p>;
  }
  if (isError) {
    return <p className="text-red-400">API unreachable.</p>;
  }

  const healthy = data.status === 'ok';
  return (
    <p className={healthy ? 'text-emerald-400' : 'text-amber-400'}>
      API {data.status} · database {data.db}
    </p>
  );
}

export function App() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-3xl font-bold">Radar Tech Bolivia</h1>
        <p className="text-slate-400">Bolivian tech job market, analyzed with AI.</p>
        <HealthStatus />
      </div>
    </main>
  );
}
