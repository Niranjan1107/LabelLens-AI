import { Router } from 'express';
import { db } from '../db/database.ts';
import { AuthenticatedRequest, requireAuth } from '../auth/auth.ts';
import { cleanIngredientTokens } from '../ai/ocrExtractor.ts';
import { detectIngredientAliases } from '../ai/aliasEngine.ts';
import { detectIngredientSplitting } from '../ai/splittingDetector.ts';
import { calculatePersonalizedRiskScore } from '../ai/riskScorer.ts';
import type { HealthProfileInput, HealthierAlternative, NutritionPer100g } from '../ai/types.ts';

export const explorerRouter = Router();

interface OFFProductRaw {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  categories_tags?: string[];
  image_front_url?: string;
  image_front_small_url?: string;
  image_small_url?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
  nutriscore_grade?: string;
  url?: string;
  nutriments?: {
    'energy-kcal_100g'?: number;
    fat_100g?: number;
    'saturated-fat_100g'?: number;
    'trans-fat_100g'?: number;
    carbohydrates_100g?: number;
    sugars_100g?: number;
    proteins_100g?: number;
    sodium_100g?: number;
    salt_100g?: number;
  };
}

export interface ExplorerProduct {
  barcode: string;
  product_name: string;
  brand: string;
  category: string;
  image_url: string;
  ingredients_text: string;
  nutriscore_grade: string | null;
  product_url: string;
  nutrition: NutritionPer100g;
  analyzed: boolean;
  risk_score: number | null;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID' | null;
  source: 'openfoodfacts' | 'user_scan';
  scan_id?: number;
}

const CATEGORY_MAP: Record<string, { tag: string; fallbackQuery: string; fallbackImg: string }> = {
  snacks: {
    tag: 'salty-snacks',
    fallbackQuery: 'chips snack',
    fallbackImg: '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
  },
  biscuits: {
    tag: 'biscuits-and-cakes',
    fallbackQuery: 'biscuits cookies',
    fallbackImg: '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
  },
  chocolates: {
    tag: 'chocolates',
    fallbackQuery: 'chocolate bar',
    fallbackImg: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  },
  drinks: {
    tag: 'beverages',
    fallbackQuery: 'fruit juice beverage',
    fallbackImg: '/src/assets/images/food_drinks_noodles_1797094214674.jpg',
  },
  cereals: {
    tag: 'breakfast-cereals',
    fallbackQuery: 'oat breakfast cereal',
    fallbackImg: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  },
  bakery: {
    tag: 'breads',
    fallbackQuery: 'whole wheat bread',
    fallbackImg: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  },
  instant: {
    tag: 'instant-noodles',
    fallbackQuery: 'instant noodles',
    fallbackImg: '/src/assets/images/food_drinks_noodles_1797094214674.jpg',
  },
  healthy: {
    tag: 'nuts',
    fallbackQuery: 'almonds oats muesli',
    fallbackImg: '/src/assets/images/food_nuts_healthy_1797094215757.jpg',
  },
};

function getUserHealthProfile(userId: number): HealthProfileInput {
  const row = db
    .prepare('SELECT age, weight, health_conditions, allergies FROM health_profiles WHERE user_id = ?')
    .get(userId) as
    | { age: number | null; weight: number | null; health_conditions: string; allergies: string }
    | undefined;
  if (!row) {
    return { age: null, weight: null, healthConditions: [], allergies: [] };
  }
  return {
    age: row.age,
    weight: row.weight,
    healthConditions: JSON.parse(row.health_conditions || '[]') as string[],
    allergies: JSON.parse(row.allergies || '[]') as string[],
  };
}

function mapRawOffProduct(p: OFFProductRaw, categoryKey: string): ExplorerProduct | null {
  const name = (p.product_name_en || p.product_name || '').trim();
  if (name.length < 2) return null;

  const fallbackImg =
    CATEGORY_MAP[categoryKey]?.fallbackImg || '/src/assets/images/food_biscuits_snacks_1797094215810.jpg';
  const n = p.nutriments ?? {};
  const sodiumMg =
    typeof n.sodium_100g === 'number'
      ? Math.round(n.sodium_100g * 1000)
      : typeof n.salt_100g === 'number'
      ? Math.round(n.salt_100g * 400)
      : null;

  const nutrition: NutritionPer100g = {
    calories_kcal: typeof n['energy-kcal_100g'] === 'number' ? Math.round(n['energy-kcal_100g']) : null,
    total_fat_g: typeof n.fat_100g === 'number' ? Number(n.fat_100g.toFixed(1)) : null,
    saturated_fat_g: typeof n['saturated-fat_100g'] === 'number' ? Number(n['saturated-fat_100g'].toFixed(1)) : null,
    trans_fat_g: typeof n['trans-fat_100g'] === 'number' ? Number(n['trans-fat_100g'].toFixed(2)) : null,
    carbohydrates_g: typeof n.carbohydrates_100g === 'number' ? Number(n.carbohydrates_100g.toFixed(1)) : null,
    total_sugars_g: typeof n.sugars_100g === 'number' ? Number(n.sugars_100g.toFixed(1)) : null,
    added_sugars_g: null,
    protein_g: typeof n.proteins_100g === 'number' ? Number(n.proteins_100g.toFixed(1)) : null,
    sodium_mg: sodiumMg,
    salt_g: typeof n.salt_100g === 'number' ? Number(n.salt_100g.toFixed(2)) : null,
    serving_size_g: 100,
  };

  const barcode = (p.code || '').replace(/[^0-9]/g, '');
  const ingredientsText = (p.ingredients_text_en || p.ingredients_text || '').trim();

  if (barcode && ingredientsText) {
    try {
      db.prepare(
        `INSERT INTO products_cache (barcode, product_name, ingredients, nutrition_json, cached_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(barcode) DO UPDATE SET
           product_name = excluded.product_name,
           ingredients = excluded.ingredients,
           nutrition_json = excluded.nutrition_json,
           cached_at = datetime('now')`
      ).run(barcode, name, ingredientsText, JSON.stringify(nutrition));
    } catch {
      // ignore cache write issues
    }
  }

  return {
    barcode,
    product_name: name,
    brand: (p.brands || 'Open Food Facts Registry').split(',')[0].trim(),
    category: categoryKey,
    image_url: p.image_front_url || p.image_front_small_url || p.image_small_url || fallbackImg,
    ingredients_text: ingredientsText,
    nutriscore_grade: p.nutriscore_grade ? p.nutriscore_grade.toUpperCase() : null,
    product_url:
      p.url || (barcode ? `https://world.openfoodfacts.org/product/${barcode}` : 'https://world.openfoodfacts.org'),
    nutrition,
    analyzed: false,
    risk_score: null,
    verdict: null,
    source: 'openfoodfacts',
  };
}

async function fetchOpenFoodFactsProducts(categoryKey: string, query: string): Promise<ExplorerProduct[]> {
  const cfg = CATEGORY_MAP[categoryKey] || CATEGORY_MAP.snacks;
  const searchQuery = query.trim();

  let url: string;
  if (searchQuery) {
    url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      searchQuery
    )}&search_simple=1&action=process&json=1&page_size=16`;
  } else {
    url = `https://world.openfoodfacts.org/cgi/search.pl?tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(
      cfg.tag
    )}&search_simple=1&action=process&json=1&page_size=16&sort_by=unique_scans_n`;
  }

  if (categoryKey === 'healthy' && !searchQuery) {
    url += '&nutriscore_grade=a';
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'LabelLens/1.0 (food-awareness-project)' },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: OFFProductRaw[] };
    const rawList = Array.isArray(data.products) ? data.products : [];
    const mapped = rawList
      .map((item) => mapRawOffProduct(item, categoryKey))
      .filter((item): item is ExplorerProduct => item !== null)
      .slice(0, 12);
    return mapped;
  } catch {
    return [];
  }
}

// 1. Food Explorer Products (Open Food Facts + matching user scan verdicts where available)
explorerRouter.get('/explorer/products', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.userId;
    const categoryKey = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : 'snacks';
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const products = await fetchOpenFoodFactsProducts(categoryKey, query);

    // Attach verified LabelLens risk verdicts ONLY if this user actually scanned a matching barcode
    const userScans = db
      .prepare(
        "SELECT scan_id, barcode, risk_score, verdict FROM scans WHERE user_id = ? AND barcode != '' ORDER BY datetime(created_at) DESC"
      )
      .all(userId) as Array<{ scan_id: number; barcode: string; risk_score: number; verdict: 'SAFE' | 'CAUTION' | 'AVOID' }>;

    const scanByBarcode = new Map<string, { scan_id: number; risk_score: number; verdict: 'SAFE' | 'CAUTION' | 'AVOID' }>();
    for (const s of userScans) {
      if (!scanByBarcode.has(s.barcode)) {
        scanByBarcode.set(s.barcode, s);
      }
    }

    const enriched = products.map((p) => {
      const match = p.barcode ? scanByBarcode.get(p.barcode) : undefined;
      if (match) {
        return {
          ...p,
          analyzed: true,
          risk_score: match.risk_score,
          verdict: match.verdict,
          scan_id: match.scan_id,
        };
      }
      return p;
    });

    res.json({
      category: categoryKey,
      products: enriched,
      sourceNotice: 'Product catalog data sourced live from Open Food Facts.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load explorer products.';
    res.status(500).json({ error: msg });
  }
});

// 2. Real On-Demand Ingredient Analysis for a fetched Open Food Facts product
explorerRouter.post('/explorer/analyze-product', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const { ingredients_text, nutrition } = req.body ?? {};

  if (typeof ingredients_text !== 'string' || ingredients_text.trim().length < 3) {
    res.status(400).json({
      error: 'This product does not list readable ingredient text in Open Food Facts. Upload a label photo to analyze.',
    });
    return;
  }

  const rawTokens = ingredients_text
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const cleaned = cleanIngredientTokens(rawTokens);

  if (cleaned.length === 0) {
    res.status(400).json({ error: 'No analyzable ingredient tokens found for this product.' });
    return;
  }

  const findings = detectIngredientAliases(cleaned);
  const { groups: splittingGroups, updatedFindings } = detectIngredientSplitting(findings);
  const profile = getUserHealthProfile(userId);
  const normNutrition: NutritionPer100g = {
    calories_kcal: nutrition?.calories_kcal ?? null,
    total_fat_g: nutrition?.total_fat_g ?? null,
    saturated_fat_g: nutrition?.saturated_fat_g ?? null,
    trans_fat_g: nutrition?.trans_fat_g ?? null,
    carbohydrates_g: nutrition?.carbohydrates_g ?? null,
    total_sugars_g: nutrition?.total_sugars_g ?? null,
    added_sugars_g: nutrition?.added_sugars_g ?? null,
    protein_g: nutrition?.protein_g ?? null,
    sodium_mg: nutrition?.sodium_mg ?? null,
    salt_g: nutrition?.salt_g ?? null,
    serving_size_g: 100,
  };

  const risk = calculatePersonalizedRiskScore({
    nutrition: normNutrition,
    findings: updatedFindings,
    splittingGroups,
    profile,
  });

  res.json({
    analyzed: true,
    ingredients: cleaned,
    findings: updatedFindings,
    splitting_groups: splittingGroups,
    risk_score: risk.risk_score,
    verdict: risk.verdict,
    warnings: risk.warnings,
    factors: risk.factors,
    explanation_en: risk.explanation_en,
    explanation_ta: risk.explanation_ta,
  });
});

// 3. Product Comparison (Side-by-side Personalized Analysis)
interface CompareInputItem {
  type: 'scan' | 'product';
  scanId?: number;
  product?: {
    product_name: string;
    brand?: string;
    barcode?: string;
    image_url?: string;
    ingredients_text?: string;
    nutrition?: Partial<NutritionPer100g>;
  };
}

function buildCompareSubject(userId: number, item: CompareInputItem) {
  const profile = getUserHealthProfile(userId);

  if (item.type === 'scan' && item.scanId) {
    const row = db
      .prepare(
        `SELECT scan_id, product_name, brand, barcode, image_path, ingredients_json, nutrition_json, risk_score, verdict
         FROM scans WHERE scan_id = ? AND user_id = ?`
      )
      .get(item.scanId, userId) as
      | {
          scan_id: number;
          product_name: string;
          brand: string;
          barcode: string;
          image_path: string;
          ingredients_json: string;
          nutrition_json: string;
          risk_score: number;
          verdict: 'SAFE' | 'CAUTION' | 'AVOID';
        }
      | undefined;

    if (!row) return null;
    const ingredients = JSON.parse(row.ingredients_json || '[]') as string[];
    const nutrition = JSON.parse(row.nutrition_json || '{}') as NutritionPer100g;
    const findings = detectIngredientAliases(ingredients);
    const allergens = [
      ...new Set(findings.filter((f) => f.category === 'allergens').map((f) => f.canonical_name.replace('Allergen: ', ''))),
    ];
    const additives = [
      ...new Set(findings.filter((f) => f.category === 'artificial_additives').map((f) => f.canonical_name)),
    ];
    const sugarAliases = findings.filter((f) => f.category === 'sugar').map((f) => f.ingredient_text);

    return {
      product_name: row.product_name,
      brand: row.brand || 'Scanned Product',
      image_url: row.image_path,
      barcode: row.barcode,
      nutrition,
      ingredients,
      allergens,
      additives,
      sugar_aliases: sugarAliases,
      risk_score: row.risk_score,
      verdict: row.verdict,
      analyzed: true,
    };
  }

  if (item.type === 'product' && item.product?.product_name) {
    const p = item.product;
    const rawTokens = (p.ingredients_text || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    const ingredients = cleanIngredientTokens(rawTokens);
    const findings = ingredients.length > 0 ? detectIngredientAliases(ingredients) : [];
    const { groups: splittingGroups, updatedFindings } = detectIngredientSplitting(findings);

    const nutrition: NutritionPer100g = {
      calories_kcal: p.nutrition?.calories_kcal ?? null,
      total_fat_g: p.nutrition?.total_fat_g ?? null,
      saturated_fat_g: p.nutrition?.saturated_fat_g ?? null,
      trans_fat_g: p.nutrition?.trans_fat_g ?? null,
      carbohydrates_g: p.nutrition?.carbohydrates_g ?? null,
      total_sugars_g: p.nutrition?.total_sugars_g ?? null,
      added_sugars_g: p.nutrition?.added_sugars_g ?? null,
      protein_g: p.nutrition?.protein_g ?? null,
      sodium_mg: p.nutrition?.sodium_mg ?? null,
      salt_g: p.nutrition?.salt_g ?? null,
      serving_size_g: 100,
    };

    const hasData =
      ingredients.length > 0 ||
      nutrition.total_sugars_g !== null ||
      nutrition.sodium_mg !== null ||
      nutrition.saturated_fat_g !== null;

    const risk = hasData
      ? calculatePersonalizedRiskScore({
          nutrition,
          findings: updatedFindings,
          splittingGroups,
          profile,
        })
      : null;

    const allergens = [
      ...new Set(
        updatedFindings.filter((f) => f.category === 'allergens').map((f) => f.canonical_name.replace('Allergen: ', ''))
      ),
    ];
    const additives = [
      ...new Set(updatedFindings.filter((f) => f.category === 'artificial_additives').map((f) => f.canonical_name)),
    ];
    const sugarAliases = updatedFindings.filter((f) => f.category === 'sugar').map((f) => f.ingredient_text);

    return {
      product_name: p.product_name,
      brand: p.brand || 'Packaged Product',
      image_url: p.image_url || '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
      barcode: p.barcode || '',
      nutrition,
      ingredients,
      allergens,
      additives,
      sugar_aliases: sugarAliases,
      risk_score: risk ? risk.risk_score : null,
      verdict: risk ? risk.verdict : null,
      analyzed: Boolean(risk),
    };
  }

  return null;
}

explorerRouter.post('/compare', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const { itemA, itemB } = req.body ?? {};
  if (!itemA || !itemB) {
    res.status(400).json({ error: 'Please select two products to compare.' });
    return;
  }

  const subjectA = buildCompareSubject(userId, itemA as CompareInputItem);
  const subjectB = buildCompareSubject(userId, itemB as CompareInputItem);

  if (!subjectA || !subjectB) {
    res.status(404).json({ error: 'One or both selected products could not be loaded.' });
    return;
  }

  const profile = getUserHealthProfile(userId);
  const insightsEn: string[] = [];
  const insightsTa: string[] = [];

  const sugA = subjectA.nutrition.total_sugars_g;
  const sugB = subjectB.nutrition.total_sugars_g;
  if (sugA !== null && sugB !== null && sugA !== sugB) {
    const lower = sugA < sugB ? subjectA.product_name : subjectB.product_name;
    const diff = Math.abs(sugA - sugB).toFixed(1);
    insightsEn.push(`${lower} contains ${diff}g less sugar per 100g.`);
    insightsTa.push(`${lower} 100 கிராமில் ${diff}g குறைவான சர்க்கரை கொண்டுள்ளது.`);
  }

  const sodA = subjectA.nutrition.sodium_mg;
  const sodB = subjectB.nutrition.sodium_mg;
  if (sodA !== null && sodB !== null && sodA !== sodB) {
    const lower = sodA < sodB ? subjectA.product_name : subjectB.product_name;
    const diff = Math.round(Math.abs(sodA - sodB));
    insightsEn.push(`${lower} has ${diff}mg lower sodium per 100g.`);
    insightsTa.push(`${lower} 100 கிராமில் ${diff}mg குறைவான சோடியம் கொண்டுள்ளது.`);
  }

  const satA = subjectA.nutrition.saturated_fat_g;
  const satB = subjectB.nutrition.saturated_fat_g;
  if (satA !== null && satB !== null && satA !== satB) {
    const lower = satA < satB ? subjectA.product_name : subjectB.product_name;
    const diff = Math.abs(satA - satB).toFixed(1);
    insightsEn.push(`${lower} has ${diff}g less saturated fat per 100g.`);
    insightsTa.push(`${lower} 100 கிராமில் ${diff}g குறைவான நிறைவுற்ற கொழுப்பு கொண்டுள்ளது.`);
  }

  if (profile.allergies.length > 0) {
    const hitsA = profile.allergies.filter((al) =>
      subjectA.allergens.some((x) => x.toLowerCase().includes(al.toLowerCase()))
    );
    const hitsB = profile.allergies.filter((al) =>
      subjectB.allergens.some((x) => x.toLowerCase().includes(al.toLowerCase()))
    );
    if (hitsA.length > 0 || hitsB.length > 0) {
      insightsEn.push(
        `Personal allergy check (${profile.allergies.join(', ')}): ${
          hitsA.length > 0 ? `${subjectA.product_name} flags ${hitsA.join(', ')}` : `${subjectA.product_name} has no listed match`
        }; ${
          hitsB.length > 0 ? `${subjectB.product_name} flags ${hitsB.join(', ')}` : `${subjectB.product_name} has no listed match`
        }.`
      );
      insightsTa.push(
        `உங்கள் ஒவ்வாமை ஆய்வு (${profile.allergies.join(', ')}): ${subjectA.product_name} (${hitsA.length || 0} பொருத்தம்) vs ${subjectB.product_name} (${hitsB.length || 0} பொருத்தம்).`
      );
    }
  }

  if (profile.healthConditions.length > 0) {
    insightsEn.push(`Tailored for your active health conditions: ${profile.healthConditions.join(', ')}.`);
    insightsTa.push(`உங்கள் உடல்நல நிலைகளுக்கு ஏற்ப ஒப்பீடு செய்யப்பட்டது: ${profile.healthConditions.join(', ')}.`);
  }

  res.json({
    productA: subjectA,
    productB: subjectB,
    personalizedSummary: {
      betterChoiceName:
        subjectA.risk_score !== null && subjectB.risk_score !== null
          ? subjectA.risk_score <= subjectB.risk_score
            ? subjectA.product_name
            : subjectB.product_name
          : null,
      insights_en: insightsEn,
      insights_ta: insightsTa,
    },
  });
});

// 4. Smart Recommendations based on user's scanned products + live Open Food Facts alternatives
explorerRouter.get('/recommendations', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.userId;
    const scans = db
      .prepare(
        `SELECT scan_id, product_name, brand, image_path, risk_score, verdict, nutrition_json, alternatives_json, created_at
         FROM scans WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 12`
      )
      .all(userId) as Array<{
      scan_id: number;
      product_name: string;
      brand: string;
      image_path: string;
      risk_score: number;
      verdict: 'SAFE' | 'CAUTION' | 'AVOID';
      nutrition_json: string;
      alternatives_json: string;
      created_at: string;
    }>;

    const recommendations = scans
      .map((s) => {
        let alternatives: HealthierAlternative[] = [];
        try {
          alternatives = JSON.parse(s.alternatives_json || '[]') as HealthierAlternative[];
        } catch {
          alternatives = [];
        }
        const nutrition = JSON.parse(s.nutrition_json || '{}') as NutritionPer100g;
        return {
          scan_id: s.scan_id,
          scanned_product_name: s.product_name,
          scanned_brand: s.brand,
          scanned_image_path: s.image_path,
          scanned_risk_score: s.risk_score,
          scanned_verdict: s.verdict,
          scanned_sugars_100g: nutrition.total_sugars_g ?? null,
          scanned_sodium_mg_100g: nutrition.sodium_mg ?? null,
          alternatives: alternatives.map((alt) => ({
            ...alt,
            image_url: alt.image_url || '/src/assets/images/food_nuts_healthy_1797094215757.jpg',
          })),
        };
      })
      .filter((item) => item.alternatives.length > 0);

    // Also fetch live healthy-category Open Food Facts staples so users with 0 scans or no saved alternatives still see real Open Food Facts data
    const healthyCatalog = await fetchOpenFoodFactsProducts('healthy', '');

    res.json({
      scanBasedRecommendations: recommendations,
      healthyCatalog: healthyCatalog.slice(0, 8),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load recommendations.';
    res.status(500).json({ error: msg });
  }
});

// 5. Favorites CRUD (Strictly user-scoped)
explorerRouter.get('/favorites', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT favorite_id, source_type, scan_id, barcode, product_name, brand, category,
              image_url, ingredients_text, nutrition_json, verdict, risk_score, product_url, created_at
       FROM favorites WHERE user_id = ? ORDER BY datetime(created_at) DESC, favorite_id DESC`
    )
    .all(userId) as Array<{
    favorite_id: number;
    source_type: string;
    scan_id: number | null;
    barcode: string;
    product_name: string;
    brand: string;
    category: string;
    image_url: string;
    ingredients_text: string;
    nutrition_json: string;
    verdict: 'SAFE' | 'CAUTION' | 'AVOID' | null;
    risk_score: number | null;
    product_url: string;
    created_at: string;
  }>;

  const filtered = rows
    .filter(
      (r) =>
        !search ||
        r.product_name.toLowerCase().includes(search) ||
        r.brand.toLowerCase().includes(search) ||
        r.barcode.includes(search)
    )
    .map((r) => ({
      ...r,
      nutrition: JSON.parse(r.nutrition_json || '{}') as NutritionPer100g,
    }));

  res.json({ favorites: filtered });
});

explorerRouter.post('/favorites', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const {
    source_type,
    scan_id,
    barcode,
    product_name,
    brand,
    category,
    image_url,
    ingredients_text,
    nutrition,
    verdict,
    risk_score,
    product_url,
  } = req.body ?? {};

  if (typeof product_name !== 'string' || product_name.trim().length < 2) {
    res.status(400).json({ error: 'Product name is required to save a favorite.' });
    return;
  }

  const cleanName = product_name.trim();
  const cleanBarcode = typeof barcode === 'string' ? barcode.trim() : '';

  // Prevent duplicate per user by scan_id, barcode, or exact name
  const existing = cleanBarcode
    ? (db
        .prepare('SELECT favorite_id FROM favorites WHERE user_id = ? AND barcode = ?')
        .get(userId, cleanBarcode) as { favorite_id: number } | undefined)
    : scan_id
    ? (db
        .prepare('SELECT favorite_id FROM favorites WHERE user_id = ? AND scan_id = ?')
        .get(userId, Number(scan_id)) as { favorite_id: number } | undefined)
    : (db
        .prepare('SELECT favorite_id FROM favorites WHERE user_id = ? AND LOWER(product_name) = ?')
        .get(userId, cleanName.toLowerCase()) as { favorite_id: number } | undefined);

  if (existing) {
    res.status(200).json({ favorite_id: existing.favorite_id, alreadySaved: true });
    return;
  }

  const validVerdict = verdict === 'SAFE' || verdict === 'CAUTION' || verdict === 'AVOID' ? verdict : null;
  const validScore = typeof risk_score === 'number' && Number.isFinite(risk_score) ? Math.round(risk_score) : null;

  const result = db
    .prepare(
      `INSERT INTO favorites (
        user_id, source_type, scan_id, barcode, product_name, brand, category,
        image_url, ingredients_text, nutrition_json, verdict, risk_score, product_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      source_type === 'scan' ? 'scan' : 'openfoodfacts',
      scan_id ? Number(scan_id) : null,
      cleanBarcode,
      cleanName,
      typeof brand === 'string' ? brand.trim() : '',
      typeof category === 'string' ? category.trim() : '',
      typeof image_url === 'string' ? image_url.trim() : '',
      typeof ingredients_text === 'string' ? ingredients_text.trim() : '',
      JSON.stringify(nutrition || {}),
      validVerdict,
      validScore,
      typeof product_url === 'string' ? product_url.trim() : ''
    );

  res.status(201).json({ favorite_id: Number(result.lastInsertRowid), alreadySaved: false });
});

explorerRouter.delete('/favorites/:favoriteId', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const favId = Number(req.params.favoriteId);
  if (!Number.isInteger(favId) || favId <= 0) {
    res.status(400).json({ error: 'Invalid favorite ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM favorites WHERE favorite_id = ? AND user_id = ?').run(favId, userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Favorite item not found.' });
    return;
  }
  res.json({ ok: true });
});

// 6. Notifications Center
explorerRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;

  // Auto-create a weekly summary notification if user has scans & hasn't received one in the past 7 days
  const userRow = db
    .prepare('SELECT notification_prefs_json FROM users WHERE user_id = ?')
    .get(userId) as { notification_prefs_json: string | null } | undefined;

  let weeklyEnabled = true;
  try {
    if (userRow?.notification_prefs_json) {
      const p = JSON.parse(userRow.notification_prefs_json) as { weeklySummary?: boolean };
      if (p.weeklySummary === false) weeklyEnabled = false;
    }
  } catch {
    // default true
  }

  if (weeklyEnabled) {
    const recentWeekly = db
      .prepare(
        `SELECT notification_id FROM notifications
         WHERE user_id = ? AND type = 'weekly_summary' AND datetime(created_at) >= datetime('now', '-7 days')`
      )
      .get(userId);

    const scanStats = db
      .prepare(
        `SELECT COUNT(*) as total, AVG(risk_score) as avg_risk
         FROM scans WHERE user_id = ? AND datetime(created_at) >= datetime('now', '-7 days')`
      )
      .get(userId) as { total: number; avg_risk: number | null };

    if (!recentWeekly && scanStats.total > 0) {
      const avg = Math.round(scanStats.avg_risk ?? 0);
      db.prepare(
        `INSERT INTO notifications (user_id, type, title_en, title_ta, message_en, message_ta, link_path)
         VALUES (?, 'weekly_summary', ?, ?, ?, ?, '/insights')`
      ).run(
        userId,
        'Weekly Food Awareness Summary Ready',
        'வாராந்திர உணவு விழிப்புணர்வு சுருக்கம் தயார்',
        `You analyzed ${scanStats.total} packaged food label(s) this week with an average risk score of ${avg}/100.`,
        `இந்த வாரம் ${scanStats.total} உணவு லேபிள்களை ஆய்வு செய்துள்ளீர்கள் (சராசரி மதிப்பெண்: ${avg}/100).`
      );
    }
  }

  const notifications = db
    .prepare(
      `SELECT notification_id, type, title_en, title_ta, message_en, message_ta, link_path, is_read, created_at
       FROM notifications WHERE user_id = ? ORDER BY datetime(created_at) DESC, notification_id DESC LIMIT 30`
    )
    .all(userId) as Array<{
    notification_id: number;
    type: string;
    title_en: string;
    title_ta: string;
    message_en: string;
    message_ta: string;
    link_path: string;
    is_read: number;
    created_at: string;
  }>;

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  res.json({
    unreadCount,
    notifications: notifications.map((n) => ({
      ...n,
      is_read: Boolean(n.is_read),
    })),
  });
});

explorerRouter.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true });
});

explorerRouter.patch('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
  res.json({ ok: true });
});
