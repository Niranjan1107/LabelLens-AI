import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Camera, ExternalLink, GitCompareArrows, Heart, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { FoodImage } from '../components/FoodImage';
import { ProtectedImage } from '../components/ProtectedImage';
import type { ExplorerProduct, RecommendationsResponse } from '../types';

export const RecommendationsPage: React.FC = () => {
  const { language } = useAuth();
  const { addToCompare } = useCompare();
  const navigate = useNavigate();
  const copy = t(language);

  const [data, setData] = useState<RecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favSaved, setFavSaved] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    apiRequest<RecommendationsResponse>('/api/recommendations')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load recommendations.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const saveFavorite = async (
    key: string,
    payload: {
      product_name: string;
      brand: string;
      image_url: string;
      product_url: string;
      nutrition?: ExplorerProduct['nutrition'];
    }
  ) => {
    try {
      await apiRequest('/api/favorites', {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'openfoodfacts',
          category: 'healthy',
          ...payload,
        }),
      });
      setFavSaved((prev) => ({ ...prev, [key]: true }));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-7">
      {/* Lifestyle Banner */}
      <section className="rounded-3xl bg-white border border-[#E3EAE4] overflow-hidden grid md:grid-cols-12 items-center">
        <div className="md:col-span-7 p-6 sm:p-8 space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#176B45]">
            <Sparkles className="w-4 h-4" />
            <span>Open Food Facts Powered</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">
            {copy.recommendations.title}
          </h1>
          <p className="text-sm text-[#52635B] leading-relaxed">{copy.recommendations.subtitle}</p>
        </div>
        <div className="md:col-span-5 h-52 md:h-full">
          <img
            src="/src/assets/images/lifestyle_choosing_snacks_1797094215870.jpg"
            alt="Friends choosing healthier packaged snacks and whole almonds"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-48 rounded-2xl bg-white border border-[#E3EAE4]" />
          <div className="h-48 rounded-2xl bg-white border border-[#E3EAE4]" />
        </div>
      ) : (
        <>
          {/* Scan-Based Healthier Swaps */}
          {data && data.scanBasedRecommendations.length > 0 ? (
            <section className="space-y-5">
              <h2 className="font-display text-lg font-bold text-[#17251E]">
                Tailored Swaps For Your Scanned Products
              </h2>

              {data.scanBasedRecommendations.map((group) => (
                <div
                  key={group.scan_id}
                  className="rounded-2xl bg-white border border-[#E3EAE4] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EEF2EE]">
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E3EAE4] bg-[#F8FAF5] shrink-0">
                        <ProtectedImage
                          src={group.scanned_image_path}
                          alt={group.scanned_product_name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <p className="text-xs text-[#52635B]">
                          Your Scanned Product · {group.scanned_verdict} ({group.scanned_risk_score}/100)
                        </p>
                        <h3 className="font-display text-base font-bold text-[#17251E]">
                          {group.scanned_product_name}
                        </h3>
                        <p className="text-xs text-[#52635B] tabular-nums">
                          Sugars: {group.scanned_sugars_100g ?? 'N/A'}g · Sodium:{' '}
                          {group.scanned_sodium_mg_100g ?? 'N/A'}mg
                        </p>
                      </div>
                    </div>
                    <Link
                      to={`/results/${group.scan_id}`}
                      className="text-xs font-semibold text-[#176B45] hover:underline"
                    >
                      View Original Scan →
                    </Link>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {group.alternatives.map((alt, idx) => {
                      const favKey = `${group.scan_id}-${idx}`;
                      return (
                        <div
                          key={favKey}
                          className="rounded-xl border border-[#E3EAE4] bg-[#FCFDFB] overflow-hidden flex flex-col justify-between"
                        >
                          <div>
                            <div className="aspect-16/10 bg-white border-b border-[#EEF2EE] overflow-hidden">
                              <FoodImage
                                src={alt.image_url}
                                alt={alt.product_name}
                                category="healthy"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-4 space-y-1.5">
                              <div className="flex items-center justify-between text-xs text-[#176B45] font-semibold">
                                <span>Nutri-Score {alt.nutriscore_grade}</span>
                                <a
                                  href={alt.product_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label="Open product page"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                              <p className="font-display text-sm font-bold text-[#17251E] line-clamp-2">
                                {alt.product_name}
                              </p>
                              <p className="text-xs text-[#52635B] truncate">{alt.brand}</p>
                              <p className="text-xs text-[#17251E] pt-1 leading-relaxed">
                                {language === 'ta' ? alt.reason_ta : alt.reason_en}
                              </p>
                            </div>
                          </div>

                          <div className="px-4 py-2.5 border-t border-[#EEF2EE] flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                addToCompare({
                                  id: `scan-${group.scan_id}`,
                                  type: 'scan',
                                  scanId: group.scan_id,
                                  product_name: group.scanned_product_name,
                                  brand: group.scanned_brand,
                                  image_url: group.scanned_image_path,
                                });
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
                              className="inline-flex items-center gap-1 font-semibold text-[#176B45] hover:underline"
                            >
                              <GitCompareArrows className="w-3.5 h-3.5" />
                              <span>Compare Both</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void saveFavorite(favKey, {
                                  product_name: alt.product_name,
                                  brand: alt.brand,
                                  image_url: alt.image_url || '',
                                  product_url: alt.product_url,
                                  nutrition: {
                                    calories_kcal: null,
                                    total_fat_g: null,
                                    saturated_fat_g: null,
                                    trans_fat_g: null,
                                    carbohydrates_g: null,
                                    total_sugars_g: alt.sugars_100g,
                                    added_sugars_g: null,
                                    protein_g: null,
                                    sodium_mg: alt.sodium_mg_100g,
                                    salt_g: null,
                                    serving_size_g: 100,
                                  },
                                })
                              }
                              className="p-1.5 rounded-lg text-[#52635B] hover:text-[#DC2626]"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  favSaved[favKey] ? 'fill-[#DC2626] text-[#DC2626]' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          ) : (
            <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#17251E]">
                  Scan a label for 1-to-1 alternative swaps
                </h2>
                <p className="text-xs text-[#52635B] mt-1">
                  Once you scan packaged snacks, beverages, or cereals, LabelLens pairs each item with lower-sugar, higher-Nutri-Score replacements.
                </p>
              </div>
              <Link
                to="/scan"
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2.5 whitespace-nowrap self-start sm:self-center"
              >
                <Camera className="w-4 h-4" />
                <span>Scan Food Label</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </section>
          )}

          {/* Healthy Nutri-Score A Staples from Open Food Facts */}
          {data && data.healthyCatalog.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-lg font-bold text-[#17251E]">
                Nutri-Score A Wholesome Staples (Open Food Facts)
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {data.healthyCatalog.map((item, idx) => {
                  const key = `healthy-${item.barcode || idx}`;
                  return (
                    <div
                      key={key}
                      className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-4/3 bg-[#F8FAF5] border-b border-[#EEF2EE] overflow-hidden">
                          <FoodImage
                            src={item.image_url}
                            alt={item.product_name}
                            category="healthy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-4 space-y-1">
                          <p className="text-xs font-semibold text-[#176B45]">
                            Nutri-Score {item.nutriscore_grade || 'A'}
                          </p>
                          <h3 className="font-display text-sm font-bold text-[#17251E] line-clamp-2">
                            {item.product_name}
                          </h3>
                          <p className="text-xs text-[#52635B] truncate">{item.brand}</p>
                          <p className="text-[11px] text-[#52635B] tabular-nums pt-1">
                            Sugar: {item.nutrition.total_sugars_g ?? 'N/A'}g · Sodium:{' '}
                            {item.nutrition.sodium_mg ?? 'N/A'}mg
                          </p>
                        </div>
                      </div>

                      <div className="px-4 py-2.5 border-t border-[#EEF2EE] flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            addToCompare({
                              id: key,
                              type: 'product',
                              product_name: item.product_name,
                              brand: item.brand,
                              barcode: item.barcode,
                              image_url: item.image_url,
                              ingredients_text: item.ingredients_text,
                              nutrition: item.nutrition,
                            });
                            navigate('/compare');
                          }}
                          className="font-semibold text-[#176B45] hover:underline"
                        >
                          Compare
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void saveFavorite(key, {
                              product_name: item.product_name,
                              brand: item.brand,
                              image_url: item.image_url,
                              product_url: item.product_url,
                              nutrition: item.nutrition,
                            })
                          }
                          className="p-1.5 rounded-lg text-[#52635B] hover:text-[#DC2626]"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              favSaved[key] ? 'fill-[#DC2626] text-[#DC2626]' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
