import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, GitCompareArrows, Heart, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { ProtectedImage } from '../components/ProtectedImage';
import type { ScanSummaryItem } from '../types';

export const HistoryPage: React.FC = () => {
  const { language } = useAuth();
  const { addToCompare } = useCompare();
  const navigate = useNavigate();
  const copy = t(language);

  const [scans, setScans] = useState<ScanSummaryItem[]>([]);
  const [search, setSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'SAFE' | 'CAUTION' | 'AVOID'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [savedFavIds, setSavedFavIds] = useState<Record<number, boolean>>({});

  const loadScans = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (verdictFilter !== 'ALL') params.set('verdict', verdictFilter);
      const res = await apiRequest<{ scans: ScanSummaryItem[] }>(`/api/scans?${params.toString()}`);
      setScans(res.scans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scan history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadScans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdictFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadScans();
  };

  const handleDelete = async (scanId: number) => {
    setDeletingId(scanId);
    try {
      await apiRequest(`/api/scans/${scanId}`, { method: 'DELETE' });
      setScans((prev) => prev.filter((s) => s.scan_id !== scanId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete scan.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveFavorite = async (scan: ScanSummaryItem) => {
    try {
      await apiRequest('/api/favorites', {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'scan',
          scan_id: scan.scan_id,
          barcode: scan.barcode,
          product_name: scan.product_name,
          brand: scan.brand,
          image_url: scan.image_path,
          verdict: scan.verdict,
          risk_score: scan.risk_score,
        }),
      });
      setSavedFavIds((prev) => ({ ...prev, [scan.scan_id]: true }));
    } catch {
      // ignore
    }
  };

  const verdictLabel = (v: 'SAFE' | 'CAUTION' | 'AVOID') => {
    if (v === 'SAFE') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          SAFE
        </span>
      );
    }
    if (v === 'CAUTION') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
          <AlertTriangle className="w-3.5 h-3.5" />
          CAUTION
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
        <ShieldAlert className="w-3.5 h-3.5" />
        AVOID
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.history.title}</h1>
          <p className="mt-1 text-sm text-[#52635B]">{copy.history.subtitle}</p>
        </div>
        <Link
          to="/scan"
          className="inline-flex items-center justify-center rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-xs px-4 py-2.5 min-h-[40px] whitespace-nowrap self-start"
        >
          + {copy.nav.quickScan}
        </Link>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl bg-white border border-[#E3EAE4] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#52635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.history.searchPlaceholder}
            className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] pl-10 pr-4 py-2 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[42px]"
          />
        </form>

        <div className="flex items-center gap-1 p-1 bg-[#F1F6F1] rounded-xl self-start">
          {(['ALL', 'SAFE', 'CAUTION', 'AVOID'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setVerdictFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[34px] ${
                verdictFilter === tab
                  ? 'bg-white text-[#17251E] shadow-xs'
                  : 'text-[#52635B] hover:text-[#17251E]'
              }`}
            >
              {tab === 'ALL' ? copy.history.all : tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-white border border-[#E3EAE4]" />
          ))}
        </div>
      ) : scans.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E3EAE4] p-10 text-center">
          <p className="text-sm text-[#52635B]">{copy.history.empty}</p>
          <Link
            to="/scan"
            className="mt-4 inline-flex items-center rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2.5 min-h-[40px]"
          >
            {copy.dashboard.scanFirstBtn}
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {scans.map((scan) => (
            <article
              key={scan.scan_id}
              className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden flex flex-col justify-between hover:border-[#28A66A] transition-colors"
            >
              <div>
                <div className="aspect-16/9 bg-[#F8FAF5] border-b border-[#EEF2EE] overflow-hidden">
                  <ProtectedImage
                    src={scan.image_path}
                    alt={scan.product_name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#52635B]">
                    <span className="truncate">{scan.brand || 'Packaged Food'}</span>
                    <span className="tabular-nums shrink-0">
                      {new Date(scan.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-base font-bold text-[#17251E] line-clamp-1">
                    {scan.product_name}
                  </h2>

                  <div className="mt-3 flex items-center justify-between">
                    {verdictLabel(scan.verdict)}
                    <span className="font-mono text-sm font-bold text-[#17251E] tabular-nums">
                      {scan.risk_score}/100
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#EEF2EE] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/results/${scan.scan_id}`)}
                  className="text-xs font-semibold text-[#176B45] hover:underline min-h-[36px]"
                >
                  {copy.history.viewReport}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Save to Favorites"
                    onClick={() => void handleSaveFavorite(scan)}
                    className="p-2 rounded-lg text-[#52635B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Heart className={`w-3.5 h-3.5 ${savedFavIds[scan.scan_id] ? 'fill-[#DC2626] text-[#DC2626]' : ''}`} />
                  </button>
                  <button
                    type="button"
                    title="Compare"
                    onClick={() => {
                      addToCompare({
                        id: `scan-${scan.scan_id}`,
                        type: 'scan',
                        scanId: scan.scan_id,
                        product_name: scan.product_name,
                        brand: scan.brand,
                        barcode: scan.barcode,
                        image_url: scan.image_path,
                      });
                      navigate('/compare');
                    }}
                    className="p-2 rounded-lg text-[#52635B] hover:text-[#176B45] hover:bg-[#EEF5F0]"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === scan.scan_id}
                    onClick={() => void handleDelete(scan.scan_id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#52635B] hover:text-[#DC2626] min-h-[36px] px-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{copy.history.deleteScan}</span>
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
