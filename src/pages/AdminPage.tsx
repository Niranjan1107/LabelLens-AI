import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AdminOverview {
  totalUsers: number;
  totalScans: number;
  totalAliases: number;
  categoryStats: Array<{ category: string; count: number }>;
  verdictStats: Array<{ verdict: string; count: number }>;
}

interface AliasItem {
  alias_id: number;
  alias: string;
  canonical_name: string;
  category: string;
  severity_weight: number;
  explanation: string;
}

interface EvalMetrics {
  total_cases: number;
  true_positives: number;
  false_positives: number;
  false_negatives: number;
  precision: number;
  recall: number;
  f1_score: number;
  accuracy: number;
  splitting_benchmark: { cases_tested: number; correct_flags: number };
  per_category: Array<{ category: string; total: number; correct: number; accuracy: number }>;
  sample_predictions: Array<{
    ingredient: string;
    expected: string;
    predicted: string;
    confidence: number;
    method: string;
    correct: boolean;
  }>;
}

export const AdminPage: React.FC = () => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [evalMetrics, setEvalMetrics] = useState<EvalMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // New alias form
  const [newAlias, setNewAlias] = useState('');
  const [newCanonical, setNewCanonical] = useState('');
  const [newCategory, setNewCategory] = useState('sugar');
  const [newExplanation, setNewExplanation] = useState('');
  const [newExplanationTa, setNewExplanationTa] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [ov, al, ev] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ aliases: AliasItem[] }>('/api/admin/aliases'),
        apiRequest<EvalMetrics>('/api/admin/evaluation'),
      ]);
      setOverview(ov);
      setAliases(al.aliases);
      setEvalMetrics(ev);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const created = await apiRequest<AliasItem>('/api/admin/aliases', {
        method: 'POST',
        body: JSON.stringify({
          alias: newAlias,
          canonical_name: newCanonical,
          category: newCategory,
          explanation: newExplanation,
          explanation_ta: newExplanationTa,
        }),
      });
      setAliases((prev) => [...prev, created]);
      setNewAlias('');
      setNewCanonical('');
      setNewExplanation('');
      setNewExplanationTa('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add alias.');
    }
  };

  const handleDeleteAlias = async (aliasId: number) => {
    try {
      await apiRequest(`/api/admin/aliases/${aliasId}`, { method: 'DELETE' });
      setAliases((prev) => prev.filter((a) => a.alias_id !== aliasId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete alias.');
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-white border border-[#E3EAE4] animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">
          Administrator & Evaluation Console
        </h1>
        <p className="mt-1 text-sm text-[#52635B]">
          Aggregate system counts, model Precision/Recall/F1 metrics, and live ingredient alias dictionary management. Individual user health profiles remain strictly private.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Overview Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
          <p className="text-xs text-[#52635B]">Registered Users</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">{overview?.totalUsers ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
          <p className="text-xs text-[#52635B]">Total Scans Processed</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">{overview?.totalScans ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
          <p className="text-xs text-[#52635B]">Dictionary Aliases</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">{aliases.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
          <p className="text-xs text-[#52635B]">Benchmark F1 Score</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#176B45] tabular-nums">
            {evalMetrics ? `${Math.round(evalMetrics.f1_score * 100)}%` : '—'}
          </p>
        </div>
      </section>

      {/* Evaluation Metrics */}
      {evalMetrics && (
        <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#17251E]">
                Live Model Evaluation Benchmark ({evalMetrics.total_cases} Label Cases)
              </h2>
              <p className="text-xs text-[#52635B]">
                Computed live against exact, fuzzy (RapidFuzz-equivalent), and n-gram embedding pipeline.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 text-xs tabular-nums">
              <span>
                Precision: <strong className="font-mono text-[#176B45]">{evalMetrics.precision}</strong>
              </span>
              <span>
                Recall: <strong className="font-mono text-[#176B45]">{evalMetrics.recall}</strong>
              </span>
              <span>
                F1 Score: <strong className="font-mono text-[#176B45]">{evalMetrics.f1_score}</strong>
              </span>
              <span>
                Splitting Checks:{' '}
                <strong className="font-mono text-[#176B45]">
                  {evalMetrics.splitting_benchmark.correct_flags}/{evalMetrics.splitting_benchmark.cases_tested}
                </strong>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E3EAE4] text-[#52635B]">
                  <th className="py-2 pr-4 font-semibold">Input Token</th>
                  <th className="py-2 pr-4 font-semibold">Expected</th>
                  <th className="py-2 pr-4 font-semibold">Predicted</th>
                  <th className="py-2 pr-4 font-semibold">Method</th>
                  <th className="py-2 pr-4 font-semibold text-right">Confidence</th>
                  <th className="py-2 font-semibold text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE]">
                {evalMetrics.sample_predictions.map((p) => (
                  <tr key={p.ingredient}>
                    <td className="py-2 pr-4 font-medium text-[#17251E]">{p.ingredient}</td>
                    <td className="py-2 pr-4 text-[#52635B]">{p.expected}</td>
                    <td className="py-2 pr-4 text-[#17251E]">{p.predicted}</td>
                    <td className="py-2 pr-4 font-mono text-[#52635B]">{p.method}</td>
                    <td className="py-2 pr-4 font-mono text-right tabular-nums">{Math.round(p.confidence * 100)}%</td>
                    <td className={`py-2 text-right font-semibold ${p.correct ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {p.correct ? 'PASS' : 'MISS'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Alias Dictionary Management */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-5">
        <h2 className="font-display text-base font-bold text-[#17251E]">Expandable Alias Dictionary</h2>

        <form onSubmit={(e) => void handleAddAlias(e)} className="grid sm:grid-cols-5 gap-3 bg-[#F8FAF5] p-4 rounded-xl border border-[#E3EAE4]">
          <input
            type="text"
            required
            value={newAlias}
            onChange={(e) => setNewAlias(e.target.value)}
            placeholder="Alias (e.g., palm stearin)"
            className="rounded-lg border border-[#D4DFD7] bg-white px-3 py-2 text-xs min-h-[40px]"
          />
          <input
            type="text"
            required
            value={newCanonical}
            onChange={(e) => setNewCanonical(e.target.value)}
            placeholder="Canonical name"
            className="rounded-lg border border-[#D4DFD7] bg-white px-3 py-2 text-xs min-h-[40px]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="rounded-lg border border-[#D4DFD7] bg-white px-3 py-2 text-xs min-h-[40px]"
          >
            <option value="sugar">Sugar</option>
            <option value="sodium">Sodium</option>
            <option value="unhealthy_fats">Unhealthy Fats</option>
            <option value="allergens">Allergens</option>
            <option value="artificial_additives">Artificial Additives</option>
          </select>
          <input
            type="text"
            value={newExplanation}
            onChange={(e) => setNewExplanation(e.target.value)}
            placeholder="Explanation (EN)"
            className="rounded-lg border border-[#D4DFD7] bg-white px-3 py-2 text-xs min-h-[40px]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-3 py-2 min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Alias</span>
          </button>
        </form>

        <div className="max-h-96 overflow-y-auto divide-y divide-[#EEF2EE]">
          {aliases.map((a) => (
            <div key={a.alias_id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-[#17251E]">{a.alias}</span>
                <span className="text-[#52635B]"> · {a.canonical_name} · {a.category}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteAlias(a.alias_id)}
                className="p-1.5 text-[#52635B] hover:text-[#DC2626] shrink-0"
                aria-label={`Delete ${a.alias}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
