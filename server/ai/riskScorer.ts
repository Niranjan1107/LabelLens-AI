import type {
  HealthProfileInput,
  IngredientFinding,
  NutritionPer100g,
  PersonalWarning,
  RiskScoringResult,
  ScoreFactor,
  SplittingGroupResult,
} from './types.ts';

// Configurable WHO / ICMR-NIN per-100g awareness thresholds
export const NUTRITION_THRESHOLDS = {
  sugar_moderate_g: 5,
  sugar_high_g: 15,
  sugar_very_high_g: 22.5,
  sodium_moderate_mg: 120,
  sodium_high_mg: 400,
  sodium_very_high_mg: 600,
  saturated_fat_moderate_g: 1.5,
  saturated_fat_high_g: 5,
  trans_fat_alert_g: 0.2,
  calories_high_kcal: 400,
};

function hasCondition(conditions: string[], keyword: string): boolean {
  const lower = keyword.toLowerCase();
  return conditions.some((c) => c.toLowerCase().includes(lower));
}

export function calculatePersonalizedRiskScore(params: {
  nutrition: NutritionPer100g;
  findings: IngredientFinding[];
  splittingGroups: SplittingGroupResult[];
  profile: HealthProfileInput;
}): RiskScoringResult {
  const { nutrition, findings, splittingGroups, profile } = params;

  const isDiabetic = hasCondition(profile.healthConditions, 'diabet');
  const isHighBP =
    hasCondition(profile.healthConditions, 'blood pressure') ||
    hasCondition(profile.healthConditions, 'hypertension') ||
    hasCondition(profile.healthConditions, 'bp');
  const isHeart = hasCondition(profile.healthConditions, 'heart') || hasCondition(profile.healthConditions, 'cardio');

  const factors: ScoreFactor[] = [];
  const warnings: PersonalWarning[] = [];
  let rawScore = 0;

  // 1. Sugar evaluation (per 100g)
  const sugarVal = nutrition.added_sugars_g ?? nutrition.total_sugars_g ?? 0;
  const sugarAliases = findings.filter((f) => f.category === 'sugar');
  const sugarWeightMult = isDiabetic ? 1.45 : 1.0;

  if (sugarVal > 0 || sugarAliases.length > 0) {
    let sugarPts = 0;
    if (sugarVal >= NUTRITION_THRESHOLDS.sugar_very_high_g) sugarPts = 28;
    else if (sugarVal >= NUTRITION_THRESHOLDS.sugar_high_g) sugarPts = 20;
    else if (sugarVal >= NUTRITION_THRESHOLDS.sugar_moderate_g) sugarPts = 10;
    else if (sugarVal > 0) sugarPts = 4;

    if (sugarAliases.length > 0) {
      sugarPts += Math.min(16, sugarAliases.length * 5);
    }
    const weightedSugarPts = Math.round(sugarPts * sugarWeightMult);
    rawScore += weightedSugarPts;

    factors.push({
      factor: 'sugar',
      points: weightedSugarPts,
      detail_en: `Sugar load (${sugarVal.toFixed(1)}g/100g, ${sugarAliases.length} sugar alias(es))${isDiabetic ? ' — 1.45x Diabetes profile weighting applied' : ''}.`,
      detail_ta: `சர்க்கரை அளவு (100 கிராமில் ${sugarVal.toFixed(1)}g, ${sugarAliases.length} சர்க்கரை மாற்றுப்பெயர்கள்)${isDiabetic ? ' — நீரிழிவு சுயவிவரத்திற்காக 1.45x எடை அளிக்கப்பட்டது' : ''}.`,
    });

    if (isDiabetic && (sugarVal >= NUTRITION_THRESHOLDS.sugar_moderate_g || sugarAliases.length >= 1)) {
      warnings.push({
        severity: sugarVal >= NUTRITION_THRESHOLDS.sugar_high_g || sugarAliases.length >= 2 ? 'critical' : 'warning',
        title_en: 'High Glycemic / Sugar Awareness (Diabetes Profile)',
        title_ta: 'அதிக சர்க்கரை எச்சரிக்கை (நீரிழிவு சுயவிவரம்)',
        message_en: `Detected ${sugarAliases.length} sugar source(s) and ${sugarVal.toFixed(1)}g sugar per 100g. Consider lower-sugar whole food options.`,
        message_ta: `100 கிராமில் ${sugarVal.toFixed(1)}g சர்க்கரை மற்றும் ${sugarAliases.length} சர்க்கரை வகைகள் கண்டறியப்பட்டன. குறைந்த சர்க்கரை உணவுகளைத் தேர்ந்தெடுக்கவும்.`,
      });
    }
  }

  // 2. Sodium evaluation (per 100g)
  const sodiumVal =
    nutrition.sodium_mg ?? (nutrition.salt_g !== null ? Math.round(nutrition.salt_g * 400) : 0);
  const sodiumAliases = findings.filter((f) => f.category === 'sodium');
  const sodiumWeightMult = isHighBP ? 1.45 : isHeart ? 1.25 : 1.0;

  if (sodiumVal > 0 || sodiumAliases.length > 0) {
    let sodPts = 0;
    if (sodiumVal >= NUTRITION_THRESHOLDS.sodium_very_high_mg) sodPts = 26;
    else if (sodiumVal >= NUTRITION_THRESHOLDS.sodium_high_mg) sodPts = 18;
    else if (sodiumVal >= NUTRITION_THRESHOLDS.sodium_moderate_mg) sodPts = 9;
    else if (sodiumVal > 0) sodPts = 3;

    if (sodiumAliases.length > 0) {
      sodPts += Math.min(14, sodiumAliases.length * 4);
    }
    const weightedSodPts = Math.round(sodPts * sodiumWeightMult);
    rawScore += weightedSodPts;

    factors.push({
      factor: 'sodium',
      points: weightedSodPts,
      detail_en: `Sodium level (${Math.round(sodiumVal)}mg/100g, ${sodiumAliases.length} sodium compound(s))${isHighBP ? ' — 1.45x Blood Pressure profile weighting applied' : ''}.`,
      detail_ta: `சோடியம் அளவு (100 கிராமில் ${Math.round(sodiumVal)}mg, ${sodiumAliases.length} சோடியம் சேர்மங்கள்)${isHighBP ? ' — இரத்த அழுத்த சுயவிவரத்திற்காக 1.45x எடை அளிக்கப்பட்டது' : ''}.`,
    });

    if ((isHighBP || isHeart) && (sodiumVal >= NUTRITION_THRESHOLDS.sodium_moderate_mg || sodiumAliases.length >= 2)) {
      warnings.push({
        severity: sodiumVal >= NUTRITION_THRESHOLDS.sodium_high_mg ? 'critical' : 'warning',
        title_en: 'Elevated Sodium Awareness (BP / Heart Profile)',
        title_ta: 'அதிக சோடியம் எச்சரிக்கை (இரத்த அழுத்தம் / இதய சுயவிவரம்)',
        message_en: `Estimated ${Math.round(sodiumVal)}mg sodium per 100g with ${sodiumAliases.length} sodium ingredient(s). WHO recommends keeping daily sodium under 2,000mg.`,
        message_ta: `100 கிராமில் சுமார் ${Math.round(sodiumVal)}mg சோடியம் மற்றும் ${sodiumAliases.length} சோடியம் பொருட்கள் உள்ளன. தினசரி சோடியத்தை 2,000mg-க்கு கீழ் வைத்திருக்க WHO பரிந்துரைக்கிறது.`,
      });
    }
  }

  // 3. Saturated & Trans Fats evaluation
  const satFat = nutrition.saturated_fat_g ?? 0;
  const transFat = nutrition.trans_fat_g ?? 0;
  const fatAliases = findings.filter((f) => f.category === 'unhealthy_fats');
  const fatMult = isHeart ? 1.4 : 1.0;

  if (satFat > 0 || transFat > 0 || fatAliases.length > 0) {
    let fatPts = 0;
    if (satFat >= NUTRITION_THRESHOLDS.saturated_fat_high_g) fatPts += 16;
    else if (satFat >= NUTRITION_THRESHOLDS.saturated_fat_moderate_g) fatPts += 8;

    const hasTransAlias = fatAliases.some(
      (f) => f.canonical_name.toLowerCase().includes('trans') || f.canonical_name.toLowerCase().includes('hydrogenated')
    );
    if (transFat >= NUTRITION_THRESHOLDS.trans_fat_alert_g || hasTransAlias) {
      fatPts += 20;
    } else if (fatAliases.length > 0) {
      fatPts += Math.min(12, fatAliases.length * 6);
    }

    const weightedFatPts = Math.round(fatPts * fatMult);
    rawScore += weightedFatPts;

    factors.push({
      factor: 'unhealthy_fats',
      points: weightedFatPts,
      detail_en: `Saturated fat ${satFat.toFixed(1)}g, trans fat ${transFat.toFixed(1)}g per 100g (${fatAliases.length} fat alert(s))${isHeart ? ' — 1.4x Heart profile weighting applied' : ''}.`,
      detail_ta: `நிறைவுற்ற கொழுப்பு ${satFat.toFixed(1)}g, டிரான்ஸ் கொழுப்பு ${transFat.toFixed(1)}g (100 கிராமில், ${fatAliases.length} கொழுப்பு எச்சரிக்கைகள்).`,
    });

    if (isHeart && (satFat >= NUTRITION_THRESHOLDS.saturated_fat_high_g || hasTransAlias || transFat > 0.2)) {
      warnings.push({
        severity: 'critical',
        title_en: 'Saturated / Trans Fat Concern (Heart Profile)',
        title_ta: 'நிறைவுற்ற / டிரான்ஸ் கொழுப்பு எச்சரிக்கை (இதய சுயவிவரம்)',
        message_en: 'Contains notable saturated or hydrogenated fats. Limit intake to support healthy lipid levels.',
        message_ta: 'இதில் நிறைவுற்ற அல்லது ஹைட்ரஜனேற்றப்பட்ட கொழுப்பு உள்ளது. இதய நலனுக்கு அளவாகப் பயன்படுத்தவும்.',
      });
    }
  }

  // 4. Calories density
  const kcal = nutrition.calories_kcal ?? 0;
  if (kcal >= NUTRITION_THRESHOLDS.calories_high_kcal) {
    const calPts = kcal >= 500 ? 10 : 6;
    rawScore += calPts;
    factors.push({
      factor: 'calories',
      points: calPts,
      detail_en: `High energy density (${Math.round(kcal)} kcal per 100g).`,
      detail_ta: `அதிக கலோரி அடர்த்தி (100 கிராமில் ${Math.round(kcal)} kcal).`,
    });
  }

  // 5. Artificial Additives
  const additives = findings.filter((f) => f.category === 'artificial_additives');
  if (additives.length > 0) {
    const addPts = Math.min(18, additives.length * 6);
    rawScore += addPts;
    factors.push({
      factor: 'artificial_additives',
      points: addPts,
      detail_en: `${additives.length} synthetic colour, sweetener, or preservative additive(s) identified.`,
      detail_ta: `${additives.length} செயற்கை நிறமி, இனிப்பூட்டி அல்லது பாதுகாப்புப் பொருட்கள் கண்டறியப்பட்டன.`,
    });
  }

  // 6. Ingredient Splitting Penalty
  const flaggedSplits = splittingGroups.filter((g) => g.flagged);
  if (flaggedSplits.length > 0) {
    const splitPts = Math.min(18, flaggedSplits.length * 10);
    rawScore += splitPts;
    factors.push({
      factor: 'splitting_pattern',
      points: splitPts,
      detail_en: `Potential ingredient splitting pattern detected across ${flaggedSplits.map((s) => s.category_label_en).join(', ')}.`,
      detail_ta: `${flaggedSplits.map((s) => s.category_label_ta).join(', ')} பிரிவுகளில் மூலப்பொருள் பிரிப்பு முறை கண்டறியப்பட்டது.`,
    });
  }

  // 7. Personal Allergen Match (Critical Avoid Trigger)
  const allergenFindings = findings.filter((f) => f.category === 'allergens');
  const matchedUserAllergies: string[] = [];

  for (const userAllergy of profile.allergies) {
    const normA = userAllergy.toLowerCase().trim();
    if (!normA) continue;
    const hitInFindings = allergenFindings.some(
      (f) =>
        f.ingredient_text.toLowerCase().includes(normA) ||
        f.canonical_name.toLowerCase().includes(normA) ||
        (normA === 'milk' && /casein|whey|dairy|lactose|butter|cream|cheese/i.test(f.ingredient_text + ' ' + f.canonical_name)) ||
        (normA === 'gluten' && /wheat|maida|barley|rye/i.test(f.ingredient_text + ' ' + f.canonical_name)) ||
        (normA === 'tree nuts' && /almond|cashew|walnut|pistachio|hazelnut/i.test(f.ingredient_text + ' ' + f.canonical_name))
    );
    const hitInAllIngredients = findings.some((f) => f.ingredient_text.toLowerCase().includes(normA));
    if (hitInFindings || hitInAllIngredients) {
      matchedUserAllergies.push(userAllergy);
    }
  }

  if (matchedUserAllergies.length > 0) {
    rawScore = Math.max(rawScore + 35, 82);
    factors.push({
      factor: 'allergen_match',
      points: 35,
      detail_en: `Matched your listed food allergy profile: ${matchedUserAllergies.join(', ')}.`,
      detail_ta: `உங்கள் உணவு ஒவ்வாமைப் பட்டியலுடன் பொருந்தியது: ${matchedUserAllergies.join(', ')}.`,
    });
    warnings.unshift({
      severity: 'critical',
      title_en: `ALLERGEN ALERT: Contains ${matchedUserAllergies.join(', ')}`,
      title_ta: `ஒவ்வாமை எச்சரிக்கை: ${matchedUserAllergies.join(', ')} உள்ளது`,
      message_en: `This product appears to contain ${matchedUserAllergies.join(', ')}, which is listed in your personal allergy profile. Avoid consumption.`,
      message_ta: `இந்த உணவில் உங்கள் சுயவிவரத்தில் உள்ள ஒவ்வாமைப் பொருளான ${matchedUserAllergies.join(', ')} கண்டறியப்பட்டுள்ளது. தவிர்க்கவும்.`,
    });
  } else if (allergenFindings.length > 0) {
    warnings.push({
      severity: 'info',
      title_en: 'Common Allergens Present',
      title_ta: 'பொதுவான ஒவ்வாமைப் பொருட்கள் உள்ளன',
      message_en: `Contains ${[...new Set(allergenFindings.map((a) => a.canonical_name.replace('Allergen: ', '')))].join(', ')} (not flagged in your allergy list).`,
      message_ta: `இதில் ${[...new Set(allergenFindings.map((a) => a.canonical_name.replace('Allergen: ', '')))].join(', ')} உள்ளது.`,
    });
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  let verdict: 'SAFE' | 'CAUTION' | 'AVOID' = 'SAFE';
  if (matchedUserAllergies.length > 0 || finalScore >= 67) {
    verdict = 'AVOID';
  } else if (finalScore >= 34) {
    verdict = 'CAUTION';
  }

  const explanation_en =
    verdict === 'AVOID'
      ? `Avoid recommended (Awareness Score ${finalScore}/100). ${matchedUserAllergies.length > 0 ? `Triggered by personal allergen match (${matchedUserAllergies.join(', ')}). ` : ''}Notable levels of flagged ingredients or nutrition thresholds aligned with your profile. For food awareness only, not medical advice.`
      : verdict === 'CAUTION'
      ? `Use with caution (Awareness Score ${finalScore}/100). Moderate amounts of added sugars, sodium, fats, or additives detected relative to WHO/ICMR food guidance. For food awareness only, not medical advice.`
      : `Relatively favorable profile (Awareness Score ${finalScore}/100). Low detected levels of hidden aliases and nutrients within WHO/ICMR moderation thresholds. For food awareness only, not medical advice.`;

  const explanation_ta =
    verdict === 'AVOID'
      ? `தவிர்க்கப் பரிந்துரைக்கப்படுகிறது (விழிப்புணர்வு மதிப்பெண் ${finalScore}/100). ${matchedUserAllergies.length > 0 ? `உங்கள் ஒவ்வாமைப் பொருள் (${matchedUserAllergies.join(', ')}) கண்டறியப்பட்டது. ` : ''}உங்கள் சுகாதார சுயவிவரத்திற்கு ஏற்ப அதிக சர்க்கரை, சோடியம் அல்லது சேர்க்கைகள் உள்ளன. இது உணவு விழிப்புணர்வுக்காக மட்டுமே, மருத்துவ ஆலோசனை அல்ல.`
      : verdict === 'CAUTION'
      ? `கவனத்துடன் பயன்படுத்தவும் (விழிப்புணர்வு மதிப்பெண் ${finalScore}/100). WHO/ICMR வழிகாட்டுதலின்படி மிதமான அளவு சர்க்கரை, சோடியம் அல்லது சேர்க்கைகள் கண்டறியப்பட்டுள்ளன. இது உணவு விழிப்புணர்வுக்காக மட்டுமே.`
      : `ஒப்பீட்டளவில் பாதுகாப்பான தேர்வு (விழிப்புணர்வு மதிப்பெண் ${finalScore}/100). மறைமுக தீங்கு விளைவிக்கும் பொருட்கள் குறைவாக உள்ளன. இது உணவு விழிப்புணர்வுக்காக மட்டுமே.`;

  return {
    risk_score: finalScore,
    verdict,
    factors,
    warnings,
    explanation_en,
    explanation_ta,
  };
}
