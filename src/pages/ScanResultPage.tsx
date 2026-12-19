import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  GitCompareArrows,
  Heart,
  Languages,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest, getAuthToken } from '../lib/api';
import { t } from '../i18n/translations';
import { RiskGauge } from '../components/RiskGauge';
import { ProtectedImage } from '../components/ProtectedImage';
import { FoodImage } from '../components/FoodImage';
import type { IngredientCategory, ScanReport } from '../types';

const CATEGORY_STYLE: Record<
  IngredientCategory,
  { bg: string; border: string; text: string }
> = {
  sugar: { bg: 'bg-[#FFF7ED]', border: 'border-[#FDBA74]', text: 'text-[#9A3412]' },
  sodium: { bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]', text: 'text-[#1E40AF]' },
  unhealthy_fats: { bg: 'bg-[#FEF2F2]', border: 'border-[#FCA5A5]', text: 'text-[#991B1B]' },
  allergens: { bg: 'bg-[#FAF5FF]', border: 'border-[#D8B4FE]', text: 'text-[#6B21A8]' },
  artificial_additives: { bg: 'bg-[#FDF4FF]', border: 'border-[#F0ABFC]', text: 'text-[#86198F]' },
  unrecognized: { bg: 'bg-[#F3F6F3]', border: 'border-[#D4DFD7]', text: 'text-[#3F4E46]' },
};

const AccordionSection: React.FC<{
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, defaultOpen = true, rightSlot, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FCFDFB] transition-colors"
      >
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-[#17251E]">{title}</h2>
          {subtitle && <p className="text-xs text-[#52635B] mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {rightSlot}
          {open ? (
            <ChevronUp className="w-4 h-4 text-[#52635B]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#52635B]" />
          )}
        </div>
      </button>
      {open && <div className="px-6 pb-6 pt-2 border-t border-[#EEF2EE]">{children}</div>}
    </section>
  );
};

export const ScanResultPage: React.FC = () => {
  const { scanId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { language, setLanguage } = useAuth();
  const { addToCompare } = useCompare();
  const copy = t(language);

  const initialReport = (location.state as { report?: ScanReport } | null)?.report ?? null;
  const [report, setReport] = useState<ScanReport | null>(initialReport);
  const [loading, setLoading] = useState(!initialReport);
  const [error, setError] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [favorited, setFavorited] = useState(false);

  useEffect(() => {
    if (initialReport && String(initialReport.scan_id) === String(scanId)) {
      setReport(initialReport);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest<ScanReport>(`/api/scans/${scanId}`)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load scan report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scanId, initialReport]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleSpeech = () => {
    if (!report || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = language === 'ta' ? report.explanation_ta : report.explanation_en;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    const token = getAuthToken();
    const res = await fetch(`/api/scans/${report.scan_id}/pdf?lang=${language}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `labellens_report_${report.scan_id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveFavorite = async () => {
    if (!report) return;
    try {
      await apiRequest('/api/favorites', {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'scan',
          scan_id: report.scan_id,
          barcode: report.barcode,
          product_name: report.product_name,
          brand: report.brand,
          image_url: report.image_path,
          ingredients_text: report.ingredients.join(', '),
          nutrition: report.nutrition,
          verdict: report.verdict,
          risk_score: report.risk_score,
        }),
      });
      setFavorited(true);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-56 rounded-2xl bg-white border border-[#E3EAE4]" />
        <div className="h-72 rounded-2xl bg-white border border-[#E3EAE4]" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="rounded-2xl bg-white border border-[#E3EAE4] p-8 text-center">
        <p className="text-sm font-semibold text-[#B91C1C]">{error || 'Report not found.'}</p>
        <Link
          to="/history"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {copy.results.backToHistory}
        </Link>
      </div>
    );
  }

  const flaggedFindings = report.findings.filter((f) => f.category !== 'unrecognized');
  const nutritionChartData = [
    { name: 'Sugars (g)', value: report.nutrition.total_sugars_g ?? 0 },
    { name: 'Carbs (g)', value: report.nutrition.carbohydrates_g ?? 0 },
    { name: 'Total Fat (g)', value: report.nutrition.total_fat_g ?? 0 },
    { name: 'Sat Fat (g)', value: report.nutrition.saturated_fat_g ?? 0 },
    { name: 'Protein (g)', value: report.nutrition.protein_g ?? 0 },
  ];

  const activeExplanation = language === 'ta' ? report.explanation_ta : report.explanation_en;

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52635B] hover:text-[#17251E] min-h-[36px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{copy.results.backToHistory}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSaveFavorite()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors ${
              favorited
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[#D4DFD7] bg-white text-[#17251E] hover:bg-[#F1F6F1]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${favorited ? 'fill-[#DC2626]' : 'text-[#176B45]'}`} />
            <span>{favorited ? 'Saved' : 'Favorite'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              addToCompare({
                id: `scan-${report.scan_id}`,
                type: 'scan',
                scanId: report.scan_id,
                product_name: report.product_name,
                brand: report.brand,
                barcode: report.barcode,
                image_url: report.image_path,
              });
              navigate('/compare');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1] min-h-[40px]"
          >
            <GitCompareArrows className="w-3.5 h-3.5 text-[#176B45]" />
            <span>Compare</span>
          </button>

          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1] min-h-[40px]"
          >
            <Languages className="w-3.5 h-3.5 text-[#176B45]" />
            <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
          </button>

          {typeof window !== 'undefined' && 'speechSynthesis' in window && (
            <button
              type="button"
              onClick={handleToggleSpeech}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1] min-h-[40px]"
            >
              {speaking ? (
                <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#176B45]" />
              )}
              <span>{speaking ? copy.results.stopAudio : copy.results.listenSummary}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white px-4 py-2 text-xs font-semibold transition-colors min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{copy.results.downloadPdf}</span>
          </button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-3">
          <div className="rounded-xl overflow-hidden border border-[#E3EAE4] aspect-4/3 bg-[#F8FAF5]">
            <ProtectedImage
              src={report.image_path}
              alt={report.product_name}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635B]">
            <span>{report.brand || 'Packaged Food'}</span>
            {report.barcode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">Barcode {report.barcode}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{new Date(report.created_at).toLocaleDateString()}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E] text-balance">
            {report.product_name}
          </h1>

          <p className="text-sm text-[#17251E] leading-relaxed">{activeExplanation}</p>

          {report.score_factors.length > 0 && (
            <div className="pt-2 space-y-1">
              {report.score_factors.map((sf) => (
                <p key={sf.factor} className="text-xs text-[#52635B]">
                  · {language === 'ta' ? sf.detail_ta : sf.detail_en} (+{sf.points} pts)
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 flex justify-center lg:border-l lg:border-[#EEF2EE] lg:pl-6">
          <RiskGauge
            score={report.risk_score}
            verdict={report.verdict}
            label={copy.results.riskScoreLabel}
            verdictText={copy.verdicts[report.verdict]}
          />
        </div>
      </section>

      {/* Expandable Report Accordion Sections */}
      {report.warnings.length > 0 && (
        <AccordionSection
          title={`${copy.results.warningsTitle} (${report.warnings.length})`}
          subtitle="Triggered from your health conditions and allergies"
          defaultOpen
        >
          <div className="grid md:grid-cols-2 gap-4 pt-2">
            {report.warnings.map((w, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-4 ${
                  w.severity === 'critical'
                    ? 'border-[#FECACA] bg-[#FEF2F2]'
                    : w.severity === 'warning'
                    ? 'border-[#FED7AA] bg-[#FFF7ED]'
                    : 'border-[#E3EAE4] bg-[#F8FAF5]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-[#17251E]">
                  {w.severity === 'critical' ? (
                    <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                  )}
                  <span>{language === 'ta' ? w.title_ta : w.title_en}</span>
                </div>
                <p className="mt-1.5 text-xs text-[#52635B] leading-relaxed">
                  {language === 'ta' ? w.message_ta : w.message_en}
                </p>
              </div>
            ))}
          </div>
        </AccordionSection>
      )}

      <AccordionSection
        title={`${copy.results.extractedListTitle} (${report.findings.length})`}
        subtitle="Color-coded by ingredient awareness category in exact label order"
        defaultOpen
      >
        <div className="pt-2 space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52635B]">
            <span>· Sugar</span>
            <span>· Sodium</span>
            <span>· Fats</span>
            <span>· Allergens</span>
            <span>· Additives</span>
            <span>· Unrecognized</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {report.findings.map((f) => {
              const st = CATEGORY_STYLE[f.category] || CATEGORY_STYLE.unrecognized;
              return (
                <span
                  key={`${f.position_index}-${f.ingredient_text}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${st.bg} ${st.border} ${st.text}`}
                >
                  <span className="font-mono text-[11px] opacity-75">#{f.position_index}</span>
                  <span>{f.ingredient_text}</span>
                </span>
              );
            })}
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        title={`${copy.results.hiddenIngredientsTitle} (${flaggedFindings.length})`}
        subtitle="Aliases normalized via exact, fuzzy, and n-gram matching"
        defaultOpen
      >
        {flaggedFindings.length === 0 ? (
          <p className="text-xs text-[#52635B] pt-2">No hidden harmful aliases matched in the alias dictionary.</p>
        ) : (
          <div className="divide-y divide-[#EEF2EE] pt-1">
            {flaggedFindings.map((f) => {
              const st = CATEGORY_STYLE[f.category];
              return (
                <div key={`${f.position_index}-${f.ingredient_text}`} className="py-3.5 first:pt-2 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#17251E]">
                        #{f.position_index} {f.ingredient_text}
                      </p>
                      <p className="text-xs text-[#52635B] mt-0.5">
                        <span className={`font-semibold ${st.text}`}>{copy.categories[f.category]}</span>
                        {' · '}
                        <span>{f.canonical_name}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-xs font-semibold text-[#176B45] tabular-nums">
                        {Math.round(f.confidence * 100)}%
                      </span>
                      <p className="text-[11px] text-[#52635B]">{f.match_method}</p>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-[#52635B] leading-relaxed">
                    {language === 'ta' ? f.explanation_ta : f.explanation_en}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </AccordionSection>

      <AccordionSection
        title={copy.results.splittingTitle}
        subtitle="Position-weighted detection when multiple aliases mask dominant sugar, sodium, or fats"
        defaultOpen
      >
        {report.splitting_groups.length === 0 ? (
          <p className="text-xs text-[#52635B] pt-2">{copy.results.noSplitting}</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4 pt-2">
            {report.splitting_groups.map((grp) => (
              <div
                key={grp.category}
                className={`rounded-xl border p-4 ${
                  grp.flagged ? 'border-[#FED7AA] bg-[#FFF7ED]' : 'border-[#E3EAE4] bg-[#F8FAF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#17251E]">
                    {language === 'ta' ? grp.category_label_ta : grp.category_label_en}
                  </p>
                  <span
                    className={`text-xs font-semibold ${
                      grp.flagged ? 'text-[#B45309]' : 'text-[#52635B]'
                    }`}
                  >
                    {grp.flagged ? 'Splitting Pattern Flagged' : 'Within Normal Order'}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#52635B] tabular-nums">
                  <span>Aliases: {grp.alias_count}</span>
                  <span>·</span>
                  <span>
                    {copy.results.combinedWeight}: {grp.combined_weight.toFixed(2)}
                  </span>
                  <span>·</span>
                  <span>
                    {copy.results.effectiveRank}: #{grp.effective_rank} (from #{grp.original_top_rank})
                  </span>
                </div>

                <p className="mt-2 text-xs text-[#17251E] leading-relaxed">
                  {language === 'ta' ? grp.explanation_ta : grp.explanation_en}
                </p>
              </div>
            ))}
          </div>
        )}
      </AccordionSection>

      <AccordionSection
        title={copy.results.nutritionTitle}
        subtitle="Macro and sodium breakdown extracted from nutrition table"
        defaultOpen
      >
        <div className="pt-2 space-y-5">
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart data={nutritionChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2EE" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#52635B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#28A66A" radius={[6, 6, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#EEF2EE] text-xs">
            <div>
              <span className="text-[#52635B]">Calories</span>
              <p className="font-mono font-bold text-[#17251E] tabular-nums">
                {report.nutrition.calories_kcal ?? 'N/A'} kcal
              </p>
            </div>
            <div>
              <span className="text-[#52635B]">Total Sugars</span>
              <p className="font-mono font-bold text-[#17251E] tabular-nums">
                {report.nutrition.total_sugars_g ?? 'N/A'} g
              </p>
            </div>
            <div>
              <span className="text-[#52635B]">Sodium</span>
              <p className="font-mono font-bold text-[#17251E] tabular-nums">
                {report.nutrition.sodium_mg ?? 'N/A'} mg
              </p>
            </div>
            <div>
              <span className="text-[#52635B]">Trans Fat</span>
              <p className="font-mono font-bold text-[#17251E] tabular-nums">
                {report.nutrition.trans_fat_g ?? 'N/A'} g
              </p>
            </div>
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        title={copy.results.authenticityTitle}
        subtitle={language === 'ta' ? report.authenticity.summary_ta : report.authenticity.summary_en}
        defaultOpen
        rightSlot={
          <span
            className={`font-mono text-xs font-bold tabular-nums ${
              report.authenticity_score <= 20
                ? 'text-[#16A34A]'
                : report.authenticity_score <= 50
                ? 'text-[#D97706]'
                : 'text-[#DC2626]'
            }`}
          >
            {copy.results.authenticityScoreLabel}: {report.authenticity_score}/100
          </span>
        }
      >
        <div className="divide-y divide-[#EEF2EE] pt-1">
          {report.authenticity.checks.map((chk) => (
            <div key={chk.id} className="py-2.5 flex items-start gap-3">
              {chk.status === 'passed' ? (
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" />
              ) : chk.status === 'failed' ? (
                <AlertTriangle className="w-4 h-4 text-[#DC2626] mt-0.5 shrink-0" />
              ) : (
                <span className="w-4 h-4 text-center text-[10px] font-mono text-[#52635B] mt-0.5 shrink-0">—</span>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#17251E]">
                  {language === 'ta' ? chk.name_ta : chk.name_en}
                </p>
                <p className="text-xs text-[#52635B] mt-0.5">
                  {language === 'ta' ? chk.detail_ta : chk.detail_en}
                </p>
              </div>
            </div>
          ))}
        </div>
      </AccordionSection>

      {/* Healthier Alternatives (Open Food Facts) */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden">
        <div className="relative h-36 sm:h-44">
          <img
            src="/src/assets/images/healthy_alternatives_banner_1797091863018.jpg"
            alt="Wholesome natural food alternatives"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#103824]/85 via-[#103824]/55 to-transparent flex items-center px-6 sm:px-8">
            <div className="text-white max-w-xl">
              <h2 className="font-display text-lg sm:text-xl font-bold">{copy.results.alternativesTitle}</h2>
              <p className="text-xs text-white/85 mt-1">
                Lower-sugar, higher-Nutri-Score packaged comparisons indexed from Open Food Facts.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6">
          {report.alternatives.length === 0 ? (
            <p className="text-xs text-[#52635B]">{copy.results.noAlternatives}</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {report.alternatives.map((alt, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E3EAE4] overflow-hidden flex flex-col justify-between bg-[#FCFDFB]"
                >
                  <div>
                    <div className="aspect-4/3 bg-white border-b border-[#EEF2EE] overflow-hidden">
                      <FoodImage
                        src={alt.image_url}
                        alt={alt.product_name}
                        category="healthy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#176B45] font-semibold">
                        <span>Nutri-Score {alt.nutriscore_grade}</span>
                        <a
                          href={alt.product_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View ${alt.product_name} on Open Food Facts`}
                          className="hover:opacity-75"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-[#17251E] line-clamp-2">{alt.product_name}</p>
                      <p className="text-xs text-[#52635B] mt-0.5 truncate">{alt.brand}</p>
                      <p className="mt-2 text-[11px] text-[#52635B] tabular-nums">
                        {language === 'ta' ? alt.reason_ta : alt.reason_en}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 border-t border-[#EEF2EE] flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        addToCompare({
                          id: `alt-${alt.product_name}-${idx}`,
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
                      className="font-semibold text-[#176B45] hover:underline"
                    >
                      Compare
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void apiRequest('/api/favorites', {
                          method: 'POST',
                          body: JSON.stringify({
                            source_type: 'openfoodfacts',
                            product_name: alt.product_name,
                            brand: alt.brand,
                            category: 'healthy',
                            image_url: alt.image_url || '',
                            nutrition: {
                              total_sugars_g: alt.sugars_100g,
                              sodium_mg: alt.sodium_mg_100g,
                            },
                            product_url: alt.product_url,
                          }),
                        });
                      }}
                      className="font-semibold text-[#52635B] hover:text-[#DC2626]"
                    >
                      + Favorite
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
