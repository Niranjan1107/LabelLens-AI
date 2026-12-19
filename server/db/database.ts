import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'labellens.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      reset_token_hash TEXT,
      reset_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS health_profiles (
      profile_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      age INTEGER,
      weight REAL,
      health_conditions TEXT NOT NULL DEFAULT '[]',
      allergies TEXT NOT NULL DEFAULT '[]',
      dietary_preferences TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scans (
      scan_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      brand TEXT DEFAULT '',
      image_path TEXT NOT NULL,
      barcode TEXT DEFAULT '',
      extracted_text TEXT NOT NULL,
      ingredients_json TEXT NOT NULL,
      nutrition_json TEXT NOT NULL,
      risk_score INTEGER NOT NULL,
      verdict TEXT NOT NULL,
      authenticity_score INTEGER NOT NULL,
      authenticity_json TEXT NOT NULL,
      splitting_json TEXT NOT NULL,
      warnings_json TEXT NOT NULL,
      explanation_en TEXT NOT NULL,
      explanation_ta TEXT NOT NULL,
      alternatives_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scan_findings (
      finding_id INTEGER PRIMARY KEY AUTOINCREMENT,
      scan_id INTEGER NOT NULL,
      ingredient_text TEXT NOT NULL,
      canonical_name TEXT NOT NULL,
      category TEXT NOT NULL,
      confidence REAL NOT NULL,
      match_method TEXT NOT NULL DEFAULT 'exact',
      splitting_flag INTEGER NOT NULL DEFAULT 0,
      position_index INTEGER NOT NULL DEFAULT 1,
      position_weight REAL NOT NULL DEFAULT 1.0,
      explanation_en TEXT NOT NULL DEFAULT '',
      explanation_ta TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (scan_id) REFERENCES scans(scan_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alias_dictionary (
      alias_id INTEGER PRIMARY KEY AUTOINCREMENT,
      alias TEXT NOT NULL UNIQUE,
      canonical_name TEXT NOT NULL,
      category TEXT NOT NULL,
      severity_weight REAL NOT NULL DEFAULT 1.0,
      explanation TEXT NOT NULL,
      explanation_ta TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products_cache (
      barcode TEXT PRIMARY KEY,
      product_name TEXT NOT NULL,
      ingredients TEXT NOT NULL,
      nutrition_json TEXT NOT NULL,
      cached_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS favorites (
      favorite_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'openfoodfacts',
      scan_id INTEGER,
      barcode TEXT DEFAULT '',
      product_name TEXT NOT NULL,
      brand TEXT DEFAULT '',
      category TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      ingredients_text TEXT DEFAULT '',
      nutrition_json TEXT NOT NULL DEFAULT '{}',
      verdict TEXT,
      risk_score INTEGER,
      product_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title_en TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      message_en TEXT NOT NULL,
      message_ta TEXT NOT NULL,
      link_path TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );
  `);

  // Safe non-destructive migrations for existing databases
  ensureColumn('users', 'username', "TEXT DEFAULT ''");
  ensureColumn('users', 'phone', "TEXT DEFAULT ''");
  ensureColumn('users', 'date_of_birth', "TEXT DEFAULT ''");
  ensureColumn('users', 'gender', "TEXT DEFAULT ''");
  ensureColumn('users', 'location', "TEXT DEFAULT ''");
  ensureColumn('users', 'avatar_path', "TEXT DEFAULT ''");
  ensureColumn('users', 'pending_email', 'TEXT');
  ensureColumn('users', 'email_change_code_hash', 'TEXT');
  ensureColumn('users', 'email_change_expires_at', 'TEXT');
  ensureColumn(
    'users',
    'notification_prefs_json',
    `TEXT DEFAULT '{"scanCompleted":true,"allergenAlert":true,"weeklySummary":true,"reportAvailable":true}'`
  );
  ensureColumn(
    'users',
    'privacy_prefs_json',
    `TEXT DEFAULT '{"storeScanHistory":true,"analyticsOptIn":true,"showRecommendations":true}'`
  );
  ensureColumn('health_profiles', 'dietary_preferences', "TEXT NOT NULL DEFAULT '[]'");

  seedAliasDictionary();
}

interface AliasSeed {
  alias: string;
  canonical_name: string;
  category: 'sugar' | 'sodium' | 'unhealthy_fats' | 'allergens' | 'artificial_additives';
  severity_weight: number;
  explanation: string;
  explanation_ta: string;
}

const ALIAS_SEEDS: AliasSeed[] = [
  // Sugar aliases
  {
    alias: 'maltodextrin',
    canonical_name: 'Added Sugar (Maltodextrin)',
    category: 'sugar',
    severity_weight: 1.25,
    explanation: 'High-glycemic starch derivative that spikes blood glucose rapidly despite not always being listed as sugar.',
    explanation_ta: 'மால்டோடெக்ஸ்ட்ரின் என்பது சர்க்கரையாகக் குறிப்பிடப்படாவிட்டாலும் இரத்த சர்க்கரையை விரைவாக உயர்த்தும் மாவுச்சத்துப் பொருளாகும்.',
  },
  {
    alias: 'dextrose',
    canonical_name: 'Added Sugar (Dextrose)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'Simple glucose sugar derived from corn that elevates blood sugar quickly.',
    explanation_ta: 'டெக்ஸ்ட்ரோஸ் என்பது சோளத்திலிருந்து பெறப்படும் எளிய குளுக்கோஸ் சர்க்கரை; இது இரத்த சர்க்கரையை வேகமாக உயர்த்தும்.',
  },
  {
    alias: 'glucose syrup',
    canonical_name: 'Added Sugar (Glucose Syrup)',
    category: 'sugar',
    severity_weight: 1.3,
    explanation: 'Concentrated liquid sweetener high in rapidly absorbed glucose.',
    explanation_ta: 'குளுக்கோஸ் சிரப் என்பது உடனடியாக உடலில் உறிஞ்சப்படும் செறிவூட்டப்பட்ட திரவ இனிப்பூட்டி ஆகும்.',
  },
  {
    alias: 'liquid glucose',
    canonical_name: 'Added Sugar (Liquid Glucose)',
    category: 'sugar',
    severity_weight: 1.3,
    explanation: 'Refined syrup sweetener commonly used in confectionery and snacks.',
    explanation_ta: 'திரவ குளுக்கோஸ் என்பது மிட்டாய்கள் மற்றும் சிற்றுண்டிகளில் பயன்படுத்தப்படும் சுத்திகரிக்கப்பட்ட சர்க்கரை பாகு.',
  },
  {
    alias: 'invert syrup',
    canonical_name: 'Added Sugar (Invert Syrup)',
    category: 'sugar',
    severity_weight: 1.25,
    explanation: 'Chemically split sucrose mixture of glucose and fructose used to boost sweetness.',
    explanation_ta: 'இன்வெர்ட் சிரப் என்பது இனிப்பை அதிகரிக்கப் பயன்படும் குளுக்கோஸ் மற்றும் பிரக்டோஸ் கலவையாகும்.',
  },
  {
    alias: 'invert sugar',
    canonical_name: 'Added Sugar (Invert Sugar)',
    category: 'sugar',
    severity_weight: 1.25,
    explanation: 'Processed liquid sugar that contributes directly to free sugar intake.',
    explanation_ta: 'இன்வெர்ட் சர்க்கரை என்பது கூடுதல் சர்க்கரை அளவை அதிகரிக்கும் பதப்படுத்தப்பட்ட திரவ சர்க்கரையாகும்.',
  },
  {
    alias: 'high fructose corn syrup',
    canonical_name: 'Added Sugar (HFCS)',
    category: 'sugar',
    severity_weight: 1.4,
    explanation: 'Concentrated fructose-glucose syrup linked with excess calorie and sugar load.',
    explanation_ta: 'ஹை பிரக்டோஸ் கார்ன் சிரப் என்பது அதிக கலோரி மற்றும் சர்க்கரை சுமையை ஏற்படுத்தும் இனிப்பூட்டி.',
  },
  {
    alias: 'corn syrup',
    canonical_name: 'Added Sugar (Corn Syrup)',
    category: 'sugar',
    severity_weight: 1.25,
    explanation: 'Refined syrup derived from corn starch used as a sweetener and thickener.',
    explanation_ta: 'கார்ன் சிரப் என்பது சோள மாவிலிருந்து தயாரிக்கப்படும் சுத்திகரிக்கப்பட்ட சர்க்கரை பாகு.',
  },
  {
    alias: 'fruit juice concentrate',
    canonical_name: 'Added Sugar (Fruit Juice Concentrate)',
    category: 'sugar',
    severity_weight: 1.15,
    explanation: 'Concentrated free fruit sugars stripped of whole-fruit dietary fiber.',
    explanation_ta: 'பழச்சாறு செறிவு என்பது நார்ச்சத்து நீக்கப்பட்ட செறிவூட்டப்பட்ட பழ சர்க்கரையாகும்.',
  },
  {
    alias: 'apple juice concentrate',
    canonical_name: 'Added Sugar (Apple Juice Concentrate)',
    category: 'sugar',
    severity_weight: 1.15,
    explanation: 'Often used as a natural-sounding sweetener high in free fructose.',
    explanation_ta: 'ஆப்பிள் சாறு செறிவு இயற்கையான இனிப்பாகக் காட்டப்பட்டாலும் அதிக அளவு பிரக்டோஸ் கொண்டது.',
  },
  {
    alias: 'jaggery powder',
    canonical_name: 'Added Sugar (Jaggery Powder)',
    category: 'sugar',
    severity_weight: 1.05,
    explanation: 'Unrefined cane sugar that still counts toward total free sugar intake for glycemic control.',
    explanation_ta: 'வெல்லத் தூள் சுத்திகரிக்கப்படாத சர்க்கரையாக இருந்தாலும் மொத்த சர்க்கரை அளவையும் இரத்த சர்க்கரையையும் உயர்த்தும்.',
  },
  {
    alias: 'cane sugar',
    canonical_name: 'Added Sugar (Cane Sugar)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'Refined or raw sucrose adding directly to daily free sugar consumption.',
    explanation_ta: 'கரும்புச் சர்க்கரை என்பது தினசரி சர்க்கரை உட்கொள்ளலை நேரடியாக அதிகரிக்கும் சுக்ரோஸ் ஆகும்.',
  },
  {
    alias: 'sugar',
    canonical_name: 'Added Sugar (Sucrose)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'Direct added sucrose increasing glycemic load and calorie density.',
    explanation_ta: 'நேரடியாகச் சேர்க்கப்பட்ட சர்க்கரை; இது இரத்த சர்க்கரை மற்றும் கலோரியை உயர்த்தும்.',
  },
  {
    alias: 'sucrose',
    canonical_name: 'Added Sugar (Sucrose)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'Standard disaccharide table sugar.',
    explanation_ta: 'சுக்ரோஸ் என்பது சாதாரண சமையல் சர்க்கரையின் வேதியியல் பெயராகும்.',
  },
  {
    alias: 'fructose',
    canonical_name: 'Added Sugar (Fructose)',
    category: 'sugar',
    severity_weight: 1.25,
    explanation: 'Concentrated fruit sugar metabolized primarily in the liver.',
    explanation_ta: 'பிரக்டோஸ் என்பது கல்லீரலில் வளர்சிதை மாற்றம் அடையும் செறிவூட்டப்பட்ட சர்க்கரையாகும்.',
  },
  {
    alias: 'maltose',
    canonical_name: 'Added Sugar (Maltose)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'Malt sugar composed of two glucose units with a high glycemic index.',
    explanation_ta: 'மால்டோஸ் என்பது இரண்டு குளுக்கோஸ் அலகுகள் கொண்ட அதிக கிளைசெமிக் சர்க்கரையாகும்.',
  },
  {
    alias: 'barley malt extract',
    canonical_name: 'Added Sugar (Barley Malt)',
    category: 'sugar',
    severity_weight: 1.1,
    explanation: 'Sweet malt syrup rich in maltose and simple carbohydrates.',
    explanation_ta: 'பார்லி மால்ட் சாறு என்பது மால்டோஸ் நிறைந்த இனிப்பு பாகு ஆகும்.',
  },
  {
    alias: 'caramel',
    canonical_name: 'Added Sugar / Caramelized Sugar',
    category: 'sugar',
    severity_weight: 1.1,
    explanation: 'Heat-treated sugar used for flavor and brown color.',
    explanation_ta: 'கேரமல் என்பது நிறம் மற்றும் சுவைக்காக வெப்பப்படுத்தப்பட்ட சர்க்கரையாகும்.',
  },
  {
    alias: 'honey',
    canonical_name: 'Free Sugar (Honey)',
    category: 'sugar',
    severity_weight: 1.0,
    explanation: 'Natural sweetener that is still classified as free sugar under WHO nutrition guidelines.',
    explanation_ta: 'தேன் இயற்கையான இனிப்பாக இருந்தாலும் உலக சுகாதார நிறுவன வழிகாட்டுதலின்படி இலவச சர்க்கரையாகக் கருதப்படுகிறது.',
  },
  {
    alias: 'date syrup',
    canonical_name: 'Free Sugar (Date Syrup)',
    category: 'sugar',
    severity_weight: 1.0,
    explanation: 'Concentrated date sugar syrup that increases total free sugar content.',
    explanation_ta: 'பேரீச்சம்பழ சிரப் என்பது மொத்த சர்க்கரை அளவை அதிகரிக்கும் செறிவூட்டப்பட்ட இனிப்பு பாகு.',
  },
  {
    alias: 'brown rice syrup',
    canonical_name: 'Added Sugar (Brown Rice Syrup)',
    category: 'sugar',
    severity_weight: 1.2,
    explanation: 'High-glycemic syrup rich in maltose and glucose.',
    explanation_ta: 'பழுப்பு அரிசி சிரப் என்பது அதிக கிளைசெமிக் குறியீடு கொண்ட சர்க்கரை பாகு.',
  },

  // Sodium aliases
  {
    alias: 'sodium benzoate',
    canonical_name: 'Sodium Additive (Sodium Benzoate)',
    category: 'sodium',
    severity_weight: 1.15,
    explanation: 'Sodium-based preservative (E211) that adds to sodium intake and preservative exposure.',
    explanation_ta: 'சோடியம் பென்சோயேட் (E211) என்பது சோடியம் அடிப்படையிலான உணவுப் பாதுகாப்புப் பொருளாகும்.',
  },
  {
    alias: 'msg',
    canonical_name: 'Sodium Flavor Enhancer (MSG / E621)',
    category: 'sodium',
    severity_weight: 1.25,
    explanation: 'Monosodium glutamate flavor enhancer containing sodium; may cause sensitivity in some individuals.',
    explanation_ta: 'மோனோசோடியம் குளுட்டமேட் (MSG / E621) என்பது சோடியம் கொண்ட சுவையூட்டியாகும்.',
  },
  {
    alias: 'monosodium glutamate',
    canonical_name: 'Sodium Flavor Enhancer (MSG / E621)',
    category: 'sodium',
    severity_weight: 1.25,
    explanation: 'Sodium-rich savory flavor enhancer.',
    explanation_ta: 'மோனோசோடியம் குளுட்டமேட் என்பது அதிக சோடியம் கொண்ட சுவை அதிகரிக்கும் பொருள்.',
  },
  {
    alias: 'e621',
    canonical_name: 'Sodium Flavor Enhancer (MSG / E621)',
    category: 'sodium',
    severity_weight: 1.25,
    explanation: 'INS/E-number code for monosodium glutamate.',
    explanation_ta: 'E621 என்பது மோனோசோடியம் குளுட்டமேட் (MSG) சுவையூட்டியின் குறியீடாகும்.',
  },
  {
    alias: 'baking soda',
    canonical_name: 'Sodium Compound (Sodium Bicarbonate)',
    category: 'sodium',
    severity_weight: 1.0,
    explanation: 'Sodium bicarbonate raising agent that contributes hidden dietary sodium.',
    explanation_ta: 'சமையல் சோடா (சோடியம் பைகார்பனேட்) மறைமுகமாக சோடியம் அளவை அதிகரிக்கும்.',
  },
  {
    alias: 'sodium bicarbonate',
    canonical_name: 'Sodium Compound (Sodium Bicarbonate)',
    category: 'sodium',
    severity_weight: 1.0,
    explanation: 'Leavening salt containing significant sodium.',
    explanation_ta: 'சோடியம் பைகார்பனேட் என்பது உணவை உப்பச் செய்யும் சோடியம் உப்பாகும்.',
  },
  {
    alias: 'disodium phosphate',
    canonical_name: 'Sodium Salt (Disodium Phosphate)',
    category: 'sodium',
    severity_weight: 1.15,
    explanation: 'Processed stabilizer and emulsifier adding sodium and inorganic phosphate.',
    explanation_ta: 'டைசோடியம் பாஸ்பேட் என்பது சோடியம் மற்றும் பாஸ்பேட் அளவை உயர்த்தும் நிலைப்படுத்தி.',
  },
  {
    alias: 'sodium nitrite',
    canonical_name: 'Sodium Preservative (Sodium Nitrite)',
    category: 'sodium',
    severity_weight: 1.4,
    explanation: 'Curing preservative used in processed meats; linked to higher sodium and nitrosamine concerns.',
    explanation_ta: 'சோடியம் நைட்ரைட் என்பது பதப்படுத்தப்பட்ட இறைச்சிகளில் பயன்படுத்தப்படும் பாதுகாப்பு உப்பு.',
  },
  {
    alias: 'salt',
    canonical_name: 'Sodium (Common Salt)',
    category: 'sodium',
    severity_weight: 1.1,
    explanation: 'Primary source of dietary sodium (approx. 40% sodium by weight).',
    explanation_ta: 'சமையல் உப்பு என்பது உணவில் சோடியம் அளவை அதிகரிக்கும் முதன்மைப் பொருள்.',
  },
  {
    alias: 'iodised salt',
    canonical_name: 'Sodium (Iodised Salt)',
    category: 'sodium',
    severity_weight: 1.1,
    explanation: 'Table salt supplying sodium; monitor intake for blood pressure awareness.',
    explanation_ta: 'அயோடின் கலந்த உப்பு சோடியத்தை அளிக்கிறது; இரத்த அழுத்தத்திற்கு கவனிக்க வேண்டும்.',
  },
  {
    alias: 'sea salt',
    canonical_name: 'Sodium (Sea Salt)',
    category: 'sodium',
    severity_weight: 1.1,
    explanation: 'Contains nearly the same sodium density as regular table salt.',
    explanation_ta: 'கடல் உப்பிலும் சாதாரண உப்பைப் போலவே அதிக சோடியம் உள்ளது.',
  },
  {
    alias: 'sodium citrate',
    canonical_name: 'Sodium Salt (Sodium Citrate)',
    category: 'sodium',
    severity_weight: 1.05,
    explanation: 'Acidity regulator and emulsifier contributing hidden sodium.',
    explanation_ta: 'சோடியம் சிட்ரேட் என்பது அமிலத்தன்மை சீராக்கி; இது மறைமுக சோடியத்தைச் சேர்க்கிறது.',
  },
  {
    alias: 'disodium guanylate',
    canonical_name: 'Sodium Flavor Enhancer (E627)',
    category: 'sodium',
    severity_weight: 1.15,
    explanation: 'Savory nucleotide flavor enhancer often paired with MSG.',
    explanation_ta: 'டைசோடியம் குவானிலேட் (E627) என்பது பெரும்பாலும் MSG உடன் சேர்க்கப்படும் சுவையூட்டி.',
  },
  {
    alias: 'disodium inosinate',
    canonical_name: 'Sodium Flavor Enhancer (E631)',
    category: 'sodium',
    severity_weight: 1.15,
    explanation: 'Umami flavor enhancer adding sodium salts.',
    explanation_ta: 'டைசோடியம் ஐனோசினேட் (E631) என்பது சோடியம் கொண்ட சுவை அதிகரிக்கும் பொருள்.',
  },

  // Unhealthy fats
  {
    alias: 'palm oil',
    canonical_name: 'Saturated Fat (Palm Oil)',
    category: 'unhealthy_fats',
    severity_weight: 1.25,
    explanation: 'Tropical vegetable oil high in palmitic saturated fat (~50%), frequently used in ultra-processed snacks.',
    explanation_ta: 'பாமாயில் அதிக அளவு நிறைவுற்ற கொழுப்பைக் கொண்டிருப்பதால் இதய ஆரோக்கியத்திற்கு கவனமாக இருக்க வேண்டும்.',
  },
  {
    alias: 'palmolein oil',
    canonical_name: 'Saturated Fat (Palmolein Oil)',
    category: 'unhealthy_fats',
    severity_weight: 1.25,
    explanation: 'Liquid fraction of palm oil high in saturated fatty acids.',
    explanation_ta: 'பாமோலின் எண்ணெய் என்பது நிறைவுற்ற கொழுப்பு அதிகம் கொண்ட பாமாயில் வகை.',
  },
  {
    alias: 'refined palmolein',
    canonical_name: 'Saturated Fat (Refined Palmolein)',
    category: 'unhealthy_fats',
    severity_weight: 1.25,
    explanation: 'Refined palm oil fraction commonly used for deep-frying packaged snacks.',
    explanation_ta: 'சுத்திகரிக்கப்பட்ட பாமோலின் எண்ணெய் சிற்றுண்டிகளைப் பொரிக்கப் பயன்படும் நிறைவுற்ற கொழுப்பு.',
  },
  {
    alias: 'hydrogenated oil',
    canonical_name: 'Trans / Hydrogenated Fat',
    category: 'unhealthy_fats',
    severity_weight: 1.6,
    explanation: 'Chemically hardened vegetable oil that may contain industrial trans fats harmful to cardiovascular health.',
    explanation_ta: 'ஹைட்ரஜனேற்றப்பட்ட எண்ணெய் என்பது இதயத்திற்குத் தீங்கு விளைவிக்கும் டிரான்ஸ் கொழுப்புகளைக் கொண்டிருக்கலாம்.',
  },
  {
    alias: 'partially hydrogenated vegetable oil',
    canonical_name: 'Industrial Trans Fat',
    category: 'unhealthy_fats',
    severity_weight: 1.8,
    explanation: 'Primary source of artificial trans fatty acids; WHO recommends elimination from the food supply.',
    explanation_ta: 'பகுதி ஹைட்ரஜனேற்றப்பட்ட தாவர எண்ணெய் செயற்கை டிரான்ஸ் கொழுப்பின் முக்கிய மூலமாகும்.',
  },
  {
    alias: 'vanaspati',
    canonical_name: 'Hydrogenated Fat (Vanaspati)',
    category: 'unhealthy_fats',
    severity_weight: 1.65,
    explanation: 'Hydrogenated vegetable shortening traditionally high in saturated and trans fats.',
    explanation_ta: 'வனஸ்பதி என்பது நிறைவுற்ற மற்றும் டிரான்ஸ் கொழுப்புகள் அதிகம் கொண்ட திட எண்ணெய்.',
  },
  {
    alias: 'trans fat',
    canonical_name: 'Trans Fat',
    category: 'unhealthy_fats',
    severity_weight: 1.8,
    explanation: 'Trans fatty acids increase LDL cholesterol and cardiovascular risk.',
    explanation_ta: 'டிரான்ஸ் கொழுப்பு கெட்ட கொழுப்பை (LDL) உயர்த்தி இதய பாதிப்பை அதிகரிக்கும்.',
  },
  {
    alias: 'interesterified vegetable fat',
    canonical_name: 'Processed Solid Fat (Interesterified)',
    category: 'unhealthy_fats',
    severity_weight: 1.3,
    explanation: 'Chemically or enzymatically modified solid fat used as a trans-fat replacement in bakery items.',
    explanation_ta: 'இன்டர்எஸ்டெரிஃபைட் தாவரக் கொழுப்பு என்பது பேக்கரி உணவுகளில் பயன்படும் பதப்படுத்தப்பட்ட திடக் கொழுப்பு.',
  },
  {
    alias: 'bakery shortening',
    canonical_name: 'Processed Shortening Fat',
    category: 'unhealthy_fats',
    severity_weight: 1.35,
    explanation: 'Solid baking fat often formulated from palm stearin or hydrogenated oils.',
    explanation_ta: 'பேக்கரி ஷார்டனிங் என்பது பாம் அல்லது ஹைட்ரஜனேற்றப்பட்ட கொழுப்பிலிருந்து தயாரிக்கப்படுவது.',
  },

  // Allergens
  {
    alias: 'peanut',
    canonical_name: 'Allergen: Peanut',
    category: 'allergens',
    severity_weight: 1.5,
    explanation: 'Major food allergen capable of triggering severe allergic reactions.',
    explanation_ta: 'வேர்க்கடலை (நிலக்கடலை) தீவிர உணவு ஒவ்வாமையை ஏற்படுத்தக்கூடிய முக்கிய ஒவ்வாமைப் பொருள்.',
  },
  {
    alias: 'peanuts',
    canonical_name: 'Allergen: Peanut',
    category: 'allergens',
    severity_weight: 1.5,
    explanation: 'Major legume allergen.',
    explanation_ta: 'வேர்க்கடலை என்பது முக்கிய உணவு ஒவ்வாமைப் பொருளாகும்.',
  },
  {
    alias: 'milk',
    canonical_name: 'Allergen: Milk / Dairy',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Contains dairy proteins and lactose.',
    explanation_ta: 'பால் மற்றும் பால் பொருட்கள் ஒவ்வாமை அல்லது லாக்டோஸ் சகிப்புத்தன்மை பிரச்சினையை ஏற்படுத்தலாம்.',
  },
  {
    alias: 'milk solids',
    canonical_name: 'Allergen: Milk Solids',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Concentrated dairy proteins and lactose derived from milk.',
    explanation_ta: 'பால் திடப்பொருட்கள் என்பது பாலில் இருந்து பெறப்படும் புரதம் மற்றும் லாக்டோஸ் ஆகும்.',
  },
  {
    alias: 'casein',
    canonical_name: 'Allergen: Milk Protein (Casein)',
    category: 'allergens',
    severity_weight: 1.35,
    explanation: 'Hidden milk protein allergen commonly used as a binder or creamer.',
    explanation_ta: 'கேசீன் என்பது மறைமுக பால் புரத ஒவ்வாமைப் பொருளாகும்.',
  },
  {
    alias: 'sodium caseinate',
    canonical_name: 'Allergen: Milk Protein (Caseinate)',
    category: 'allergens',
    severity_weight: 1.35,
    explanation: 'Milk-derived protein derivative; unsafe for milk allergies.',
    explanation_ta: 'சோடியம் கேசினேட் என்பது பாலில் இருந்து பெறப்படும் புரதப் பொருள்.',
  },
  {
    alias: 'whey',
    canonical_name: 'Allergen: Milk Protein (Whey)',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Dairy protein byproduct from cheese production; triggers milk allergies.',
    explanation_ta: 'வே (Whey) என்பது பால் புரதம்; பால் ஒவ்வாமை உள்ளவர்களுக்குப் பொருத்தமற்றது.',
  },
  {
    alias: 'whey powder',
    canonical_name: 'Allergen: Milk Protein (Whey)',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Concentrated dairy whey protein and lactose.',
    explanation_ta: 'வே தூள் என்பது செறிவூட்டப்பட்ட பால் புரதமாகும்.',
  },
  {
    alias: 'soy',
    canonical_name: 'Allergen: Soy',
    category: 'allergens',
    severity_weight: 1.25,
    explanation: 'Major soy allergen.',
    explanation_ta: 'சோயா என்பது முக்கிய உணவு ஒவ்வாமைப் பொருளாகும்.',
  },
  {
    alias: 'soy lecithin',
    canonical_name: 'Allergen: Soy (Soy Lecithin)',
    category: 'allergens',
    severity_weight: 1.15,
    explanation: 'Emulsifier derived from soybeans; relevant for soy-sensitive individuals.',
    explanation_ta: 'சோயா லெசித்தின் என்பது சோயாவில் இருந்து பெறப்படும் குழம்பாக்கி (Emulsifier).',
  },
  {
    alias: 'soya',
    canonical_name: 'Allergen: Soy',
    category: 'allergens',
    severity_weight: 1.25,
    explanation: 'Soybean-derived ingredient.',
    explanation_ta: 'சோயாபீன்ஸ் சார்ந்த உணவுப் பொருள்.',
  },
  {
    alias: 'gluten',
    canonical_name: 'Allergen: Gluten / Wheat',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Cereal protein found in wheat, barley, and rye.',
    explanation_ta: 'குளூட்டன் என்பது கோதுமை, பார்லி ஆகியவற்றில் காணப்படும் ஒவ்வாமைப் புரதமாகும்.',
  },
  {
    alias: 'wheat flour',
    canonical_name: 'Allergen: Gluten (Wheat Flour)',
    category: 'allergens',
    severity_weight: 1.2,
    explanation: 'Contains wheat gluten.',
    explanation_ta: 'கோதுமை மாவில் குளூட்டன் புரதம் உள்ளது.',
  },
  {
    alias: 'refined wheat flour',
    canonical_name: 'Allergen: Gluten (Maida / Refined Wheat)',
    category: 'allergens',
    severity_weight: 1.25,
    explanation: 'Contains wheat gluten and refined low-fiber starch (maida).',
    explanation_ta: 'மைதா (சுத்திகரிக்கப்பட்ட கோதுமை மாவு) குளூட்டன் கொண்டது மற்றும் நார்ச்சத்து குறைவானது.',
  },
  {
    alias: 'tree nuts',
    canonical_name: 'Allergen: Tree Nuts',
    category: 'allergens',
    severity_weight: 1.45,
    explanation: 'Includes almonds, cashews, walnuts, pistachios, and hazelnuts.',
    explanation_ta: 'பாதாம், முந்திரி, வால்நட் போன்ற கொட்டை வகைகள் ஒவ்வாமையை ஏற்படுத்தலாம்.',
  },
  {
    alias: 'almond',
    canonical_name: 'Allergen: Tree Nuts (Almond)',
    category: 'allergens',
    severity_weight: 1.3,
    explanation: 'Tree nut allergen (almond).',
    explanation_ta: 'பாதாம் என்பது கொட்டை வகை (Tree Nut) ஒவ்வாமைப் பொருள்.',
  },
  {
    alias: 'cashew',
    canonical_name: 'Allergen: Tree Nuts (Cashew)',
    category: 'allergens',
    severity_weight: 1.35,
    explanation: 'Tree nut allergen (cashew).',
    explanation_ta: 'முந்திரி என்பது கொட்டை வகை ஒவ்வாமைப் பொருள்.',
  },
  {
    alias: 'egg',
    canonical_name: 'Allergen: Egg',
    category: 'allergens',
    severity_weight: 1.35,
    explanation: 'Major egg protein allergen.',
    explanation_ta: 'முட்டை என்பது முக்கிய உணவு ஒவ்வாமைப் பொருளாகும்.',
  },
  {
    alias: 'sesame',
    canonical_name: 'Allergen: Sesame',
    category: 'allergens',
    severity_weight: 1.35,
    explanation: 'Major seed allergen (sesame / til).',
    explanation_ta: 'எள் என்பது முக்கிய உணவு ஒவ்வாமைப் பொருளாகும்.',
  },

  // Artificial additives
  {
    alias: 'tartrazine',
    canonical_name: 'Artificial Colour (Tartrazine / E102)',
    category: 'artificial_additives',
    severity_weight: 1.3,
    explanation: 'Synthetic yellow azo dye (E102) associated with sensitivity reactions in some individuals.',
    explanation_ta: 'டார்ட்ராசின் (E102) என்பது செயற்கை மஞ்சள் உணவு நிறமியாகும்.',
  },
  {
    alias: 'e102',
    canonical_name: 'Artificial Colour (Tartrazine / E102)',
    category: 'artificial_additives',
    severity_weight: 1.3,
    explanation: 'Synthetic yellow food dye INS 102 / E102.',
    explanation_ta: 'E102 என்பது செயற்கை மஞ்சள் நிறமியான டார்ட்ராசின் குறியீடாகும்.',
  },
  {
    alias: 'e110',
    canonical_name: 'Artificial Colour (Sunset Yellow / E110)',
    category: 'artificial_additives',
    severity_weight: 1.3,
    explanation: 'Synthetic orange-yellow azo dye (Sunset Yellow FCF).',
    explanation_ta: 'E110 (சன்செட் யெல்லோ) என்பது செயற்கை ஆரஞ்சு உணவு நிறமியாகும்.',
  },
  {
    alias: 'sunset yellow',
    canonical_name: 'Artificial Colour (Sunset Yellow / E110)',
    category: 'artificial_additives',
    severity_weight: 1.3,
    explanation: 'Synthetic azo dye used in beverages, snacks, and sweets.',
    explanation_ta: 'சன்செட் யெல்லோ என்பது குளிர்பானங்கள் மற்றும் மிட்டாய்களில் பயன்படும் செயற்கை நிறமி.',
  },
  {
    alias: 'e211',
    canonical_name: 'Synthetic Preservative (E211)',
    category: 'artificial_additives',
    severity_weight: 1.2,
    explanation: 'Code for sodium benzoate preservative.',
    explanation_ta: 'E211 என்பது சோடியம் பென்சோயேட் பாதுகாப்புப் பொருளின் குறியீடு.',
  },
  {
    alias: 'e951',
    canonical_name: 'Artificial Sweetener (Aspartame / E951)',
    category: 'artificial_additives',
    severity_weight: 1.25,
    explanation: 'Synthetic high-intensity sweetener; contains phenylalanine.',
    explanation_ta: 'E951 (அஸ்பார்டேம்) என்பது செயற்கை இனிப்பூட்டி ஆகும்.',
  },
  {
    alias: 'aspartame',
    canonical_name: 'Artificial Sweetener (Aspartame / E951)',
    category: 'artificial_additives',
    severity_weight: 1.25,
    explanation: 'Artificial non-nutritive sweetener.',
    explanation_ta: 'அஸ்பார்டேம் என்பது செயற்கை சர்க்கரை மாற்றாகும்.',
  },
  {
    alias: 'sucralose',
    canonical_name: 'Artificial Sweetener (Sucralose / E955)',
    category: 'artificial_additives',
    severity_weight: 1.15,
    explanation: 'Chlorinated artificial sweetener (E955).',
    explanation_ta: 'சுக்ரலோஸ் (E955) என்பது செயற்கை இனிப்பூட்டி ஆகும்.',
  },
  {
    alias: 'acesulfame potassium',
    canonical_name: 'Artificial Sweetener (Acesulfame K / E950)',
    category: 'artificial_additives',
    severity_weight: 1.2,
    explanation: 'Synthetic sweetener often blended with other artificial sweeteners.',
    explanation_ta: 'அசிசல்பேம் பொட்டாசியம் (E950) என்பது செயற்கை இனிப்பூட்டியாகும்.',
  },
  {
    alias: 'artificial colours',
    canonical_name: 'Artificial Food Colours',
    category: 'artificial_additives',
    severity_weight: 1.25,
    explanation: 'Unspecified synthetic food dyes added for visual appeal.',
    explanation_ta: 'கவர்ச்சிக்காகச் சேர்க்கப்படும் செயற்கை உணவு நிறமிகள்.',
  },
  {
    alias: 'permitted synthetic food colours',
    canonical_name: 'Synthetic Food Colours',
    category: 'artificial_additives',
    severity_weight: 1.25,
    explanation: 'Synthetic dye mixture used in packaged foods.',
    explanation_ta: 'பதப்படுத்தப்பட்ட உணவுகளில் சேர்க்கப்படும் செயற்கை நிறமிகள்.',
  },
  {
    alias: 'class ii preservatives',
    canonical_name: 'Class II Chemical Preservatives',
    category: 'artificial_additives',
    severity_weight: 1.2,
    explanation: 'Synthetic chemical preservatives (such as benzoates, sorbates, or sulfites).',
    explanation_ta: 'வகுப்பு II ரசாயன உணவுப் பாதுகாப்புப் பொருட்கள்.',
  },
  {
    alias: 'potassium sorbate',
    canonical_name: 'Chemical Preservative (E202)',
    category: 'artificial_additives',
    severity_weight: 1.05,
    explanation: 'Synthetic antimicrobial preservative used to extend shelf life.',
    explanation_ta: 'பொட்டாசியம் சார்பேட் (E202) என்பது உணவு கெடாமல் இருக்கச் சேர்க்கப்படும் பாதுகாப்புப் பொருள்.',
  },
  {
    alias: 'tbhq',
    canonical_name: 'Synthetic Antioxidant (TBHQ / E319)',
    category: 'artificial_additives',
    severity_weight: 1.35,
    explanation: 'Petroleum-derived antioxidant used to prevent rancidity in fried snacks.',
    explanation_ta: 'TBHQ (E319) என்பது வறுத்த சிற்றுண்டிகளில் எண்ணெய் கெடாமல் இருக்கப் பயன்படும் செயற்கை ஆக்ஸிஜனேற்ற தடுப்பான்.',
  },
  {
    alias: 'bha',
    canonical_name: 'Synthetic Antioxidant (BHA / E320)',
    category: 'artificial_additives',
    severity_weight: 1.4,
    explanation: 'Synthetic antioxidant preservative under regulatory scrutiny.',
    explanation_ta: 'BHA (E320) என்பது செயற்கை ஆக்ஸிஜனேற்ற தடுப்பான் பாதுகாப்புப் பொருள்.',
  },
  {
    alias: 'artificial flavouring substances',
    canonical_name: 'Artificial Flavourings',
    category: 'artificial_additives',
    severity_weight: 1.15,
    explanation: 'Synthetically formulated flavor compounds rather than whole food extracts.',
    explanation_ta: 'இயற்கை உணவுச் சாறுகளுக்குப் பதிலாகச் சேர்க்கப்படும் செயற்கை சுவையூட்டிகள்.',
  },
];

function seedAliasDictionary(): void {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM alias_dictionary').get() as { count: number };
  if (countRow && countRow.count > 0) {
    return;
  }

  const insert = db.prepare(`
    INSERT OR IGNORE INTO alias_dictionary (alias, canonical_name, category, severity_weight, explanation, explanation_ta)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const seed of ALIAS_SEEDS) {
      insert.run(
        seed.alias,
        seed.canonical_name,
        seed.category,
        seed.severity_weight,
        seed.explanation,
        seed.explanation_ta
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
