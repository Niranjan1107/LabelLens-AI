export type IngredientCategory =
  | 'sugar'
  | 'sodium'
  | 'unhealthy_fats'
  | 'allergens'
  | 'artificial_additives'
  | 'unrecognized';

export interface NutritionPer100g {
  calories_kcal: number | null;
  total_fat_g: number | null;
  saturated_fat_g: number | null;
  trans_fat_g: number | null;
  carbohydrates_g: number | null;
  total_sugars_g: number | null;
  added_sugars_g: number | null;
  protein_g: number | null;
  sodium_mg: number | null;
  salt_g: number | null;
  serving_size_g: number | null;
}

export interface OcrExtractionResult {
  has_ingredient_label: boolean;
  failure_reason?: string;
  raw_ocr_text: string;
  ocr_confidence: number;
  image_quality_notes: string;
  product_name: string;
  brand: string;
  barcode: string;
  fssai_number: string;
  mfg_date: string;
  exp_date: string;
  ingredients_list: string[];
  nutrition_per_100g: NutritionPer100g;
}

export interface AliasDictionaryEntry {
  alias_id: number;
  alias: string;
  canonical_name: string;
  category: Exclude<IngredientCategory, 'unrecognized'>;
  severity_weight: number;
  explanation: string;
  explanation_ta: string;
}

export interface IngredientFinding {
  ingredient_text: string;
  canonical_name: string;
  category: IngredientCategory;
  confidence: number;
  match_method: 'exact' | 'fuzzy' | 'embedding' | 'unrecognized';
  splitting_flag: boolean;
  position_index: number;
  position_weight: number;
  severity_weight: number;
  explanation_en: string;
  explanation_ta: string;
}

export interface SplittingGroupResult {
  category: Exclude<IngredientCategory, 'unrecognized' | 'allergens'>;
  category_label_en: string;
  category_label_ta: string;
  aliases: Array<{
    ingredient_text: string;
    canonical_name: string;
    position_index: number;
    position_weight: number;
  }>;
  alias_count: number;
  combined_weight: number;
  original_top_rank: number;
  effective_rank: number;
  flagged: boolean;
  explanation_en: string;
  explanation_ta: string;
}

export interface HealthProfileInput {
  age: number | null;
  weight: number | null;
  healthConditions: string[];
  allergies: string[];
}

export interface ScoreFactor {
  factor: string;
  points: number;
  detail_en: string;
  detail_ta: string;
}

export interface PersonalWarning {
  severity: 'critical' | 'warning' | 'info';
  title_en: string;
  title_ta: string;
  message_en: string;
  message_ta: string;
}

export interface RiskScoringResult {
  risk_score: number;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  factors: ScoreFactor[];
  warnings: PersonalWarning[];
  explanation_en: string;
  explanation_ta: string;
}

export interface AuthenticityCheckItem {
  id: string;
  name_en: string;
  name_ta: string;
  status: 'passed' | 'failed' | 'not_applicable';
  detail_en: string;
  detail_ta: string;
  risk_points: number;
}

export interface AuthenticityResult {
  authenticity_score: number;
  summary_en: string;
  summary_ta: string;
  checks: AuthenticityCheckItem[];
  open_food_facts_match: {
    found: boolean;
    product_name?: string;
    nutriscore?: string;
    ingredients_text?: string;
  } | null;
}

export interface HealthierAlternative {
  product_name: string;
  brand: string;
  nutriscore_grade: string;
  sugars_100g: number | null;
  sodium_mg_100g: number | null;
  image_url: string | null;
  product_url: string;
  reason_en: string;
  reason_ta: string;
}
