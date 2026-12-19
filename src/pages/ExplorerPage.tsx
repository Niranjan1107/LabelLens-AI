import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Heart,
  Loader2,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { FoodImage } from '../components/FoodImage';
import type { ExplorerAnalysisResult, ExplorerProduct } from '../types';

const CATEGORIES = [
  { key: 'snacks', label: 'Snacks', labelTa: 'சிற்றுண்டிகள்' },
  { key: 'biscuits', label: 'Biscuits', labelTa: 'பிஸ்கட்கள்' },
  { key: 'chocolates', label: 'Chocolates', labelTa: 'சாக்லேட்கள்' },
  { key: 'drinks', label: 'Drinks', labelTa: 'பானங்கள்' },
  { key: 'cereals', label: 'Cereals', labelTa: 'தானியங்கள்' },
  { key: 'bakery', label: 'Bakery', labelTa: 'பேக்கரி' },
  { key: 'instant', label: 'Instant Foods', labelTa: 'உடனடி உணவுகள்' },
  { key: 'healthy', label: 'Healthy Alternatives', labelTa: 'ஆரோக்கியமானவை' },
];

export const ExplorerPage: React.FC = () => {
  const { language } = useAuth();
  const { addToCompare } = useCompare();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const copy = t(language);

  const initialCat = searchParams.get('category') || 'snacks';
  const [category, setCategory] = useState(
    CATEGORIES.some((c) => c.key === initialCat) ? initialCat : 'snacks'
  );
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<ExplorerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [analysisMap, setAnalysisMap] = useState<Record<string, ExplorerAnalysisResult>>({});
  const [analyzingKey, setAnalyzingKey] = useState<string | null>(null);
  const [favoritedKeys, setFavoritedKeys] = useState<Record<string, boolean>>({});
  const [detailProduct, setDetailProduct] = useState<ExplorerProduct | null>(null);

  const fetchProducts = useCallback(async (cat: string, q: string) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ category: cat });
      if (q.trim()) params.set('q', q.trim());
      const res = await apiRequest<{ products: ExplorerProduct[]; sourceNotice?: string }>(
        `/api/explorer/products?${params.toString()}`
      );
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load products from Open Food Facts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts(category, '');
  }, [category, fetchProducts]);

  const handleCategoryChange = (catKey: string) => {
    setCategory(catKey);
    setQuery('');
    setSearchParams({ category: catKey });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchProducts(category, query);
  };

  const productKey = (p: ExplorerProduct, idx: number) => p.barcode || `${p.product_name}-${idx}`;

  const handleAnalyzeProduct = async (p: ExplorerProduct, key: string) => {
    setAnalyzingKey(key);
    setError('');
    try {
      const res = await apiRequest<ExplorerAnalysisResult>('/api/explorer/analyze-product', {
        method: 'POST',
        body: JSON.stringify({
          ingredients_text: p.ingredients_text,
          nutrition: p.nutrition,
        }),
      });
      setAnalysisMap((prev) => ({ ...prev, [key]: res }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze ingredients.');
    } finally {
      setAnalyzingKey(null);
    }
  };

  const handleAddFavorite = async (p: ExplorerProduct, key: string, analyzed?: ExplorerAnalysisResult) => {
    try {
      await apiRequest('/api/favorites', {
        method: 'POST',
        body: JSON.stringify({
          source_type: p.scan_id ? 'scan' : 'openfoodfacts',
          scan_id: p.scan_id ?? null,
          barcode: p.barcode,
          product_name: p.product_name,
          brand: p.brand,
          category: p.category,
          image_url: p.image_url,
          ingredients_text: p.ingredients_text,
          nutrition: p.nutrition,
          verdict: analyzed?.verdict ?? p.verdict ?? null,
          risk_score: analyzed?.risk_score ?? p.risk_score ?? null,
          product_url: p.product_url,
        }),
      });
      setFavoritedKeys((prev) => ({ ...prev, [key]: true }));
    } catch {
      // ignore
    }
  };

  const handleCompare = (p: ExplorerProduct, key: string) => {
    addToCompare({
      id: `exp-${key}`,
      type: p.scan_id ? 'scan' : 'product',
      scanId: p.scan_id,
      product_name: p.product_name,
      brand: p.brand,
      barcode: p.barcode,
      image_url: p.image_url,
      ingredients_text: p.ingredients_text,
      nutrition: p.nutrition,
    });
    navigate('/compare');
  };

  const renderVerdictBadge = (verdict: 'SAFE' | 'CAUTION' | 'AVOID', score: number | null) => {
    if (verdict === 'SAFE') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] tabular-nums">
          <CheckCircle2 className="w-3.5 h-3.5" />
          SAFE {score !== null ? `· ${score}/100` : ''}
        </span>
      );
    }
    if (verdict === 'CAUTION') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] tabular-nums">
          <AlertTriangle className="w-3.5 h-3.5" />
          CAUTION {score !== null ? `· ${score}/100` : ''}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] tabular-nums">
        <ShieldAlert className="w-3.5 h-3.5" />
        AVOID {score !== null ? `· ${score}/100` : ''}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.explorer.title}</h1>
          <p className="mt-1 text-sm text-[#52635B]">{copy.explorer.subtitle}</p>
        </div>
        <Link
          to="/scan"
          className="inline-flex items-center justify-center rounded-xl bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-4 py-2.5 min-h-[40px] self-start"
        >
          + Scan Custom Label
        </Link>
      </div>

      {/* Category Switcher + Search */}
      <div className="rounded-2xl bg-white border border-[#E3EAE4] p-4 space-y-4">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#52635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.explorer.searchPlaceholder}
              className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] pl-10 pr-4 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-5 py-2.5 min-h-[44px]"
          >
            Search Open Food Facts
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => handleCategoryChange(c.key)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] ${
                  active
                    ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                    : 'border-[#E3EAE4] bg-[#FCFDFB] text-[#52635B] hover:text-[#17251E]'
                }`}
              >
                {language === 'ta' ? c.labelTa : c.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-white border border-[#E3EAE4]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#17251E]">No Open Food Facts products returned for this query.</p>
          <p className="text-xs text-[#52635B]">
            Try another keyword, switch category, or upload your own package label photo in Quick Scan.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((p, idx) => {
            const key = productKey(p, idx);
            const liveAnalysis = analysisMap[key];
            const effectiveVerdict = liveAnalysis?.verdict ?? p.verdict;
            const effectiveScore = liveAnalysis?.risk_score ?? p.risk_score;

            return (
              <article
                key={key}
                className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden flex flex-col justify-between hover:border-[#28A66A] transition-colors"
              >
                <div>
                  <div className="aspect-16/10 bg-[#F8FAF5] border-b border-[#EEF2EE] overflow-hidden">
                    <FoodImage
                      src={p.image_url}
                      alt={p.product_name}
                      category={p.category || category}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#52635B]">
                      <span className="truncate font-medium">{p.brand}</span>
                      {p.nutriscore_grade && (
                        <span className="font-mono font-bold text-[#176B45] shrink-0">
                          Nutri-Score {p.nutriscore_grade}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-base font-bold text-[#17251E] line-clamp-2">
                      {p.product_name}
                    </h2>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs tabular-nums">
                      <div className="rounded-lg bg-[#F8FAF5] px-2.5 py-1.5">
                        <span className="text-[#52635B]">Sugars: </span>
                        <span className="font-mono font-semibold text-[#17251E]">
                          {p.nutrition.total_sugars_g !== null ? `${p.nutrition.total_sugars_g}g` : 'N/A'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F8FAF5] px-2.5 py-1.5">
                        <span className="text-[#52635B]">Sodium: </span>
                        <span className="font-mono font-semibold text-[#17251E]">
                          {p.nutrition.sodium_mg !== null ? `${p.nutrition.sodium_mg}mg` : 'N/A'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#52635B] line-clamp-2 leading-relaxed">
                      {p.ingredients_text
                        ? p.ingredients_text
                        : 'Ingredient list not indexed in Open Food Facts — scan package to extract.'}
                    </p>

                    {effectiveVerdict ? (
                      <div className="pt-1">{renderVerdictBadge(effectiveVerdict, effectiveScore)}</div>
                    ) : p.ingredients_text ? (
                      <button
                        type="button"
                        disabled={analyzingKey === key}
                        onClick={() => void handleAnalyzeProduct(p, key)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:underline pt-1"
                      >
                        {analyzingKey === key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{analyzingKey === key ? 'Evaluating...' : copy.explorer.analyzeBtn}</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-[#EEF2EE] flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDetailProduct(p)}
                    className="font-semibold text-[#176B45] hover:underline"
                  >
                    {copy.explorer.detailsBtn}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleAddFavorite(p, key, liveAnalysis)}
                      title="Save to Favorites"
                      className="p-2 rounded-lg text-[#52635B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          favoritedKeys[key] ? 'fill-[#DC2626] text-[#DC2626]' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCompare(p, key)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DFD7] px-2.5 py-1.5 font-semibold text-[#17251E] hover:bg-[#F1F6F1]"
                    >
                      <GitCompareArrows className="w-3.5 h-3.5 text-[#176B45]" />
                      <span>{copy.explorer.compareBtn}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Details Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 bg-[#17251E]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#DCE6DE] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#EEF2EE] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[#52635B]">{detailProduct.brand}</p>
                <h2 className="font-display text-lg font-bold text-[#17251E] truncate">
                  {detailProduct.product_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-[#52635B] hover:bg-[#F1F6F1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-4 aspect-4/3 rounded-xl overflow-hidden border border-[#E3EAE4] bg-[#F8FAF5]">
                  <FoodImage
                    src={detailProduct.image_url}
                    alt={detailProduct.product_name}
                    category={detailProduct.category || category}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-8 grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="rounded-xl bg-[#F8FAF5] p-3">
                    <span className="text-[#52635B]">Calories</span>
                    <p className="font-mono font-bold text-[#17251E] mt-0.5">
                      {detailProduct.nutrition.calories_kcal ?? 'N/A'} kcal
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAF5] p-3">
                    <span className="text-[#52635B]">Sugars / 100g</span>
                    <p className="font-mono font-bold text-[#17251E] mt-0.5">
                      {detailProduct.nutrition.total_sugars_g ?? 'N/A'} g
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAF5] p-3">
                    <span className="text-[#52635B]">Sodium / 100g</span>
                    <p className="font-mono font-bold text-[#17251E] mt-0.5">
                      {detailProduct.nutrition.sodium_mg ?? 'N/A'} mg
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAF5] p-3">
                    <span className="text-[#52635B]">Saturated Fat</span>
                    <p className="font-mono font-bold text-[#17251E] mt-0.5">
                      {detailProduct.nutrition.saturated_fat_g ?? 'N/A'} g
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#52635B] mb-2">
                  Ingredients Listed
                </h3>
                <p className="text-sm text-[#17251E] leading-relaxed bg-[#F8FAF5] rounded-xl p-4 border border-[#EEF2EE]">
                  {detailProduct.ingredients_text || 'No ingredient list available in Open Food Facts.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EEF2EE]">
                <a
                  href={detailProduct.product_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:underline"
                >
                  <span>View on Open Food Facts</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleCompare(detailProduct, detailProduct.barcode || detailProduct.product_name);
                      setDetailProduct(null);
                    }}
                    className="rounded-xl bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-4 py-2.5"
                  >
                    Compare This Product
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
