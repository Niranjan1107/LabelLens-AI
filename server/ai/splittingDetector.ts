import type { IngredientFinding, SplittingGroupResult } from './types.ts';

type SplitCategory = 'sugar' | 'sodium' | 'unhealthy_fats' | 'artificial_additives';

const CATEGORY_LABELS: Record<SplitCategory, { en: string; ta: string }> = {
  sugar: { en: 'Hidden Sugars & Sweeteners', ta: 'மறைமுக சர்க்கரை வகைகள்' },
  sodium: { en: 'Sodium Compounds', ta: 'சோடியம் சேர்மங்கள்' },
  unhealthy_fats: { en: 'Unhealthy / Saturated Fats', ta: 'நிறைவுற்ற மற்றும் டிரான்ஸ் கொழுப்புகள்' },
  artificial_additives: { en: 'Artificial Additives & Dyes', ta: 'செயற்கை நிறமிகள் மற்றும் சேர்க்கைகள்' },
};

export function detectIngredientSplitting(findings: IngredientFinding[]): {
  groups: SplittingGroupResult[];
  updatedFindings: IngredientFinding[];
} {
  const n = Math.max(1, findings.length);
  const categories: SplitCategory[] = ['sugar', 'sodium', 'unhealthy_fats', 'artificial_additives'];

  const groups: SplittingGroupResult[] = [];
  const flaggedCategories = new Set<SplitCategory>();

  for (const cat of categories) {
    const matches = findings.filter((f) => f.category === cat);
    if (matches.length === 0) continue;

    const combinedWeight = Number(
      matches.reduce((acc, m) => acc + m.position_weight, 0).toFixed(4)
    );
    const originalTopRank = Math.min(...matches.map((m) => m.position_index));

    // Calculate effective rank: how high this consolidated category would rank against all other single ingredients
    const otherWeights = findings
      .filter((f) => f.category !== cat)
      .map((f) => f.position_weight);

    let effectiveRank = 1;
    for (const ow of otherWeights) {
      if (ow > combinedWeight) effectiveRank++;
    }
    effectiveRank = Math.min(n, effectiveRank);

    const rankImprovement = originalTopRank - effectiveRank;
    // Flag potential splitting pattern when >= 3 aliases exist OR (>= 2 aliases and effective rank shifts significantly into top 2)
    const isFlagged =
      matches.length >= 3 ||
      (matches.length >= 2 && (rankImprovement >= 2 || (originalTopRank >= 3 && effectiveRank <= 2)));

    if (isFlagged) {
      flaggedCategories.add(cat);
    }

    const labels = CATEGORY_LABELS[cat];
    const aliasNames = matches.map((m) => m.ingredient_text).join(', ');

    const explanation_en = isFlagged
      ? `Potential ingredient splitting pattern observed: ${matches.length} ${labels.en.toLowerCase()} (${aliasNames}) appear separately. While their earliest individual position is #${originalTopRank}, their combined position-weighted score (${combinedWeight.toFixed(2)}) places this category at an effective rank of #${effectiveRank}.`
      : `${matches.length} ingredient(s) found in ${labels.en.toLowerCase()} with combined weight ${combinedWeight.toFixed(2)} (effective rank #${effectiveRank}). Does not meet multi-alias splitting threshold.`;

    const explanation_ta = isFlagged
      ? `சாத்தியமான மூலப்பொருள் பிரிப்பு முறை கண்டறியப்பட்டது: ${matches.length} ${labels.ta} (${aliasNames}) தனித்தனியாகப் பட்டியலிடப்பட்டுள்ளன. தனிப்பட்ட முதல் இடம் #${originalTopRank} ஆக இருந்தாலும், ஒருங்கிணைந்த எடை மதிப்பெண் (${combinedWeight.toFixed(2)}) அடிப்படையில் இதன் பயனுள்ள தரம் #${effectiveRank} இடத்திற்கு உயர்கிறது.`
      : `${labels.ta} பிரிவில் ${matches.length} பொருள்(கள்) உள்ளன (பயனுள்ள தரம் #${effectiveRank}). பிரிப்பு வரம்பை எட்டவில்லை.`;

    groups.push({
      category: cat,
      category_label_en: labels.en,
      category_label_ta: labels.ta,
      aliases: matches.map((m) => ({
        ingredient_text: m.ingredient_text,
        canonical_name: m.canonical_name,
        position_index: m.position_index,
        position_weight: m.position_weight,
      })),
      alias_count: matches.length,
      combined_weight: combinedWeight,
      original_top_rank: originalTopRank,
      effective_rank: effectiveRank,
      flagged: isFlagged,
      explanation_en,
      explanation_ta,
    });
  }

  const updatedFindings = findings.map((f) => ({
    ...f,
    splitting_flag: f.category !== 'unrecognized' && f.category !== 'allergens' && flaggedCategories.has(f.category as SplitCategory),
  }));

  // Sort flagged groups first, then by combined weight descending
  groups.sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.combined_weight - a.combined_weight);

  return { groups, updatedFindings };
}
