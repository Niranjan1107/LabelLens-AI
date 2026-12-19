import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  Compass,
  GitCompareArrows,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { ProtectedImage } from '../components/ProtectedImage';
import { FoodImage } from '../components/FoodImage';
import type { DashboardAnalytics } from '../types';

const GALLERY_CATEGORIES = [
  {
    key: 'biscuits',
    title: 'Biscuits & Packaged Snacks',
    subtitle: 'Check palm oil, invert syrup & sodium levels',
    image: '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
  },
  {
    key: 'chocolates',
    title: 'Chocolates, Bread & Cereals',
    subtitle: 'Detect added sugar aliases & refined grains',
    image: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  },
  {
    key: 'drinks',
    title: 'Juices, Drinks & Instant Noodles',
    subtitle: 'Spot liquid fructose, preservatives & MSG',
    image: '/src/assets/images/food_drinks_noodles_1797094214674.jpg',
  },
  {
    key: 'healthy',
    title: 'Nuts, Seeds & Wholesome Swaps',
    subtitle: 'Discover high-fiber, minimally processed options',
    image: '/src/assets/images/food_nuts_healthy_1797094215757.jpg',
  },
];

export const DashboardPage: React.FC = () => {
  const { user, language } = useAuth();
  const { addToCompare } = useCompare();
  const navigate = useNavigate();
  const copy = t(language);

  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<DashboardAnalytics>('/api/scans/analytics')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const firstName = user?.name?.split(' ')[0] || 'there';

  const verdictBadge = (verdict: 'SAFE' | 'CAUTION' | 'AVOID') => {
    if (verdict === 'SAFE') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {copy.verdicts.SAFE}
        </span>
      );
    }
    if (verdict === 'CAUTION') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
          <AlertTriangle className="w-3.5 h-3.5" />
          {copy.verdicts.CAUTION}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
        <ShieldAlert className="w-3.5 h-3.5" />
        {copy.verdicts.AVOID}
      </span>
    );
  };

  const categoryLabel = (cat: string) => {
    const map = copy.categories as Record<string, string>;
    return map[cat] || cat.replace('_', ' ');
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-56 rounded-3xl bg-white border border-[#E3EAE4]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#E3EAE4]" />
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 rounded-2xl bg-white border border-[#E3EAE4]" />
          <div className="h-72 rounded-2xl bg-white border border-[#E3EAE4]" />
        </div>
      </div>
    );
  }

  const summary = data?.summary ?? {
    totalScans: 0,
    safeCount: 0,
    cautionCount: 0,
    avoidCount: 0,
    avgRiskScore: 0,
  };

  return (
    <div className="space-y-7">
      {/* Hero Banner with Grocery Label-Scanning Lifestyle Photography */}
      <section className="relative rounded-3xl overflow-hidden bg-[#103824] text-white shadow-sm border border-[#176B45]/20">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col justify-between gap-6 z-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B8E986]">
                {copy.dashboard.welcomePrefix}, {firstName}
                {user?.healthProfile.healthConditions.length
                  ? ` · ${user.healthProfile.healthConditions.join(' · ')}`
                  : ''}
              </p>
              <h1 className="mt-2 font-display text-2xl sm:text-4xl font-bold leading-tight text-balance">
                {copy.dashboard.heroHeadline}
              </h1>
              <p className="mt-3 text-sm text-white/85 max-w-xl leading-relaxed">
                {copy.dashboard.heroSub}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/scan"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8E986] hover:bg-[#A6DF6E] text-[#17251E] font-bold text-sm px-5 py-3 transition-colors min-h-[46px] whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>{copy.nav.quickScan}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/explorer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm px-4 py-3 transition-colors min-h-[46px] whitespace-nowrap"
              >
                <Compass className="w-4 h-4" />
                <span>{copy.nav.explorer}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[210px] lg:min-h-full">
            <img
              src="/src/assets/images/lifestyle_grocery_reader_1797094215677.jpg"
              alt="Shopper scanning and reading packaged food ingredients in grocery aisle"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="hidden lg:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#103824] to-transparent" />
            <div className="lg:hidden absolute inset-0 bg-gradient-to-t from-[#103824]/70 via-transparent to-transparent" />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5 shadow-2xs">
          <p className="text-xs font-medium text-[#52635B]">{copy.dashboard.totalScanned}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#17251E] tabular-nums">
            {summary.totalScans}
          </p>
          <p className="mt-1 text-xs text-[#52635B] tabular-nums">
            Avg risk score: {summary.avgRiskScore}/100
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5 shadow-2xs">
          <p className="text-xs font-medium text-[#52635B]">{copy.dashboard.safeProducts}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#16A34A] tabular-nums">
            {summary.safeCount}
          </p>
          <p className="mt-1 text-xs text-[#52635B]">Score 0–33</p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5 shadow-2xs">
          <p className="text-xs font-medium text-[#52635B]">{copy.dashboard.cautionProducts}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#D97706] tabular-nums">
            {summary.cautionCount}
          </p>
          <p className="mt-1 text-xs text-[#52635B]">Score 34–66</p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-5 shadow-2xs">
          <p className="text-xs font-medium text-[#52635B]">{copy.dashboard.avoidProducts}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#DC2626] tabular-nums">
            {summary.avoidCount}
          </p>
          <p className="mt-1 text-xs text-[#52635B]">Score 67–100</p>
        </div>
      </section>

      {/* Rich Illustrated Empty State when user has 0 scans */}
      {summary.totalScans === 0 && (
        <section className="rounded-3xl bg-white border border-[#E3EAE4] overflow-hidden grid md:grid-cols-12 items-center">
          <div className="md:col-span-5 h-56 md:h-full">
            <img
              src="/src/assets/images/lifestyle_choosing_snacks_1797094215870.jpg"
              alt="People comparing packaged snack nutrition labels in a bright kitchen"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#17251E]">
              Ready to inspect your first food label
            </h2>
            <p className="text-sm text-[#52635B] leading-relaxed">{copy.dashboard.emptyScans}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/scan"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm px-5 py-3 transition-colors min-h-[44px]"
              >
                <Camera className="w-4 h-4" />
                <span>{copy.dashboard.scanFirstBtn}</span>
              </Link>
              <Link
                to="/explorer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-[#17251E] font-semibold text-sm px-4 py-3 transition-colors min-h-[44px]"
              >
                <Compass className="w-4 h-4 text-[#176B45]" />
                <span>Browse Food Explorer</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Analytics Charts Row */}
      <section className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3EAE4] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-[#17251E]">
              {copy.dashboard.weeklyChartTitle}
            </h2>
            <Link to="/insights" className="text-xs font-semibold text-[#176B45] hover:underline">
              Full Insights →
            </Link>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
              <BarChart data={data?.weeklyActivity || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#52635B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52635B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E3EAE4',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="scans" name="Scans" fill="#176B45" radius={[6, 6, 0, 0]} barSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-col">
          <h2 className="font-display text-base font-bold text-[#17251E] mb-2">
            {copy.dashboard.verdictSplitTitle}
          </h2>
          {summary.totalScans === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <div className="w-28 h-28 rounded-full border-8 border-[#EEF2EE] flex items-center justify-center">
                <span className="font-mono text-sm font-bold text-[#52635B]">0 scans</span>
              </div>
              <p className="mt-4 text-xs text-[#52635B]">
                Safe, Caution, and Avoid splits appear here after your first food label scan.
              </p>
            </div>
          ) : (
            <div className="h-52 w-full min-w-0 flex-1">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
                <PieChart>
                  <Pie
                    data={(data?.verdictDistribution || []).filter((v) => v.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {(data?.verdictDistribution || [])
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
          <div className="flex items-center justify-center gap-4 text-xs text-[#52635B] pt-2 tabular-nums">
            <span>Safe: {summary.safeCount}</span>
            <span aria-hidden="true">·</span>
            <span>Caution: {summary.cautionCount}</span>
            <span aria-hidden="true">·</span>
            <span>Avoid: {summary.avoidCount}</span>
          </div>
        </div>
      </section>

      {/* Recent Scans + Personalized Food Alerts */}
      <section className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3EAE4] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-[#17251E]">
              {copy.dashboard.recentScansTitle}
            </h2>
            <Link to="/history" className="text-xs font-semibold text-[#176B45] hover:underline">
              {copy.dashboard.viewAll}
            </Link>
          </div>

          {!data?.recentScans || data.recentScans.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-xs text-[#52635B]">No scanned food products yet.</p>
              <Link
                to="/scan"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:underline"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{copy.dashboard.scanFirstBtn}</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EE]">
              {data.recentScans.map((scan) => (
                <div
                  key={scan.scan_id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAF5] px-2 -mx-2 rounded-xl transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/results/${scan.scan_id}`)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E3EAE4] bg-[#F8FAF5] shrink-0">
                      <ProtectedImage
                        src={scan.image_path || ''}
                        alt={scan.product_name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#17251E] truncate">{scan.product_name}</p>
                      <p className="text-xs text-[#52635B] mt-0.5 tabular-nums truncate">
                        {scan.brand ? `${scan.brand} · ` : ''}
                        {new Date(scan.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    {verdictBadge(scan.verdict)}
                    <span className="font-mono text-sm font-bold text-[#17251E] tabular-nums w-12 text-right">
                      {scan.risk_score}/100
                    </span>
                    <button
                      type="button"
                      title="Add to Compare"
                      onClick={() => {
                        addToCompare({
                          id: `scan-${scan.scan_id}`,
                          type: 'scan',
                          scanId: scan.scan_id,
                          product_name: scan.product_name,
                          brand: scan.brand,
                          image_url: scan.image_path,
                        });
                        navigate('/compare');
                      }}
                      className="p-2 rounded-lg text-[#52635B] hover:text-[#176B45] hover:bg-[#EEF5F0]"
                    >
                      <GitCompareArrows className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-[#52635B]" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Alerts + Detected Categories */}
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
            <h2 className="font-display text-base font-bold text-[#17251E] mb-3">
              {copy.dashboard.alertsTitle}
            </h2>
            {data?.recentAlerts && data.recentAlerts.length > 0 ? (
              <div className="space-y-3">
                {data.recentAlerts.slice(0, 3).map((alert, i) => (
                  <button
                    key={`${alert.scan_id}-${i}`}
                    type="button"
                    onClick={() => navigate(`/results/${alert.scan_id}`)}
                    className="w-full text-left pb-3 border-b border-[#EEF2EE] last:border-b-0 last:pb-0 hover:opacity-85"
                  >
                    <p className="text-xs font-semibold text-[#B91C1C]">
                      {language === 'ta' ? alert.title_ta : alert.title_en}
                    </p>
                    <p className="text-xs text-[#52635B] mt-1">
                      {alert.product_name} · {language === 'ta' ? alert.message_ta : alert.message_en}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2 text-xs text-[#52635B]">
                <p>
                  {summary.totalScans === 0
                    ? 'Active monitors configured for your health profile:'
                    : 'No critical personal alerts triggered across your recent scans.'}
                </p>
                {user?.healthProfile.allergies && user.healthProfile.allergies.length > 0 && (
                  <p className="font-medium text-[#B91C1C]">
                    Allergy watch: {user.healthProfile.allergies.join(', ')}
                  </p>
                )}
                {user?.healthProfile.healthConditions && user.healthProfile.healthConditions.length > 0 && (
                  <p className="font-medium text-[#176B45]">
                    Condition emphasis: {user.healthProfile.healthConditions.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
            <h2 className="font-display text-base font-bold text-[#17251E] mb-3">
              {copy.dashboard.categoryTitle}
            </h2>
            {data?.categoryCounts && data.categoryCounts.length > 0 ? (
              <div className="space-y-2.5">
                {data.categoryCounts.slice(0, 5).map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between text-xs">
                    <span className="text-[#17251E] font-medium">{categoryLabel(cat.category)}</span>
                    <span className="font-mono font-semibold text-[#176B45] tabular-nums">{cat.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#52635B]">No flagged categories logged yet.</p>
            )}
          </div>
        </div>
      </section>

      {/* Recommended Healthier Alternatives Strip */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#176B45]" />
            <h2 className="font-display text-base font-bold text-[#17251E]">
              {copy.dashboard.recommendationsTitle}
            </h2>
          </div>
          <Link to="/recommendations" className="text-xs font-semibold text-[#176B45] hover:underline">
            Explore All Recommendations →
          </Link>
        </div>

        {data?.recommendedAlternatives && data.recommendedAlternatives.length > 0 ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.recommendedAlternatives.slice(0, 3).map((alt, idx) => (
              <div
                key={`${alt.for_scan_id}-${idx}`}
                className="rounded-xl border border-[#E3EAE4] overflow-hidden flex flex-col justify-between bg-[#FCFDFB]"
              >
                <div className="flex gap-3.5 p-4">
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E3EAE4] bg-white shrink-0">
                    <FoodImage
                      src={alt.image_url}
                      alt={alt.product_name}
                      category="healthy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-[#176B45]">
                      Swap for {alt.for_product_name} · Nutri-Score {alt.nutriscore_grade}
                    </p>
                    <p className="text-sm font-bold text-[#17251E] line-clamp-1 mt-0.5">{alt.product_name}</p>
                    <p className="text-xs text-[#52635B] truncate">{alt.brand}</p>
                  </div>
                </div>
                <div className="px-4 py-2.5 border-t border-[#EEF2EE] flex items-center justify-between text-xs">
                  <span className="text-[#52635B] truncate">{language === 'ta' ? alt.reason_ta : alt.reason_en}</span>
                  <button
                    type="button"
                    onClick={() => {
                      addToCompare({
                        id: `alt-${alt.product_name}`,
                        type: 'product',
                        product_name: alt.product_name,
                        brand: alt.brand,
                        image_url: alt.image_url || undefined,
                        nutrition: {
                          total_sugars_g: alt.sugars_100g,
                          sodium_mg: alt.sodium_mg_100g,
                        },
                      });
                      navigate('/compare');
                    }}
                    className="font-semibold text-[#176B45] hover:underline shrink-0 ml-2"
                  >
                    Compare
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-[#F8FAF5] border border-[#E3EAE4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/src/assets/images/food_nuts_healthy_1797094215757.jpg"
                alt="Healthy natural almonds, oats, walnuts and dried figs"
                referrerPolicy="no-referrer"
                className="w-16 h-12 rounded-lg object-cover shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-[#17251E]">
                  Live Open Food Facts Healthier Swaps
                </p>
                <p className="text-xs text-[#52635B]">
                  Scan a packaged product or browse our Smart Recommendations for lower-sugar, Nutri-Score A staples.
                </p>
              </div>
            </div>
            <Link
              to="/recommendations"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2.5 whitespace-nowrap self-start sm:self-center"
            >
              <span>View Recommendations</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </section>

      {/* Food Product Gallery */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#17251E]">{copy.dashboard.galleryTitle}</h2>
          <Link to="/explorer" className="text-xs font-semibold text-[#176B45] hover:underline">
            Open Food Explorer →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {GALLERY_CATEGORIES.map((cat) => (
            <div
              key={cat.key}
              className="group rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden flex flex-col justify-between hover:border-[#28A66A] transition-colors"
            >
              <div>
                <div className="aspect-4/3 overflow-hidden bg-[#F8FAF5]">
                  <img
                    src={cat.image}
                    alt={cat.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-display text-sm font-bold text-[#17251E]">{cat.title}</h3>
                  <p className="text-xs text-[#52635B] mt-1">{cat.subtitle}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between gap-2">
                <Link
                  to={`/explorer?category=${cat.key}`}
                  className="text-xs font-semibold text-[#176B45] hover:underline"
                >
                  Explore Category
                </Link>
                <Link
                  to="/scan"
                  className="text-xs font-semibold text-[#52635B] hover:text-[#17251E]"
                >
                  Scan Label
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
