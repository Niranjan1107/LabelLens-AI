import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import type { NutritionInsightsResponse } from '../types';

export const InsightsPage: React.FC = () => {
  const { language } = useAuth();
  const copy = t(language);

  const [range, setRange] = useState<'weekly' | 'monthly'>('weekly');
  const [data, setData] = useState<NutritionInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<NutritionInsightsResponse>(`/api/scans/insights?range=${range}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load nutrition insights.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const categoryLabel = (cat: string) => {
    const map = copy.categories as Record<string, string>;
    return map[cat] || cat.replace('_', ' ');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.insights.title}</h1>
          <p className="mt-1 text-sm text-[#52635B]">{copy.insights.subtitle}</p>
        </div>

        <div className="inline-flex rounded-xl bg-white border border-[#E3EAE4] p-1 self-start">
          {(['weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors min-h-[36px] ${
                range === r ? 'bg-[#176B45] text-white' : 'text-[#52635B] hover:text-[#17251E]'
              }`}
            >
              {r === 'weekly' ? 'Weekly (7 Days)' : 'Monthly (30 Days)'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-white border border-[#E3EAE4]" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-white border border-[#E3EAE4]" />
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
              <p className="text-xs font-medium text-[#52635B]">
                Scans ({range === 'weekly' ? '7 Days' : '30 Days'})
              </p>
              <p className="mt-2 font-mono text-3xl font-bold text-[#17251E]">
                {data.summary.totalScans}
              </p>
              <p className="mt-1 text-xs text-[#52635B]">All-time: {data.summary.allTimeScans}</p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
              <p className="text-xs font-medium text-[#52635B]">Average Risk Score</p>
              <p className="mt-2 font-mono text-3xl font-bold text-[#176B45]">
                {data.summary.avgRiskScore}/100
              </p>
              <p className="mt-1 text-xs text-[#52635B]">Lower is cleaner</p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
              <p className="text-xs font-medium text-[#52635B]">Avg Sugars Detected</p>
              <p className="mt-2 font-mono text-3xl font-bold text-[#D97706]">
                {data.summary.avgSugarG} g
              </p>
              <p className="mt-1 text-xs text-[#52635B]">Per 100g scanned</p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5">
              <p className="text-xs font-medium text-[#52635B]">Avg Sodium Detected</p>
              <p className="mt-2 font-mono text-3xl font-bold text-[#1E40AF]">
                {data.summary.avgSodiumMg} mg
              </p>
              <p className="mt-1 text-xs text-[#52635B]">Per 100g scanned</p>
            </div>
          </section>

          {data.summary.totalScans === 0 && (
            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#17251E]">
                  No scans in this {range} window yet
                </h2>
                <p className="text-xs text-[#52635B] mt-1">
                  Scan packaged food labels to chart your sugar exposure, sodium load, and ingredient patterns over time.
                </p>
              </div>
              <Link
                to="/scan"
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2.5 self-start sm:self-center"
              >
                <Camera className="w-4 h-4" />
                <span>Scan Label</span>
              </Link>
            </div>
          )}

          {/* Trend Charts */}
          <section className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
              <h2 className="font-display text-base font-bold text-[#17251E] mb-4">
                Scanning Activity & Average Risk Score
              </h2>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={data.trendSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="scans" name="Scans" fill="#176B45" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="avgRisk" name="Avg Risk" fill="#B8E986" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
              <h2 className="font-display text-base font-bold text-[#17251E] mb-4">
                Sugar Detection Trend (g per 100g)
              </h2>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <AreaChart data={data.trendSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="avgSugarG"
                      name="Avg Sugar (g)"
                      stroke="#D97706"
                      fill="#FED7AA"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3EAE4] p-6">
              <h2 className="font-display text-base font-bold text-[#17251E] mb-4">
                Sodium Detection Trend (mg per 100g)
              </h2>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
                  <LineChart data={data.trendSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="avgSodiumMg"
                      name="Avg Sodium (mg)"
                      stroke="#1E40AF"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-col">
              <h2 className="font-display text-base font-bold text-[#17251E] mb-2">
                Period Verdict Split
              </h2>
              {data.summary.totalScans === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[#52635B]">
                  No period verdict data yet.
                </div>
              ) : (
                <div className="h-48 w-full min-w-0 flex-1">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={160}>
                    <PieChart>
                      <Pie
                        data={data.verdictDistribution.filter((v) => v.value > 0)}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={68}
                        paddingAngle={3}
                      >
                        {data.verdictDistribution
                          .filter((v) => v.value > 0)
                          .map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="flex justify-center gap-4 text-xs text-[#52635B] tabular-nums pt-2">
                <span>Safe: {data.summary.safeCount}</span>
                <span>·</span>
                <span>Caution: {data.summary.cautionCount}</span>
                <span>·</span>
                <span>Avoid: {data.summary.avoidCount}</span>
              </div>
            </div>
          </section>

          {/* Frequently Detected Ingredients */}
          <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
            <h2 className="font-display text-base font-bold text-[#17251E] mb-4">
              Most Frequently Detected Flagged Ingredients
            </h2>
            {data.topIngredients.length === 0 ? (
              <p className="text-xs text-[#52635B]">No flagged ingredients logged across your scans yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.topIngredients.map((ing) => (
                  <div
                    key={`${ing.canonical_name}-${ing.category}`}
                    className="rounded-xl border border-[#EEF2EE] bg-[#F8FAF5] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#17251E] truncate">{ing.canonical_name}</p>
                      <p className="text-xs text-[#52635B]">{categoryLabel(ing.category)}</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#176B45] tabular-nums shrink-0">
                      {ing.count}×
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
