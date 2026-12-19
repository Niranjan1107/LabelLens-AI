# LabelLens — AI-Powered Hidden Harmful Ingredient Detection System

LabelLens is a full-stack, cross-platform (desktop & mobile PWA) packaged food label analysis platform. It extracts ingredient lists and nutrition panels via multimodal OCR, identifies hidden ingredient aliases, flags position-weighted ingredient splitting patterns, calculates personalized WHO/ICMR health risk scores, evaluates label consistency, suggests Open Food Facts alternatives, and explains findings in **English** and **Tamil** with downloadable PDF reports.

> **Disclaimer:** LabelLens is a food-awareness and ingredient transparency application, not a medical diagnosis system.

---

## Problem Statement

Packaged food labels frequently obscure high levels of sugar, sodium, unhealthy fats, allergens, and synthetic additives behind unfamiliar chemical names, INS/E-numbers, and **ingredient splitting** (splitting one sweetener across multiple aliases so each appears lower in the ingredient list). Everyday shoppers—especially those managing diabetes, hypertension, heart conditions, or food allergies—need a fast, transparent way to decode labels against their personal health profile.

---

## Main Features

- **Authentication & Health Profile**: `scrypt`-hashed email/password auth, HMAC-SHA256 Bearer + `HttpOnly` cookie sessions, password reset workflow, optional Firebase Google Sign-In, and a 4-step health onboarding wizard (age, weight, diabetes/high BP/heart conditions, food allergies, dietary preferences, preferred language).
- **Multimodal Food Label OCR**: Validates JPG/JPEG/PNG file signatures and extracts verbatim ingredient order, nutrition per 100g, barcode, FSSAI number, and MFG/EXP dates via server-side Gemini Vision (`gemini-4-hydrogen`).
- **Alias-Aware Detection Engine**: Multi-stage matching combining exact dictionary lookup (79 seeded aliases), fuzzy matching (`tokenSortRatio`, `jaroWinklerSimilarity`), and character 3-gram cosine similarity. Unknown items remain marked as `unrecognized`.
- **Position-Weighted Splitting Detector**: Applies $w(i) = \frac{n - i + 1}{n}$ to group split aliases by category, compute combined weights and effective rank shifts, and flag potential splitting patterns.
- **Personalized Health Risk Scoring (0–100)**: Evaluates sugar, sodium, saturated/trans fats, calories, additives, and splitting against WHO/ICMR guidance with user condition weighting (`SAFE` 0–33, `CAUTION` 34–66, `AVOID` 67–100) and immediate allergen alerts.
- **Label Authenticity & Consistency (0–100)**: Runs 9 automated checks including Atwater calorie math, sugar vs. carbohydrates, sodium vs. salt ratio, total nutrient mass, ingredient-nutrition alignment, Open Food Facts barcode lookup, FSSAI 14-digit format check, MFG/EXP date order, and print legibility.
- **Bilingual English & Tamil + PDF Reports**: Instant UI and analysis switching between English and Tamil, optional Web Speech API readout, product comparison, favorites, insights, and downloadable PDF reports via PDFKit.
- **Admin & Model Evaluation Console**: Aggregate user/scan counts, live Alias Dictionary management, and Precision / Recall / F1 benchmark evaluation.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, Motion, Lucide React, `vite-plugin-pwa`, Firebase JS SDK (`firebase/auth`)
- **Backend**: Node.js 24 (`node:sqlite`, `node:crypto`, `node:test`), Express 4, Multer, PDFKit, `@google/genai`
- **Database**: SQLite (`data/labellens.db` in WAL mode)

---

## Project Architecture

```text
React 19 + Vite PWA (src/)
   │
   ├── Firebase Auth SDK (Google Sign-In popup -> Firebase ID token)
   └── REST API + HttpOnly Cookie / Bearer Token (src/lib/api.ts)
          │
          ▼
Express Server (server.ts + server/routes/)
   ├── /api/auth/*     ── scrypt + HMAC-SHA256 sessions + Firebase token verification
   ├── /api/scans/*    ── Multer upload -> Gemini Vision OCR -> Alias/Splitting/Risk/Auth -> PDFKit
   ├── /api/admin/*    ── Aggregate stats, Alias Dictionary CRUD, F1 evaluator
   └── /api/*          ── Explorer, favorites, notifications, insights
          │
          ▼
SQLite (data/labellens.db via server/db/database.ts)
```

---

## Folder Structure

```text
├── server.ts                  # Express + Vite middleware / production static entry
├── server/
│   ├── ai/                    # OCR extractor, alias engine, splitting, risk scorer, authenticity, evaluator
│   ├── auth/                  # Password hashing, HMAC tokens, cookie/CSRF middleware
│   ├── db/database.ts         # SQLite schema, migrations, and alias dictionary seeding
│   ├── reports/pdfGenerator.ts# Bilingual PDF report builder
│   ├── routes/                # authRoutes, scanRoutes, explorerRoutes, adminRoutes
│   └── tests/engine.test.ts   # Backend AI & scoring unit tests
├── src/
│   ├── assets/images/         # Bundled UI photography
│   ├── components/            # AppShell, BrandLogo, RiskGauge, NotificationCenter, etc.
│   ├── context/               # AuthContext, CompareContext
│   ├── i18n/translations.ts   # English & Tamil UI strings
│   ├── lib/                   # api.ts, firebaseAuth.ts
│   └── pages/                 # Login, Register, Onboarding, Dashboard, ScanFood, ScanResult, etc.
├── scripts/start.mjs          # Cross-platform production runner
├── public/                    # PWA icons and manifests
├── firestore.rules            # Least-privilege Firestore security rules
├── firebase.json              # Firebase rules configuration
├── Dockerfile                 # Container build for Node 24 deployment
├── render.yaml                # Render Blueprint deployment config
└── .env.example               # Environment variable template
```

---

## Installation

1. **Prerequisites**: Node.js `>= 22.5` (tested on Node `v24.16.0` for `node:sqlite`).
2. **Install dependencies**:
   ```bash
   npm install --legacy-peer-deps
   ```
   *(Uses `--legacy-peer-deps` due to an optional `esbuild` peer range mismatch on `vite@8`.)*
3. **Create your local environment file**:
   ```bash
   cp .env.example .env
   ```

---

## Environment Variables

Configure these in `.env` (for local runs) or your hosting provider's environment settings:

| Variable | Side | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Backend | Yes (for OCR) | Google Gemini API key for food label OCR |
| `GEMINI_MODEL` | Backend | No | Override OCR model (defaults to `gemini-4-hydrogen`) |
| `SESSION_SECRET` | Backend | Recommended | Min 16-char secret for signing session tokens |
| `PORT` | Backend | No | Listening port (defaults to `3000`) |
| `APP_URL` | Backend | No | Public application URL |
| `ADMIN_PASSCODE` | Backend | No | Optional admin elevation passcode |
| `GOOGLE_CLIENT_ID` | Backend | No | Optional standalone Google OAuth Client ID |
| `FIREBASE_API_KEY` | Backend | For Google Auth | Firebase Web API key used server-side to verify ID tokens |
| `FIREBASE_PROJECT_ID` | Backend | For Google Auth | Firebase Project ID |
| `VITE_FIREBASE_API_KEY` | Frontend | For Google Auth | Public Firebase Web SDK API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Frontend | For Google Auth | Firebase Auth domain (`<project>.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Frontend | For Google Auth | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Frontend | Optional | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Frontend | Optional | Firebase Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Frontend | Optional | Firebase Web App ID |

---

## Database Setup

- SQLite is initialized automatically on startup via `initDatabase()` in `server/db/database.ts`.
- On a fresh run, `data/labellens.db` is created automatically with all tables (`users`, `health_profiles`, `scans`, `scan_findings`, `alias_dictionary`, `products_cache`, `admin_config`, `favorites`, `notifications`) and 79 seeded ingredient aliases.
- Existing `data/labellens.db` files are never overwritten (`CREATE TABLE IF NOT EXISTS` + non-destructive column migrations).

---

## Firebase Setup (Google Sign-In)

1. Create a dedicated Firebase project in [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Google**.
3. Under **Authentication → Settings → Authorized domains**, add `localhost` and your deployed domain.
4. Register a **Web App** and copy its values into `VITE_FIREBASE_*`, `FIREBASE_API_KEY`, and `FIREBASE_PROJECT_ID` in `.env`.
5. In **Google Cloud Console → APIs & Services → Credentials**, restrict the Web API key by **HTTP referrers** and **API restrictions** (Identity Toolkit API + Token Service API only).
6. If Firestore is enabled on the project, deploy `firestore.rules`:
   ```bash
   npx firebase-tools deploy --only firestore:rules
   ```

---

## Gemini API Setup

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Set `GEMINI_API_KEY` in `.env` (server-side only—never use a `VITE_` prefix).

---

## Development & Production Commands

```bash
# TypeScript check
npm run lint

# Backend AI & scoring unit tests
npm test

# Start development server (Express + Vite HMR on port 3000)
npm run dev

# Build production client bundle (dist/)
npm run build

# Start production server (cross-platform via scripts/start.mjs)
npm start
```

---

## Security Information

- **Never commit** `.env`, `firebase-applet-config.json`, service-account JSONs, private keys, `data/*.db*`, or `uploads/`.
- Server-side `GEMINI_API_KEY` and `SESSION_SECRET` are strictly confined to Node.js backend code.
- Firebase Web SDK keys (`VITE_FIREBASE_*`) are public client identifiers bundled into `dist/` by design and must be protected with HTTP referrer and API restrictions in Google Cloud Console.
- Session cookies use `HttpOnly`, `SameSite=Lax` on HTTP `localhost` and `SameSite=None; Secure; Partitioned` on HTTPS, plus CSRF origin/header verification on cookie mutations.

---

## Limitations

- Food label OCR requires a valid `GEMINI_API_KEY` and internet connectivity.
- Open Food Facts barcode lookups and alternatives require outbound network access and depend on product availability in Open Food Facts.
- Local SQLite (`data/`) and uploaded images (`uploads/`) require a persistent disk volume when deployed to container platforms like Render.

---

## Future Enhancements

- Multilingual OCR support for regional Indian ingredient labels (Tamil, Hindi).
- Barcode camera scanner directly inside the Scan Food page.
- Automated email delivery for password resets and email-change verification codes.
