import { db } from '../db/database.ts';
import type { AliasDictionaryEntry, IngredientFinding } from './types.ts';

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Levenshtein distance & similarity ratio (RapidFuzz ratio equivalent)
export function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;

  const matrix: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  const dist = matrix[a.length][b.length];
  return 1 - dist / Math.max(a.length, b.length);
}

// RapidFuzz token_sort_ratio equivalent
export function tokenSortRatio(a: string, b: string): number {
  const sortTokens = (s: string) =>
    normalizeText(s)
      .split(' ')
      .filter(Boolean)
      .sort()
      .join(' ');
  return levenshteinRatio(sortTokens(a), sortTokens(b));
}

// Jaro-Winkler similarity for OCR character substitution resilience
export function jaroWinklerSimilarity(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length;
  const len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0;

  const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);

  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro = (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, len1, len2); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

// Character 3-gram cosine embedding similarity (fast deterministic embedding matching)
function charNgramVector(text: string, n = 3): Map<string, number> {
  const padded = `  ${normalizeText(text)}  `;
  const vec = new Map<string, number>();
  for (let i = 0; i <= padded.length - n; i++) {
    const gram = padded.slice(i, i + n);
    vec.set(gram, (vec.get(gram) ?? 0) + 1);
  }
  return vec;
}

export function ngramCosineSimilarity(a: string, b: string): number {
  const va = charNgramVector(a);
  const vb = charNgramVector(b);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [gram, val] of va) {
    magA += val * val;
    if (vb.has(gram)) {
      dot += val * (vb.get(gram) ?? 0);
    }
  }
  for (const val of vb.values()) {
    magB += val * val;
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function loadAliasDictionary(): AliasDictionaryEntry[] {
  return db
    .prepare(
      'SELECT alias_id, alias, canonical_name, category, severity_weight, explanation, explanation_ta FROM alias_dictionary ORDER BY alias_id ASC'
    )
    .all() as unknown as AliasDictionaryEntry[];
}

export function detectIngredientAliases(
  ingredients: string[],
  customDictionary?: AliasDictionaryEntry[]
): IngredientFinding[] {
  const dictionary = customDictionary ?? loadAliasDictionary();
  const n = Math.max(1, ingredients.length);

  return ingredients.map((rawIngredient, idx) => {
    const posIndex = idx + 1;
    const positionWeight = Number(((n - posIndex + 1) / n).toFixed(4));
    const normIng = normalizeText(rawIngredient);

    // 1. Exact matching (exact string or exact word-boundary phrase inside ingredient)
    let bestExact: AliasDictionaryEntry | null = null;
    let bestExactLen = 0;

    for (const entry of dictionary) {
      const normAlias = normalizeText(entry.alias);
      if (!normAlias) continue;
      if (normIng === normAlias) {
        bestExact = entry;
        bestExactLen = normAlias.length + 100;
        break;
      }
      const boundaryRegex = new RegExp(`(^|\\s)${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
      if (boundaryRegex.test(normIng) && normAlias.length > bestExactLen) {
        bestExact = entry;
        bestExactLen = normAlias.length;
      }
    }

    if (bestExact) {
      return {
        ingredient_text: rawIngredient,
        canonical_name: bestExact.canonical_name,
        category: bestExact.category,
        confidence: 1.0,
        match_method: 'exact',
        splitting_flag: false,
        position_index: posIndex,
        position_weight: positionWeight,
        severity_weight: bestExact.severity_weight,
        explanation_en: bestExact.explanation,
        explanation_ta: bestExact.explanation_ta || bestExact.explanation,
      };
    }

    // 2. Fuzzy matching (RapidFuzz tokenSortRatio + Jaro-Winkler)
    let bestFuzzyEntry: AliasDictionaryEntry | null = null;
    let bestFuzzyScore = 0;

    // Also evaluate sliding windows of words when ingredient string is slightly longer
    const ingWords = normIng.split(' ').filter(Boolean);
    for (const entry of dictionary) {
      const normAlias = normalizeText(entry.alias);
      if (!normAlias || normAlias.length < 3) continue;

      const tsr = tokenSortRatio(normIng, normAlias);
      const jw = jaroWinklerSimilarity(normIng, normAlias);
      let score = Math.max(tsr, (tsr + jw) / 2);

      // Check word substrings if ingredient has qualifiers
      const aliasWordCount = normAlias.split(' ').length;
      if (ingWords.length > aliasWordCount) {
        for (let w = 0; w <= ingWords.length - aliasWordCount; w++) {
          const slice = ingWords.slice(w, w + aliasWordCount).join(' ');
          const sliceScore = Math.max(tokenSortRatio(slice, normAlias), (levenshteinRatio(slice, normAlias) + jaroWinklerSimilarity(slice, normAlias)) / 2);
          if (sliceScore > score) score = sliceScore;
        }
      }

      if (score > bestFuzzyScore) {
        bestFuzzyScore = score;
        bestFuzzyEntry = entry;
      }
    }

    if (bestFuzzyEntry && bestFuzzyScore >= 0.84) {
      return {
        ingredient_text: rawIngredient,
        canonical_name: bestFuzzyEntry.canonical_name,
        category: bestFuzzyEntry.category,
        confidence: Number(bestFuzzyScore.toFixed(3)),
        match_method: 'fuzzy',
        splitting_flag: false,
        position_index: posIndex,
        position_weight: positionWeight,
        severity_weight: bestFuzzyEntry.severity_weight,
        explanation_en: `${bestFuzzyEntry.explanation} (Matched via fuzzy text similarity ${Math.round(bestFuzzyScore * 100)}%)`,
        explanation_ta: bestFuzzyEntry.explanation_ta || bestFuzzyEntry.explanation,
      };
    }

    // 3. Character N-gram Embedding Cosine Similarity
    let bestEmbEntry: AliasDictionaryEntry | null = null;
    let bestEmbScore = 0;
    for (const entry of dictionary) {
      const normAlias = normalizeText(entry.alias);
      if (normAlias.length < 4) continue;
      const cos = ngramCosineSimilarity(normIng, normAlias);
      if (cos > bestEmbScore) {
        bestEmbScore = cos;
        bestEmbEntry = entry;
      }
    }

    if (bestEmbEntry && bestEmbScore >= 0.78) {
      return {
        ingredient_text: rawIngredient,
        canonical_name: bestEmbEntry.canonical_name,
        category: bestEmbEntry.category,
        confidence: Number(bestEmbScore.toFixed(3)),
        match_method: 'embedding',
        splitting_flag: false,
        position_index: posIndex,
        position_weight: positionWeight,
        severity_weight: bestEmbEntry.severity_weight,
        explanation_en: `${bestEmbEntry.explanation} (Matched via n-gram embedding similarity ${Math.round(bestEmbScore * 100)}%)`,
        explanation_ta: bestEmbEntry.explanation_ta || bestEmbEntry.explanation,
      };
    }

    // 4. Unrecognized / non-flagged ingredient (never force-classified!)
    return {
      ingredient_text: rawIngredient,
      canonical_name: 'Unrecognized / General Ingredient',
      category: 'unrecognized',
      confidence: Number(Math.max(bestFuzzyScore, bestEmbScore, 0).toFixed(3)),
      match_method: 'unrecognized',
      splitting_flag: false,
      position_index: posIndex,
      position_weight: positionWeight,
      severity_weight: 0,
      explanation_en:
        'Not matched to any harmful alias in the dictionary. Marked as unrecognized / general food ingredient.',
      explanation_ta:
        'தீங்கு விளைவிக்கும் மாற்றுப்பெயர் அகராதியில் பொருந்தவில்லை. அடையாளம் காணப்படாத அல்லது சாதாரண உணவுப் பொருளாகக் குறிக்கப்பட்டது.',
    };
  });
}
