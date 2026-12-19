import test from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase } from '../db/database.ts';
import { detectIngredientAliases } from '../ai/aliasEngine.ts';
import { detectIngredientSplitting } from '../ai/splittingDetector.ts';
import { calculatePersonalizedRiskScore } from '../ai/riskScorer.ts';
import { analyzeLabelAuthenticity } from '../ai/authenticityChecker.ts';
import { runModelEvaluation } from '../ai/evaluator.ts';
import { cleanIngredientTokens } from '../ai/ocrExtractor.ts';

initDatabase();

test('cleanIngredientTokens splits nested parentheses and strips percentages', () => {
  const cleaned = cleanIngredientTokens([
    'Ingredients: Rolled Oats (45%)',
    'Choco Coating (Sugar, Palm Oil, Cocoa Powder)',
    'Salt*',
  ]);
  assert.deepEqual(cleaned, ['Rolled Oats', 'Choco Coating', 'Sugar', 'Palm Oil', 'Cocoa Powder', 'Salt']);
});

test('Alias engine detects exact, fuzzy OCR typos, and leaves unknown items unrecognized', () => {
  const findings = detectIngredientAliases([
    'Maltodextrin',
    'Gluc0se syrup',
    'Tartrazlne',
    'Organic Rolled Oats',
  ]);

  assert.equal(findings[0].category, 'sugar');
  assert.equal(findings[0].match_method, 'exact');

  assert.equal(findings[1].category, 'sugar');
  assert.ok(findings[1].confidence >= 0.8);

  assert.equal(findings[2].category, 'artificial_additives');
  assert.ok(findings[2].confidence >= 0.8);

  assert.equal(findings[3].category, 'unrecognized');
});

test('Splitting detector computes exact position weight w(i) = (n - i + 1)/n and flags 3+ sugar aliases', () => {
  const ingredients = ['Wheat Flour', 'Rolled Oats', 'Glucose Syrup', 'Maltodextrin', 'Invert Syrup', 'Dextrose', 'Salt'];
  const findings = detectIngredientAliases(ingredients);
  const { groups, updatedFindings } = detectIngredientSplitting(findings);

  const sugarGroup = groups.find((g) => g.category === 'sugar');
  assert.ok(sugarGroup);
  assert.equal(sugarGroup.alias_count, 4);
  assert.equal(sugarGroup.flagged, true);
  assert.ok(sugarGroup.effective_rank < sugarGroup.original_top_rank);
  assert.equal(updatedFindings[2].splitting_flag, true);
});

test('Personalized risk scorer elevates risk for diabetes and triggers AVOID on personal allergen match', () => {
  const findings = detectIngredientAliases(['Rolled Oats', 'Whey Powder', 'Cane Sugar']);
  const { groups } = detectIngredientSplitting(findings);
  const nutrition = {
    calories_kcal: 380,
    total_fat_g: 8,
    saturated_fat_g: 2,
    trans_fat_g: 0,
    carbohydrates_g: 62,
    total_sugars_g: 18,
    added_sugars_g: 16,
    protein_g: 9,
    sodium_mg: 180,
    salt_g: 0.45,
    serving_size_g: 40,
  };

  const result = calculatePersonalizedRiskScore({
    nutrition,
    findings,
    splittingGroups: groups,
    profile: {
      age: 35,
      weight: 72,
      healthConditions: ['Diabetes'],
      allergies: ['Milk'],
    },
  });

  assert.equal(result.verdict, 'AVOID');
  assert.ok(result.risk_score >= 75);
  assert.ok(result.warnings.some((w) => w.title_en.includes('ALLERGEN ALERT')));
});

test('Authenticity checker flags impossible sugar > total carbohydrates math', async () => {
  const findings = detectIngredientAliases(['Sugar', 'Water']);
  const auth = await analyzeLabelAuthenticity({
    nutrition: {
      calories_kcal: 200,
      total_fat_g: 0,
      saturated_fat_g: 0,
      trans_fat_g: 0,
      carbohydrates_g: 12,
      total_sugars_g: 25,
      added_sugars_g: 25,
      protein_g: 0,
      sodium_mg: 10,
      salt_g: null,
      serving_size_g: 100,
    },
    findings,
    barcode: '',
    fssaiNumber: '10012022000123',
    mfgDate: '2026-01-10',
    expDate: '2027-01-10',
    ocrConfidence: 0.92,
    lowResolution: false,
    imageQualityNotes: 'Sharp capture',
  });

  const sugarCheck = auth.checks.find((c) => c.id === 'sugar_vs_carbs');
  assert.equal(sugarCheck?.status, 'failed');
  assert.ok(auth.authenticity_score >= 20);
});

test('Evaluation benchmark achieves strong F1 score across alias categories', () => {
  const metrics = runModelEvaluation();
  assert.ok(metrics.precision >= 0.85, `Expected precision >= 0.85, got ${metrics.precision}`);
  assert.ok(metrics.recall >= 0.85, `Expected recall >= 0.85, got ${metrics.recall}`);
  assert.ok(metrics.f1_score >= 0.85, `Expected f1 >= 0.85, got ${metrics.f1_score}`);
  assert.equal(metrics.splitting_benchmark.correct_flags, 2);
});
