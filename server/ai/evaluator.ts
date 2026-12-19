import { detectIngredientAliases } from './aliasEngine.ts';
import { detectIngredientSplitting } from './splittingDetector.ts';
import type { IngredientCategory } from './types.ts';

export interface BenchmarkCase {
  id: string;
  ingredient: string;
  expectedCategory: IngredientCategory;
}

export interface EvaluationMetrics {
  total_cases: number;
  true_positives: number;
  false_positives: number;
  false_negatives: number;
  precision: number;
  recall: number;
  f1_score: number;
  accuracy: number;
  splitting_benchmark: {
    cases_tested: number;
    correct_flags: number;
  };
  per_category: Array<{
    category: IngredientCategory;
    total: number;
    correct: number;
    accuracy: number;
  }>;
  sample_predictions: Array<{
    ingredient: string;
    expected: IngredientCategory;
    predicted: IngredientCategory;
    confidence: number;
    method: string;
    correct: boolean;
  }>;
}

const BENCHMARK_CASES: BenchmarkCase[] = [
  { id: 'c1', ingredient: 'Maltodextrin', expectedCategory: 'sugar' },
  { id: 'c2', ingredient: 'Maltodextnn', expectedCategory: 'sugar' }, // OCR typo
  { id: 'c3', ingredient: 'Gluc0se syrup', expectedCategory: 'sugar' }, // OCR 0/o substitution
  { id: 'c4', ingredient: 'Invert syrup', expectedCategory: 'sugar' },
  { id: 'c5', ingredient: 'Jaggery powder', expectedCategory: 'sugar' },
  { id: 'c6', ingredient: 'Sodium benzoate', expectedCategory: 'sodium' },
  { id: 'c7', ingredient: 'Monosodium glutamat', expectedCategory: 'sodium' }, // truncated OCR
  { id: 'c8', ingredient: 'Disodium phosphate', expectedCategory: 'sodium' },
  { id: 'c9', ingredient: 'Palm oil', expectedCategory: 'unhealthy_fats' },
  { id: 'c10', ingredient: 'Hydrogenated oil', expectedCategory: 'unhealthy_fats' },
  { id: 'c11', ingredient: 'Vanaspati', expectedCategory: 'unhealthy_fats' },
  { id: 'c12', ingredient: 'Whey powder', expectedCategory: 'allergens' },
  { id: 'c13', ingredient: 'Casein', expectedCategory: 'allergens' },
  { id: 'c14', ingredient: 'Soy lecithin', expectedCategory: 'allergens' },
  { id: 'c15', ingredient: 'Tartrazine', expectedCategory: 'artificial_additives' },
  { id: 'c16', ingredient: 'E110', expectedCategory: 'artificial_additives' },
  { id: 'c17', ingredient: 'Rolled oats', expectedCategory: 'unrecognized' },
  { id: 'c18', ingredient: 'Organic Ceylon Cinnamon', expectedCategory: 'unrecognized' },
];

export function runModelEvaluation(): EvaluationMetrics {
  const inputs = BENCHMARK_CASES.map((c) => c.ingredient);
  const predictions = detectIngredientAliases(inputs);

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let exactCorrect = 0;

  const catMap = new Map<IngredientCategory, { total: number; correct: number }>();

  const sample_predictions = BENCHMARK_CASES.map((bc, idx) => {
    const pred = predictions[idx];
    const isCorrect = pred.category === bc.expectedCategory;
    if (isCorrect) exactCorrect++;

    const isExpectedHarmful = bc.expectedCategory !== 'unrecognized';
    const isPredictedHarmful = pred.category !== 'unrecognized';

    if (isExpectedHarmful && isPredictedHarmful && isCorrect) tp++;
    else if (!isExpectedHarmful && isPredictedHarmful) fp++;
    else if (isExpectedHarmful && (!isPredictedHarmful || !isCorrect)) {
      if (isPredictedHarmful) fp++;
      fn++;
    }

    const curr = catMap.get(bc.expectedCategory) ?? { total: 0, correct: 0 };
    curr.total++;
    if (isCorrect) curr.correct++;
    catMap.set(bc.expectedCategory, curr);

    return {
      ingredient: bc.ingredient,
      expected: bc.expectedCategory,
      predicted: pred.category,
      confidence: pred.confidence,
      method: pred.match_method,
      correct: isCorrect,
    };
  });

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // Splitting detector benchmark: 2 test cases (1 split sugar bar, 1 clean oat bar)
  const splitCase = detectIngredientAliases([
    'Rolled Oats',
    'Almonds',
    'Glucose Syrup',
    'Maltodextrin',
    'Invert Syrup',
    'Dextrose',
    'Salt',
  ]);
  const splitRes = detectIngredientSplitting(splitCase);
  const splitDetected = splitRes.groups.some((g) => g.category === 'sugar' && g.flagged);

  const cleanCase = detectIngredientAliases(['Rolled Oats', 'Almonds', 'Cinnamon', 'Sea Salt']);
  const cleanRes = detectIngredientSplitting(cleanCase);
  const cleanNotFlagged = !cleanRes.groups.some((g) => g.flagged);

  const per_category = Array.from(catMap.entries()).map(([category, stats]) => ({
    category,
    total: stats.total,
    correct: stats.correct,
    accuracy: Number((stats.correct / stats.total).toFixed(3)),
  }));

  return {
    total_cases: BENCHMARK_CASES.length,
    true_positives: tp,
    false_positives: fp,
    false_negatives: fn,
    precision: Number(precision.toFixed(3)),
    recall: Number(recall.toFixed(3)),
    f1_score: Number(f1.toFixed(3)),
    accuracy: Number((exactCorrect / BENCHMARK_CASES.length).toFixed(3)),
    splitting_benchmark: {
      cases_tested: 2,
      correct_flags: Number(splitDetected) + Number(cleanNotFlagged),
    },
    per_category,
    sample_predictions,
  };
}
