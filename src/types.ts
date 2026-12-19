export type Language = 'en' | 'ta';

export type IngredientCategory =
  | 'sugar'
  | 'sodium'
  | 'unhealthy_fats'
  | 'allergens'
  | 'artificial_additives'
  | 'unrecognized';

export interface NotificationPreferences {
  scanCompleted: boolean;
  allergenAlert: boolean;
  weeklySummary: boolean;
  reportAvailable: boolean;
}

export interface PrivacyPreferences {
  storeScanHistory: boolean;
  analyticsOptIn: boolean;
  showRecommendations: boolean;
}

export interface HealthProfile {
  age: number | null;
  weight: number | null;
  healthConditions: string[];
  allergies: string[];
  dietaryPreferences: string[];
  updatedAt: string | null;
}

export interface User {
  userId: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  location: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  preferredLanguage: Language;
  onboardingCompleted: boolean;
  notificationPrefs: NotificationPreferences;
  privacyPrefs: PrivacyPreferences;
  createdAt: string;
  healthProfile: HealthProfile;
}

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

export interface IngredientFinding {
  ingredient_text: string;
  canonical_name: string;
  category: IngredientCategory;
  confidence: number;
  match_method: 'exact' | 'fuzzy' | 'embedding' | 'unrecognized';
  splitting_flag: boolean;
  position_index: number;
  position_weight: number;
  explanation_en: string;
  explanation_ta: string;
}

export interface SplittingGroup {
  category: string;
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

export interface PersonalWarning {
  severity: 'critical' | 'warning' | 'info';
  title_en: string;
  title_ta: string;
  message_en: string;
  message_ta: string;
}

export interface AuthenticityCheck {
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
  checks: AuthenticityCheck[];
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

export interface ScoreFactor {
  factor: string;
  points: number;
  detail_en: string;
  detail_ta: string;
}

export interface ScanReport {
  scan_id: number;
  product_name: string;
  brand: string;
  image_path: string;
  barcode: string;
  extracted_text: string;
  ingredients: string[];
  findings: IngredientFinding[];
  splitting_groups: SplittingGroup[];
  nutrition: NutritionPer100g;
  risk_score: number;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  score_factors: ScoreFactor[];
  warnings: PersonalWarning[];
  authenticity_score: number;
  authenticity: AuthenticityResult;
  alternatives: HealthierAlternative[];
  explanation_en: string;
  explanation_ta: string;
  created_at: string;
}

export interface ScanSummaryItem {
  scan_id: number;
  product_name: string;
  brand: string;
  image_path: string;
  barcode: string;
  risk_score: number;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  authenticity_score: number;
  created_at: string;
}

export interface DashboardAnalytics {
  summary: {
    totalScans: number;
    safeCount: number;
    cautionCount: number;
    avoidCount: number;
    avgRiskScore: number;
  };
  weeklyActivity: Array<{
    day: string;
    date: string;
    scans: number;
    avgRisk: number;
  }>;
  verdictDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  categoryCounts: Array<{
    category: string;
    count: number;
  }>;
  recentScans: Array<{
    scan_id: number;
    product_name: string;
    brand?: string;
    image_path?: string;
    risk_score: number;
    verdict: 'SAFE' | 'CAUTION' | 'AVOID';
    created_at: string;
  }>;
  recentAlerts: Array<{
    scan_id: number;
    product_name: string;
    created_at: string;
    severity: string;
    title_en: string;
    title_ta: string;
    message_en: string;
    message_ta: string;
  }>;
  recommendedAlternatives?: Array<
    HealthierAlternative & {
      for_product_name: string;
      for_scan_id: number;
    }
  >;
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

export interface ExplorerAnalysisResult {
  analyzed: boolean;
  ingredients: string[];
  findings: IngredientFinding[];
  splitting_groups: SplittingGroup[];
  risk_score: number;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  warnings: PersonalWarning[];
  factors: ScoreFactor[];
  explanation_en: string;
  explanation_ta: string;
}

export interface CompareSubject {
  product_name: string;
  brand: string;
  image_url: string;
  barcode: string;
  nutrition: NutritionPer100g;
  ingredients: string[];
  allergens: string[];
  additives: string[];
  sugar_aliases: string[];
  risk_score: number | null;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID' | null;
  analyzed: boolean;
}

export interface CompareResponse {
  productA: CompareSubject;
  productB: CompareSubject;
  personalizedSummary: {
    betterChoiceName: string | null;
    insights_en: string[];
    insights_ta: string[];
  };
}

export interface ScanRecommendationGroup {
  scan_id: number;
  scanned_product_name: string;
  scanned_brand: string;
  scanned_image_path: string;
  scanned_risk_score: number;
  scanned_verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  scanned_sugars_100g: number | null;
  scanned_sodium_mg_100g: number | null;
  alternatives: HealthierAlternative[];
}

export interface RecommendationsResponse {
  scanBasedRecommendations: ScanRecommendationGroup[];
  healthyCatalog: ExplorerProduct[];
}

export interface FavoriteItem {
  favorite_id: number;
  source_type: string;
  scan_id: number | null;
  barcode: string;
  product_name: string;
  brand: string;
  category: string;
  image_url: string;
  ingredients_text: string;
  nutrition: NutritionPer100g;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID' | null;
  risk_score: number | null;
  product_url: string;
  created_at: string;
}

export interface NotificationItem {
  notification_id: number;
  type: string;
  title_en: string;
  title_ta: string;
  message_en: string;
  message_ta: string;
  link_path: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  notifications: NotificationItem[];
}

export interface NutritionInsightsResponse {
  range: 'weekly' | 'monthly';
  summary: {
    totalScans: number;
    allTimeScans: number;
    safeCount: number;
    cautionCount: number;
    avoidCount: number;
    avgRiskScore: number;
    avgSugarG: number;
    avgSodiumMg: number;
  };
  verdictDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  trendSeries: Array<{
    label: string;
    date: string;
    scans: number;
    avgRisk: number;
    avgSugarG: number;
    avgSodiumMg: number;
  }>;
  topIngredients: Array<{
    canonical_name: string;
    category: string;
    count: number;
  }>;
}
