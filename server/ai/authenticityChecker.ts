import { db } from '../db/database.ts';
import type { AuthenticityCheckItem, AuthenticityResult, IngredientFinding, NutritionPer100g } from './types.ts';

interface OpenFoodFactsProduct {
  product_name?: string;
  nutriscore_grade?: string;
  ingredients_text?: string;
  nutriments?: {
    sugars_100g?: number;
    sodium_100g?: number;
    'energy-kcal_100g'?: number;
  };
}

async function lookupBarcodeOpenFoodFacts(barcode: string): Promise<{
  found: boolean;
  product_name?: string;
  nutriscore?: string;
  ingredients_text?: string;
  sugars_100g?: number;
} | null> {
  if (!barcode || barcode.length < 8) return null;

  // Check SQLite products_cache first
  const cached = db
    .prepare('SELECT barcode, product_name, ingredients, nutrition_json FROM products_cache WHERE barcode = ?')
    .get(barcode) as
    | { barcode: string; product_name: string; ingredients: string; nutrition_json: string }
    | undefined;

  if (cached) {
    const nutr = JSON.parse(cached.nutrition_json || '{}') as { nutriscore?: string; sugars_100g?: number };
    return {
      found: true,
      product_name: cached.product_name,
      ingredients_text: cached.ingredients,
      nutriscore: nutr.nutriscore,
      sugars_100g: nutr.sugars_100g,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'LabelLens/1.0 (food-awareness-project)' },
    });
    clearTimeout(timer);
    if (!res.ok) return { found: false };
    const data = (await res.json()) as { status?: number; product?: OpenFoodFactsProduct };
    if (data.status !== 1 || !data.product) return { found: false };

    const p = data.product;
    const result = {
      found: true,
      product_name: p.product_name || 'Open Food Facts Product',
      nutriscore: p.nutriscore_grade,
      ingredients_text: p.ingredients_text || '',
      sugars_100g: p.nutriments?.sugars_100g,
    };

    db.prepare(
      `INSERT OR REPLACE INTO products_cache (barcode, product_name, ingredients, nutrition_json, cached_at)
       VALUES (?, ?, ?, ?, datetime('now'))`
    ).run(
      barcode,
      result.product_name,
      result.ingredients_text,
      JSON.stringify({ nutriscore: result.nutriscore, sugars_100g: result.sugars_100g, raw: p.nutriments || {} })
    );

    return result;
  } catch {
    return null;
  }
}

function parseFlexibleDate(dateStr: string): Date | null {
  if (!dateStr || dateStr.trim().length < 4) return null;
  const cleaned = dateStr.trim();
  const parsedDirect = Date.parse(cleaned);
  if (!Number.isNaN(parsedDirect)) return new Date(parsedDirect);

  // Support DD/MM/YYYY or DD.MM.YYYY
  const dmy = cleaned.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export async function analyzeLabelAuthenticity(params: {
  nutrition: NutritionPer100g;
  findings: IngredientFinding[];
  barcode: string;
  fssaiNumber: string;
  mfgDate: string;
  expDate: string;
  ocrConfidence: number;
  lowResolution: boolean;
  imageQualityNotes: string;
}): Promise<AuthenticityResult> {
  const {
    nutrition,
    findings,
    barcode,
    fssaiNumber,
    mfgDate,
    expDate,
    ocrConfidence,
    lowResolution,
    imageQualityNotes,
  } = params;

  const checks: AuthenticityCheckItem[] = [];

  // 1. Calorie consistency check (Atwater 4-4-9)
  if (
    nutrition.calories_kcal !== null &&
    nutrition.protein_g !== null &&
    nutrition.carbohydrates_g !== null &&
    nutrition.total_fat_g !== null
  ) {
    const expectedKcal =
      4 * nutrition.protein_g + 4 * nutrition.carbohydrates_g + 9 * nutrition.total_fat_g;
    const diff = Math.abs(nutrition.calories_kcal - expectedKcal);
    const pctDiff = expectedKcal > 20 ? diff / expectedKcal : diff / 25;
    const passed = pctDiff <= 0.25;
    checks.push({
      id: 'calorie_consistency',
      name_en: 'Calorie vs Macronutrient Math',
      name_ta: 'கலோரி மற்றும் ஊட்டச்சத்து கணக்கீடு',
      status: passed ? 'passed' : 'failed',
      detail_en: passed
        ? `Stated ${Math.round(nutrition.calories_kcal)} kcal aligns closely with Atwater estimate (${Math.round(expectedKcal)} kcal).`
        : `Possible inconsistency: stated ${Math.round(nutrition.calories_kcal)} kcal differs notably from macronutrient estimate (${Math.round(expectedKcal)} kcal).`,
      detail_ta: passed
        ? `குறிப்பிடப்பட்ட ${Math.round(nutrition.calories_kcal)} kcal கணக்கிடப்பட்ட மதிப்புடன் (${Math.round(expectedKcal)} kcal) பொருந்துகிறது.`
        : `சாத்தியமான முரண்பாடு: குறிப்பிடப்பட்ட ${Math.round(nutrition.calories_kcal)} kcal ஊட்டச்சத்து கணக்கீட்டில் (${Math.round(expectedKcal)} kcal) இருந்து வேறுபடுகிறது.`,
      risk_points: passed ? 0 : 20,
    });
  } else {
    checks.push({
      id: 'calorie_consistency',
      name_en: 'Calorie vs Macronutrient Math',
      name_ta: 'கலோரி மற்றும் ஊட்டச்சத்து கணக்கீடு',
      status: 'not_applicable',
      detail_en: 'Full macronutrient table (calories, protein, carbs, fat) was not printed on this view.',
      detail_ta: 'முழு ஊட்டச்சத்து அட்டவணை இந்தப் படத்தில் காணப்படவில்லை.',
      risk_points: 0,
    });
  }

  // 2. Sugar vs Total Carbohydrate check
  if (nutrition.total_sugars_g !== null && nutrition.carbohydrates_g !== null) {
    const passed = nutrition.total_sugars_g <= nutrition.carbohydrates_g + 0.5;
    checks.push({
      id: 'sugar_vs_carbs',
      name_en: 'Sugar vs Total Carbohydrates',
      name_ta: 'சர்க்கரை மற்றும் மொத்த கார்போஹைட்ரேட் ஒப்பீடு',
      status: passed ? 'passed' : 'failed',
      detail_en: passed
        ? `Total sugar (${nutrition.total_sugars_g}g) is within total carbohydrates (${nutrition.carbohydrates_g}g).`
        : `Possible label inconsistency: stated sugar (${nutrition.total_sugars_g}g) exceeds total carbohydrates (${nutrition.carbohydrates_g}g).`,
      detail_ta: passed
        ? `சர்க்கரை (${nutrition.total_sugars_g}g) மொத்த கார்போஹைட்ரேட் (${nutrition.carbohydrates_g}g) அளவுக்குள் உள்ளது.`
        : `முரண்பாடு: சர்க்கரை (${nutrition.total_sugars_g}g) மொத்த கார்போஹைட்ரேட்டை (${nutrition.carbohydrates_g}g) விட அதிகமாக உள்ளது.`,
      risk_points: passed ? 0 : 22,
    });
  } else {
    checks.push({
      id: 'sugar_vs_carbs',
      name_en: 'Sugar vs Total Carbohydrates',
      name_ta: 'சர்க்கரை மற்றும் மொத்த கார்போஹைட்ரேட் ஒப்பீடு',
      status: 'not_applicable',
      detail_en: 'Sugar or total carbohydrate figures were not both visible.',
      detail_ta: 'சர்க்கரை மற்றும் கார்போஹைட்ரேட் அளவுகள் இரண்டும் தெரியவில்லை.',
      risk_points: 0,
    });
  }

  // 3. Sodium vs Salt consistency
  if (nutrition.sodium_mg !== null && nutrition.salt_g !== null) {
    const expectedSodiumMg = nutrition.salt_g * 400;
    const diffRatio = Math.abs(nutrition.sodium_mg - expectedSodiumMg) / Math.max(50, expectedSodiumMg);
    const passed = diffRatio <= 0.35;
    checks.push({
      id: 'sodium_salt_ratio',
      name_en: 'Sodium vs Salt Ratio Check',
      name_ta: 'சோடியம் மற்றும் உப்பு விகிதச் சோதனை',
      status: passed ? 'passed' : 'failed',
      detail_en: passed
        ? `Sodium (${nutrition.sodium_mg}mg) matches stated salt (${nutrition.salt_g}g).`
        : `Possible inconsistency between sodium (${nutrition.sodium_mg}mg) and salt (${nutrition.salt_g}g).`,
      detail_ta: passed
        ? `சோடியம் (${nutrition.sodium_mg}mg) மற்றும் உப்பு (${nutrition.salt_g}g) மதிப்புகள் பொருந்துகின்றன.`
        : `சோடியம் (${nutrition.sodium_mg}mg) மற்றும் உப்பு (${nutrition.salt_g}g) விகிதத்தில் முரண்பாடு உள்ளது.`,
      risk_points: passed ? 0 : 15,
    });
  }

  // 4. Total nutrient mass check (per 100g)
  if (nutrition.protein_g !== null || nutrition.carbohydrates_g !== null || nutrition.total_fat_g !== null) {
    const mass = (nutrition.protein_g ?? 0) + (nutrition.carbohydrates_g ?? 0) + (nutrition.total_fat_g ?? 0);
    const passed = mass <= 105;
    checks.push({
      id: 'total_mass_check',
      name_en: 'Total Nutrient Mass Per 100g',
      name_ta: '100 கிராமில் மொத்த ஊட்டச்சத்து எடை',
      status: passed ? 'passed' : 'failed',
      detail_en: passed
        ? `Combined macronutrient mass (${mass.toFixed(1)}g per 100g) is physically consistent.`
        : `Possible inconsistency: combined macronutrients sum to ${mass.toFixed(1)}g per 100g (exceeds 100g).`,
      detail_ta: passed
        ? `மொத்த ஊட்டச்சத்து எடை (${mass.toFixed(1)}g / 100g) இயல்பான வரம்பிற்குள் உள்ளது.`
        : `முரண்பாடு: 100 கிராமில் மொத்த ஊட்டச்சத்து எடை ${mass.toFixed(1)}g ஆக உள்ளது.`,
      risk_points: passed ? 0 : 22,
    });
  }

  // 5. Ingredient vs Nutrition consistency
  const topSugarIngredients = findings.filter((f) => f.category === 'sugar' && f.position_index <= 2);
  const topFatIngredients = findings.filter((f) => f.category === 'unhealthy_fats' && f.position_index <= 3);
  let ingMismatch = false;
  let ingDetailEn = 'Listed top ingredients align with reported nutrition figures.';
  let ingDetailTa = 'முதன்மை மூலப்பொருட்கள் ஊட்டச்சத்து அட்டவணையுடன் பொருந்துகின்றன.';

  if (topSugarIngredients.length > 0 && nutrition.total_sugars_g !== null && nutrition.total_sugars_g === 0) {
    ingMismatch = true;
    ingDetailEn = `Possible inconsistency: ${topSugarIngredients[0].ingredient_text} appears in top ingredients, yet total sugars are listed as 0g.`;
    ingDetailTa = `முரண்பாடு: முதல் பொருட்களில் ${topSugarIngredients[0].ingredient_text} உள்ளபோதும் சர்க்கரை 0g எனக் குறிப்பிடப்பட்டுள்ளது.`;
  } else if (topFatIngredients.length > 0 && nutrition.total_fat_g !== null && nutrition.total_fat_g === 0) {
    ingMismatch = true;
    ingDetailEn = `Possible inconsistency: ${topFatIngredients[0].ingredient_text} is listed early, yet total fat is reported as 0g.`;
    ingDetailTa = `முரண்பாடு: ${topFatIngredients[0].ingredient_text} உள்ளபோதும் மொத்த கொழுப்பு 0g எனக் குறிப்பிடப்பட்டுள்ளது.`;
  }

  checks.push({
    id: 'ingredient_nutrition_sync',
    name_en: 'Ingredients vs Nutrition Consistency',
    name_ta: 'மூலப்பொருள் மற்றும் ஊட்டச்சத்து ஒத்திசைவு',
    status: ingMismatch ? 'failed' : 'passed',
    detail_en: ingDetailEn,
    detail_ta: ingDetailTa,
    risk_points: ingMismatch ? 20 : 0,
  });

  // 6. Barcode comparison via Open Food Facts
  let offMatch: AuthenticityResult['open_food_facts_match'] = null;
  if (barcode && barcode.length >= 8) {
    offMatch = await lookupBarcodeOpenFoodFacts(barcode);
    if (offMatch && offMatch.found) {
      checks.push({
        id: 'barcode_off_check',
        name_en: 'Open Food Facts Barcode Lookup',
        name_ta: 'Open Food Facts பார்கோடு ஒப்பீடு',
        status: 'passed',
        detail_en: `Barcode ${barcode} matched "${offMatch.product_name}" in Open Food Facts public registry.`,
        detail_ta: `பார்கோடு ${barcode} Open Food Facts தரவுத்தளத்தில் "${offMatch.product_name}" உடன் பொருந்தியது.`,
        risk_points: 0,
      });
    } else {
      checks.push({
        id: 'barcode_off_check',
        name_en: 'Open Food Facts Barcode Lookup',
        name_ta: 'Open Food Facts பார்கோடு ஒப்பீடு',
        status: 'not_applicable',
        detail_en: `Barcode ${barcode} was not found in Open Food Facts (regional products may not be indexed yet).`,
        detail_ta: `பார்கோடு ${barcode} Open Food Facts-ல் பதிவாகவில்லை.`,
        risk_points: 4,
      });
    }
  }

  // 7. FSSAI 14-digit format check
  if (fssaiNumber) {
    const validFssai = /^[12]\d{13}$/.test(fssaiNumber);
    checks.push({
      id: 'fssai_format',
      name_en: 'FSSAI License Format Check',
      name_ta: 'FSSAI உரிம எண் வடிவச் சோதனை',
      status: validFssai ? 'passed' : 'failed',
      detail_en: validFssai
        ? `14-digit FSSAI format verified (${fssaiNumber}).`
        : `Detected license digits (${fssaiNumber}) do not match standard 14-digit FSSAI format.`,
      detail_ta: validFssai
        ? `14 இலக்க FSSAI எண் வடிவம் சரியாக உள்ளது (${fssaiNumber}).`
        : `கண்டறியப்பட்ட எண் (${fssaiNumber}) நிலையான 14 இலக்க FSSAI வடிவத்துடன் பொருந்தவில்லை.`,
      risk_points: validFssai ? 0 : 18,
    });
  }

  // 8. Manufacturing & Expiry date check
  if (mfgDate || expDate) {
    const mDate = parseFlexibleDate(mfgDate);
    const eDate = parseFlexibleDate(expDate);
    if (mDate && eDate) {
      const validOrder = eDate.getTime() > mDate.getTime();
      const isExpired = eDate.getTime() < Date.now();
      checks.push({
        id: 'date_validation',
        name_en: 'Manufacturing & Expiry Dates',
        name_ta: 'தயாரிப்பு மற்றும் காலாவதி தேதி சோதனை',
        status: validOrder && !isExpired ? 'passed' : 'failed',
        detail_en: !validOrder
          ? `Possible printing inconsistency: expiry (${expDate}) is not after manufacturing date (${mfgDate}).`
          : isExpired
          ? `Product appears past its printed expiry date (${expDate}).`
          : `Date sequence valid (MFG: ${mfgDate}, EXP: ${expDate}).`,
        detail_ta: !validOrder
          ? `முரண்பாடு: காலாவதி தேதி (${expDate}) தயாரிப்பு தேதியை (${mfgDate}) விட முன்பாக உள்ளது.`
          : isExpired
          ? `காலாவதி தேதி (${expDate}) கடந்துவிட்டதாகத் தெரிகிறது.`
          : `தேதி வரிசை சரியாக உள்ளது (MFG: ${mfgDate}, EXP: ${expDate}).`,
        risk_points: !validOrder ? 20 : isExpired ? 15 : 0,
      });
    }
  }

  // 9. Print clarity & OCR quality check
  const qualityOk = ocrConfidence >= 0.7 && !lowResolution;
  checks.push({
    id: 'print_quality',
    name_en: 'Label Print & OCR Legibility',
    name_ta: 'அச்சுத் தெளிவு மற்றும் OCR தரம்',
    status: qualityOk ? 'passed' : 'failed',
    detail_en: qualityOk
      ? `Clear print and sharp label capture (OCR confidence ${Math.round(ocrConfidence * 100)}%). ${imageQualityNotes}`
      : `Low image sharpness or print legibility detected (OCR confidence ${Math.round(ocrConfidence * 100)}%). ${imageQualityNotes}`,
    detail_ta: qualityOk
      ? `தெளிவான அச்சு மற்றும் படம் (OCR நம்பகத்தன்மை ${Math.round(ocrConfidence * 100)}%).`
      : `மங்கலான படம் அல்லது குறைந்த அச்சுத் தெளிவு கண்டறியப்பட்டது (OCR நம்பகத்தன்மை ${Math.round(ocrConfidence * 100)}%).`,
    risk_points: qualityOk ? 0 : 12,
  });

  const totalRisk = Math.max(
    0,
    Math.min(100, checks.reduce((sum, c) => sum + c.risk_points, 0))
  );

  const failedCount = checks.filter((c) => c.status === 'failed').length;
  const summary_en =
    failedCount === 0
      ? 'No mathematical or formatting label inconsistencies were detected across the checked fields.'
      : `Detected ${failedCount} possible label inconsistency check(s) that warrant verification. Note: Inconsistencies may reflect OCR glare, regional labeling rules, or packaging typos rather than product authenticity issues.`;

  const summary_ta =
    failedCount === 0
      ? 'சரிபார்க்கப்பட்ட லேபிள் தகவல்களில் எவ்வித கணக்கீட்டு அல்லது வடிவ முரண்பாடுகளும் கண்டறியப்படவில்லை.'
      : `சரிபார்ப்பில் ${failedCount} சாத்தியமான லேபிள் முரண்பாடுகள் கண்டறியப்பட்டுள்ளன. இது அச்சுப் பிழை அல்லது ஒளி பிரதிபலிப்பாகவும் இருக்கலாம்; தயாரிப்பு நம்பகத்தன்மைக்கான உறுதியான தீர்ப்பல்ல.`;

  return {
    authenticity_score: totalRisk,
    summary_en,
    summary_ta,
    checks,
    open_food_facts_match: offMatch,
  };
}
