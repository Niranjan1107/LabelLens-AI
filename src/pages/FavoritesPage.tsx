import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Heart,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { FoodImage } from '../components/FoodImage';
import { ProtectedImage } from '../components/ProtectedImage';
import type { FavoriteItem } from '../types';

export const FavoritesPage: React.FC = () => {
  const { language } = useAuth();
  const { addToCompare } = useCompare();
  const navigate = useNavigate();
  const copy = t(language);

  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFavorites = async (q = search) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      const res = await apiRequest<{ favorites: FavoriteItem[] }>(
        `/api/favorites?${params.toString()}`
      );
      setFavorites(res.favorites);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load favorites.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFavorites('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRemove = async (favId: number) => {
    try {
      await apiRequest(`/api/favorites/${favId}`, { method: 'DELETE' });
      setFavorites((prev) => prev.filter((f) => f.favorite_id !== favId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove favorite.');
    }
  };

  const verdictBadge = (v: FavoriteItem['verdict'], score: number | null) => {
    if (!v) return null;
    if (v === 'SAFE') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] tabular-nums">
          <CheckCircle2 className="w-3.5 h-3.5" />
          SAFE {score !== null ? `· ${score}/100` : ''}
        </span>
      );
    }
    if (v === 'CAUTION') {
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
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.favorites.title}</h1>
          <p className="mt-1 text-sm text-[#52635B]">{copy.favorites.subtitle}</p>
        </div>
        <Link
          to="/explorer"
          className="inline-flex items-center justify-center rounded-xl bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-4 py-2.5 min-h-[40px] self-start"
        >
          Browse Food Explorer
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadFavorites(search);
        }}
        className="rounded-2xl bg-white border border-[#E3EAE4] p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#52635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.favorites.searchPlaceholder}
            className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] pl-10 pr-4 py-2 text-sm min-h-[42px]"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#176B45] text-white text-xs font-semibold px-5 py-2 min-h-[42px]"
        >
          Filter
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-white border border-[#E3EAE4]" />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-10 text-center space-y-3">
          <Heart className="w-8 h-8 text-[#28A66A] mx-auto opacity-80" />
          <p className="text-sm font-semibold text-[#17251E]">No saved favorites yet</p>
          <p className="text-xs text-[#52635B] max-w-md mx-auto">
            Bookmark scanned food labels, healthier alternatives, or Open Food Facts items to revisit or compare them anytime.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/explorer"
              className="rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2.5"
            >
              Explore Foods
            </Link>
            <Link
              to="/scan"
              className="rounded-xl border border-[#D4DFD7] text-[#17251E] text-xs font-semibold px-4 py-2.5"
            >
              Scan Label
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {favorites.map((fav) => (
            <article
              key={fav.favorite_id}
              className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden flex flex-col justify-between hover:border-[#28A66A] transition-colors"
            >
              <div>
                <div className="aspect-16/10 bg-[#F8FAF5] border-b border-[#EEF2EE] overflow-hidden">
                  {fav.image_url?.startsWith('/api/') ? (
                    <ProtectedImage
                      src={fav.image_url}
                      alt={fav.product_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FoodImage
                      src={fav.image_url}
                      alt={fav.product_name}
                      category={fav.category || 'healthy'}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#52635B]">
                    <span className="truncate">{fav.brand || 'Packaged Food'}</span>
                    <span className="tabular-nums">{new Date(fav.created_at).toLocaleDateString()}</span>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#17251E] line-clamp-2">
                    {fav.product_name}
                  </h2>
                  {verdictBadge(fav.verdict, fav.risk_score)}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#EEF2EE] flex items-center justify-between gap-2 text-xs">
                {fav.scan_id ? (
                  <Link
                    to={`/results/${fav.scan_id}`}
                    className="font-semibold text-[#176B45] hover:underline"
                  >
                    View Report
                  </Link>
                ) : fav.product_url ? (
                  <a
                    href={fav.product_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#176B45] hover:underline"
                  >
                    <span>Open Food Facts</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      addToCompare({
                        id: fav.scan_id ? `scan-${fav.scan_id}` : `fav-${fav.favorite_id}`,
                        type: fav.scan_id ? 'scan' : 'product',
                        scanId: fav.scan_id ?? undefined,
                        product_name: fav.product_name,
                        brand: fav.brand,
                        barcode: fav.barcode,
                        image_url: fav.image_url,
                        ingredients_text: fav.ingredients_text,
                        nutrition: fav.nutrition,
                      });
                      navigate('/compare');
                    }}
                    title="Compare"
                    className="p-2 rounded-lg text-[#52635B] hover:text-[#176B45] hover:bg-[#EEF5F0]"
                  >
                    <GitCompareArrows className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(fav.favorite_id)}
                    title="Remove from favorites"
                    className="p-2 rounded-lg text-[#52635B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
