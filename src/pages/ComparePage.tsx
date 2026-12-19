import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useCompare, type CompareCandidate } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { FoodImage } from '../components/FoodImage';
import { ProtectedImage } from '../components/ProtectedImage';
import type {
  CompareResponse,
  ExplorerProduct,
  FavoriteItem,
  ScanSummaryItem,
} from '../types';

export const ComparePage: React.FC = () => {
  const { language } = useAuth();
  const { slotA, slotB, setSlotA, setSlotB, clearCompare } = useCompare();
  const copy = t(language);

  const [candidates, setCandidates] = useState<CompareCandidate[]>([]);
  const [loadingPool, setLoadingPool] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingPool(true);
    Promise.all([
      apiRequest<{ scans: ScanSummaryItem[] }>('/api/scans').catch(() => ({ scans: [] })),
      apiRequest<{ favorites: FavoriteItem[] }>('/api/favorites').catch(() => ({ favorites: [] })),
      apiRequest<{ products: ExplorerProduct[] }>('/api/explorer/products?category=snacks').catch(() => ({
        products: [],
      })),
      apiRequest<{ products: ExplorerProduct[] }>('/api/explorer/products?category=healthy').catch(() => ({
        products: [],
      })),
    ])
      .then(([scansRes, favRes, snacksRes, healthyRes]) => {
        if (!active) return;
        const pool: CompareCandidate[] = [];
        const seen = new Set<string>();

        for (const s of scansRes.scans) {
          const id = `scan-${s.scan_id}`;
          if (!seen.has(id)) {
            seen.add(id);
            pool.push({
              id,
              type: 'scan',
              scanId: s.scan_id,
              product_name: `${s.product_name} (My Scan)`,
              brand: s.brand,
              barcode: s.barcode,
              image_url: s.image_path,
            });
          }
        }
        for (const f of favRes.favorites) {
          const id = f.scan_id ? `scan-${f.scan_id}` : `fav-${f.favorite_id}`;
          if (!seen.has(id)) {
            seen.add(id);
            pool.push({
              id,
              type: f.scan_id ? 'scan' : 'product',
              scanId: f.scan_id ?? undefined,
              product_name: `${f.product_name} (Favorite)`,
              brand: f.brand,
              barcode: f.barcode,
              image_url: f.image_url,
              ingredients_text: f.ingredients_text,
              nutrition: f.nutrition,
            });
          }
        }
        for (const p of [...snacksRes.products.slice(0, 6), ...healthyRes.products.slice(0, 6)]) {
          const id = `off-${p.barcode || p.product_name}`;
          if (!seen.has(id)) {
            seen.add(id);
            pool.push({
              id,
              type: 'product',
              product_name: p.product_name,
              brand: p.brand,
              barcode: p.barcode,
              image_url: p.image_url,
              ingredients_text: p.ingredients_text,
              nutrition: p.nutrition,
            });
          }
        }

        setCandidates(pool);
        if (!slotA && pool.length >= 1) setSlotA(pool[0]);
        if (!slotB && pool.length >= 2) setSlotB(pool[1]);
      })
      .finally(() => {
        if (active) setLoadingPool(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runComparison = async (itemA: CompareCandidate, itemB: CompareCandidate) => {
    setComparing(true);
    setError('');
    try {
      const payload = {
        itemA:
          itemA.type === 'scan' && itemA.scanId
            ? { type: 'scan', scanId: itemA.scanId }
            : {
                type: 'product',
                product: {
                  product_name: itemA.product_name.replace(/\s*\(Favorite\)$/, ''),
                  brand: itemA.brand,
                  barcode: itemA.barcode,
                  image_url: itemA.image_url,
                  ingredients_text: itemA.ingredients_text,
                  nutrition: itemA.nutrition,
                },
              },
        itemB:
          itemB.type === 'scan' && itemB.scanId
            ? { type: 'scan', scanId: itemB.scanId }
            : {
                type: 'product',
                product: {
                  product_name: itemB.product_name.replace(/\s*\(Favorite\)$/, ''),
                  brand: itemB.brand,
                  barcode: itemB.barcode,
                  image_url: itemB.image_url,
                  ingredients_text: itemB.ingredients_text,
                  nutrition: itemB.nutrition,
                },
              },
      };
      const res = await apiRequest<CompareResponse>('/api/compare', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compare products.');
    } finally {
      setComparing(false);
    }
  };

  useEffect(() => {
    if (slotA && slotB) {
      void runComparison(slotA, slotB);
    }
  }, [slotA, slotB]);

  const allOptions = [...candidates];
  if (slotA && !allOptions.some((c) => c.id === slotA.id)) allOptions.unshift(slotA);
  if (slotB && !allOptions.some((c) => c.id === slotB.id)) allOptions.unshift(slotB);

  const renderSubjectImage = (src: string, alt: string) => {
    if (src.startsWith('/api/')) {
      return <ProtectedImage src={src} alt={alt} className="w-full h-full object-cover" />;
    }
    return <FoodImage src={src} alt={alt} className="w-full h-full object-cover" />;
  };

  const renderVerdict = (v: 'SAFE' | 'CAUTION' | 'AVOID' | null, score: number | null) => {
    if (!v) return <span className="text-xs text-[#52635B]">Not enough ingredient data</span>;
    if (v === 'SAFE') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15803D] tabular-nums">
          <CheckCircle2 className="w-4 h-4" />
          SAFE ({score}/100)
        </span>
      );
    }
    if (v === 'CAUTION') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309] tabular-nums">
          <AlertTriangle className="w-4 h-4" />
          CAUTION ({score}/100)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C] tabular-nums">
        <ShieldAlert className="w-4 h-4" />
        AVOID ({score}/100)
      </span>
    );
  };

  const chartData = result
    ? [
        {
          metric: 'Sugar (g)',
          A: result.productA.nutrition.total_sugars_g ?? 0,
          B: result.productB.nutrition.total_sugars_g ?? 0,
        },
        {
          metric: 'Sat Fat (g)',
          A: result.productA.nutrition.saturated_fat_g ?? 0,
          B: result.productB.nutrition.saturated_fat_g ?? 0,
        },
        {
          metric: 'Protein (g)',
          A: result.productA.nutrition.protein_g ?? 0,
          B: result.productB.nutrition.protein_g ?? 0,
        },
        {
          metric: 'Sodium (10mg)',
          A: result.productA.nutrition.sodium_mg ? Number((result.productA.nutrition.sodium_mg / 10).toFixed(1)) : 0,
          B: result.productB.nutrition.sodium_mg ? Number((result.productB.nutrition.sodium_mg / 10).toFixed(1)) : 0,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.compare.title}</h1>
          <p className="mt-1 text-sm text-[#52635B] max-w-2xl">{copy.compare.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/explorer"
            className="rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-xs font-semibold px-4 py-2.5"
          >
            Pick from Explorer
          </Link>
          {(slotA || slotB) && (
            <button
              type="button"
              onClick={() => {
                clearCompare();
                setResult(null);
              }}
              className="rounded-xl border border-[#E3EAE4] text-xs font-semibold text-[#52635B] px-3 py-2.5 hover:text-[#17251E]"
            >
              Reset Slots
            </button>
          )}
        </div>
      </div>

      {/* Product Selector Controls */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-5 grid md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="cmp-a" className="block text-xs font-bold text-[#176B45] mb-1.5">
            Product A
          </label>
          <select
            id="cmp-a"
            disabled={loadingPool}
            value={slotA?.id || ''}
            onChange={(e) => {
              const found = allOptions.find((o) => o.id === e.target.value) || null;
              setSlotA(found);
            }}
            className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[44px]"
          >
            <option value="">Select first product...</option>
            {allOptions.map((o) => (
              <option key={`a-${o.id}`} value={o.id}>
                {o.product_name} {o.brand ? `— ${o.brand}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cmp-b" className="block text-xs font-bold text-[#28A66A] mb-1.5">
            Product B
          </label>
          <select
            id="cmp-b"
            disabled={loadingPool}
            value={slotB?.id || ''}
            onChange={(e) => {
              const found = allOptions.find((o) => o.id === e.target.value) || null;
              setSlotB(found);
            }}
            className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[44px]"
          >
            <option value="">Select second product...</option>
            {allOptions.map((o) => (
              <option key={`b-${o.id}`} value={o.id}>
                {o.product_name} {o.brand ? `— ${o.brand}` : ''}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {comparing && (
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-10 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#176B45] mx-auto" />
          <p className="text-xs font-medium text-[#52635B]">Running personalized nutrition & ingredient comparison...</p>
        </div>
      )}

      {!comparing && result && (
        <>
          {/* Personalized Comparison Summary */}
          <section className="rounded-2xl bg-gradient-to-r from-[#176B45] to-[#218757] text-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B8E986]">
              <Sparkles className="w-4 h-4" />
              <span>Personalized Health Profile Comparison</span>
            </div>
            {result.personalizedSummary.betterChoiceName && (
              <h2 className="font-display text-xl font-bold">
                Lower Personalized Risk: {result.personalizedSummary.betterChoiceName}
              </h2>
            )}
            <ul className="space-y-1 text-xs sm:text-sm text-white/90">
              {(language === 'ta'
                ? result.personalizedSummary.insights_ta
                : result.personalizedSummary.insights_en
              ).map((line, i) => (
                <li key={i}>· {line}</li>
              ))}
            </ul>
          </section>

          {/* Product Headers & Chart */}
          <section className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {[
                { label: 'Product A', sub: result.productA, accent: 'border-[#176B45]' },
                { label: 'Product B', sub: result.productB, accent: 'border-[#28A66A]' },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`rounded-2xl bg-white border-2 ${card.accent} p-4 flex items-center gap-4`}
                >
                  <div className="w-20 h-20 rounded-xl overflow-hidden border border-[#E3EAE4] bg-[#F8FAF5] shrink-0">
                    {renderSubjectImage(card.sub.image_url, card.sub.product_name)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#52635B]">
                      {card.label} · {card.sub.brand}
                    </p>
                    <h3 className="font-display text-sm font-bold text-[#17251E] line-clamp-2">
                      {card.sub.product_name}
                    </h3>
                    <div>{renderVerdict(card.sub.verdict, card.sub.risk_score)}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E3EAE4] p-6">
              <h3 className="font-display text-base font-bold text-[#17251E] mb-4">
                Key Nutrient Comparison (per 100g)
              </h3>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="A" name={result.productA.product_name.slice(0, 20)} fill="#176B45" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="B" name={result.productB.product_name.slice(0, 20)} fill="#66C291" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Detailed Side-by-Side Table */}
          <section className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF2EE] flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-[#176B45]" />
              <h3 className="font-display text-base font-bold text-[#17251E]">Side-by-Side Breakdown</h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAF5] text-[#52635B] border-b border-[#EEF2EE]">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Metric</th>
                    <th className="px-6 py-3 font-semibold">{result.productA.product_name}</th>
                    <th className="px-6 py-3 font-semibold">{result.productB.product_name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE] tabular-nums">
                  {[
                    {
                      label: 'Calories (per 100g)',
                      a: result.productA.nutrition.calories_kcal !== null ? `${result.productA.nutrition.calories_kcal} kcal` : 'N/A',
                      b: result.productB.nutrition.calories_kcal !== null ? `${result.productB.nutrition.calories_kcal} kcal` : 'N/A',
                    },
                    {
                      label: 'Total Sugars',
                      a: result.productA.nutrition.total_sugars_g !== null ? `${result.productA.nutrition.total_sugars_g} g` : 'N/A',
                      b: result.productB.nutrition.total_sugars_g !== null ? `${result.productB.nutrition.total_sugars_g} g` : 'N/A',
                    },
                    {
                      label: 'Sodium',
                      a: result.productA.nutrition.sodium_mg !== null ? `${result.productA.nutrition.sodium_mg} mg` : 'N/A',
                      b: result.productB.nutrition.sodium_mg !== null ? `${result.productB.nutrition.sodium_mg} mg` : 'N/A',
                    },
                    {
                      label: 'Saturated Fat',
                      a: result.productA.nutrition.saturated_fat_g !== null ? `${result.productA.nutrition.saturated_fat_g} g` : 'N/A',
                      b: result.productB.nutrition.saturated_fat_g !== null ? `${result.productB.nutrition.saturated_fat_g} g` : 'N/A',
                    },
                    {
                      label: 'Trans Fat',
                      a: result.productA.nutrition.trans_fat_g !== null ? `${result.productA.nutrition.trans_fat_g} g` : 'N/A',
                      b: result.productB.nutrition.trans_fat_g !== null ? `${result.productB.nutrition.trans_fat_g} g` : 'N/A',
                    },
                    {
                      label: 'Hidden Sugar Aliases',
                      a: result.productA.sugar_aliases.length ? result.productA.sugar_aliases.join(', ') : 'None detected',
                      b: result.productB.sugar_aliases.length ? result.productB.sugar_aliases.join(', ') : 'None detected',
                    },
                    {
                      label: 'Detected Allergens',
                      a: result.productA.allergens.length ? result.productA.allergens.join(', ') : 'None listed',
                      b: result.productB.allergens.length ? result.productB.allergens.join(', ') : 'None listed',
                    },
                    {
                      label: 'Artificial Additives',
                      a: result.productA.additives.length ? result.productA.additives.join(', ') : 'None detected',
                      b: result.productB.additives.length ? result.productB.additives.join(', ') : 'None detected',
                    },
                    {
                      label: 'Ingredients Count',
                      a: result.productA.ingredients.length ? `${result.productA.ingredients.length} ingredients` : 'Not listed',
                      b: result.productB.ingredients.length ? `${result.productB.ingredients.length} ingredients` : 'Not listed',
                    },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-[#FCFDFB]">
                      <td className="px-6 py-3.5 font-semibold text-[#17251E]">{row.label}</td>
                      <td className="px-6 py-3.5 text-[#17251E]">{row.a}</td>
                      <td className="px-6 py-3.5 text-[#17251E]">{row.b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
