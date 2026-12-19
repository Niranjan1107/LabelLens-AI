# 🥗 LabelLens – AI-Powered Hidden Harmful Ingredient Detection System

<p align="center">
  <strong>Decode Food Labels. Detect Hidden Risks. Make Smarter Choices.</strong>
</p>

<p align="center">
  An AI-powered packaged food label analysis platform that transforms complex ingredient lists into understandable, personalized food insights.
</p>

---

## 📌 Project Overview

**LabelLens** is a full-stack, cross-platform food label analysis platform designed to help consumers understand what is really inside packaged food products.

It uses multimodal AI-powered OCR, alias-aware ingredient detection, position-weighted ingredient splitting analysis, personalized health risk scoring, and label authenticity verification to uncover potentially harmful ingredients hidden behind unfamiliar chemical names, INS/E-numbers, and misleading ingredient arrangements.

The platform supports desktop and mobile Progressive Web App (PWA) experiences, with bilingual English and Tamil explanations and downloadable PDF reports.

> **Disclaimer:** LabelLens is a food-awareness and ingredient transparency application, not a medical diagnosis system. Its scores and recommendations are informational and should not replace professional medical or dietary advice.

---

## 🎯 Problem Statement

Packaged food labels frequently obscure high levels of sugar, sodium, unhealthy fats, allergens, and synthetic additives behind unfamiliar chemical names, INS/E-numbers, and ingredient splitting.

Ingredient splitting occurs when manufacturers list different forms or aliases of a similar ingredient separately, potentially making each appear lower in the ingredient list.

Everyday shoppers, especially people managing diabetes, hypertension, heart conditions, or food allergies, need a fast and transparent way to decode food labels and understand their potential health implications.

**LabelLens addresses this problem through AI-powered ingredient transparency and personalized food awareness.**

---

## ✨ Main Features

### 1. Authentication & Personalized Health Profile
- Secure email/password authentication using scrypt password hashing.
- HMAC-SHA256 Bearer token and HttpOnly cookie sessions.
- Password reset workflow.
- Optional Firebase Google Sign-In.
- Four-step health onboarding wizard.
- User profiles covering:
  - Age and weight.
  - Diabetes.
  - High blood pressure.
  - Heart conditions.
  - Food allergies.
  - Dietary preferences.
  - Preferred language.

### 2. Multimodal Food Label OCR
- Food label image upload and validation.
- JPG, JPEG, and PNG file-signature verification.
- Server-side Gemini Vision OCR.
- Extracts:
  - Ingredient lists in their original order.
  - Nutrition information per 100g.
  - Product barcode.
  - FSSAI registration number.
  - Manufacturing date.
  - Expiry date.

### 3. Alias-Aware Hidden Ingredient Detection
A multi-stage ingredient matching engine that combines:

- Exact dictionary lookup using 79 seeded ingredient aliases.
- Fuzzy matching with `tokenSortRatio`.
- Jaro-Winkler similarity.
- Character 3-gram cosine similarity.
- Unknown ingredients remain explicitly marked as unrecognized.

### 4. Position-Weighted Ingredient Splitting Detection

Identifies potential ingredient splitting patterns by grouping related aliases and evaluating their combined ingredient weights.

The position-weighting formula is:

\[
w(i)=\frac{n-i+1}{n}
\]

Where:
- `n` = total number of ingredients.
- `i` = ingredient position.
- `w(i)` = position-based ingredient weight.

The engine evaluates:
- Related ingredient aliases.
- Combined category weights.
- Effective ingredient rank shifts.
- Potential splitting patterns.

### 5. Personalized Health Risk Scoring

Generates a personalized food risk score from **0–100** by evaluating:

- Sugar.
- Sodium.
- Saturated and trans fats.
- Calories.
- Additives.
- Potential ingredient splitting.
- User-specific health conditions.
- Immediate allergen alerts.

Risk categories:

| Score | Classification |
|---|---|
| 0–33 | SAFE |
| 34–66 | CAUTION |
| 67–100 | AVOID |

The scoring system uses WHO/ICMR guidance as reference inputs and applies user-condition weighting.

### 6. Label Authenticity & Consistency Analysis

Performs nine automated checks to identify possible inconsistencies in packaged food labels:

1. Atwater calorie calculation.
2. Sugar versus carbohydrate consistency.
3. Sodium versus salt ratio.
4. Total nutrient mass consistency.
5. Ingredient and nutrition alignment.
6. Open Food Facts barcode lookup.
7. FSSAI 14-digit format validation.
8. Manufacturing and expiry date order.
9. Printed label legibility.

Produces a label authenticity and consistency score from **0–100**.

### 7. Bilingual English & Tamil Experience
- Instant English and Tamil interface switching.
- Bilingual food analysis explanations.
- Optional Web Speech API readout.
- Accessible food-awareness information.

### 8. Food Discovery & Comparison
- Open Food Facts product lookup.
- Alternative product suggestions.
- Product comparison.
- Favorite products.
- Personalized food insights.
- Notifications.

### 9. Downloadable PDF Reports
- PDFKit-powered report generation.
- Food ingredient analysis.
- Nutrition information.
- Hidden ingredient findings.
- Personalized risk assessment.
- English and Tamil report support.

### 10. Admin & Model Evaluation Console
- Aggregate user statistics.
- Food scan statistics.
- Live ingredient alias dictionary management.
- Alias dictionary CRUD operations.
- Precision, Recall, and F1 benchmark evaluation.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Build Tool | Vite 8 |
| Styling | Tailwind CSS v4 |
| Routing | React Router v7 |
| Charts | Recharts |
| Animations | Motion |
| Icons | Lucide React |
| PWA | vite-plugin-pwa |
| Authentication | scrypt, HMAC-SHA256, Firebase JS SDK |
| Backend | Node.js 24, Express 4 |
| AI / OCR | Google Gemini Vision, @google/genai |
| File Upload | Multer |
| PDF Reports | PDFKit |
| Database | SQLite using node:sqlite |
| Testing | node:test |
| Deployment | Docker, Render |

---

## 🏗️ Project Architecture

```text
                   LABEL LENS
                       |
          React 19 + Vite Progressive Web App
                       |
          +------------+-------------+
          |                          |
     Firebase Auth              REST API
     Google Sign-In        HttpOnly Cookie /
       (Optional)             Bearer Token
          |                          |
          +------------+-------------+
                       |
                       v
                EXPRESS SERVER
                  (server.ts)
                       |
       +---------------+----------------+
       |               |                |
       v               v                v
   AUTH ROUTES      SCAN ROUTES      ADMIN ROUTES
       |               |                |
   scrypt +        Multer Upload     Statistics
   HMAC Sessions        |            Alias CRUD
       |                v            F1 Evaluator
       |           Gemini Vision
       |                |
       |                v
       |        INGREDIENT ANALYSIS
       |                |
       |       +--------+---------+
       |       |        |         |
       |       v        v         v
       |     Alias   Splitting   Risk &
       |    Detection Detector  Authenticity
       |       |        |         |
       |       +--------+---------+
       |                |
       |                v
       |          PDFKit Reports
       |                |
       +----------------+
                       |
                       v
                SQLITE DATABASE
                data/labellens.db
```

---

## 📂 Folder Structure

```text
LabelLens/
│
├── server.ts
│
├── server/
│   ├── ai/
│   │   ├── OCR Extractor
│   │   ├── Alias Detection Engine
│   │   ├── Ingredient Splitting Detector
│   │   ├── Health Risk Scorer
│   │   ├── Authenticity Analyzer
│   │   └── Model Evaluator
│   │
│   ├── auth/
│   │   ├── Password Hashing
│   │   ├── HMAC Tokens
│   │   ├── Cookie Middleware
│   │   └── CSRF Protection
│   │
│   ├── db/
│   │   └── database.ts
│   │
│   ├── reports/
│   │   └── pdfGenerator.ts
│   │
│   ├── routes/
│   │   ├── authRoutes.ts
│   │   ├── scanRoutes.ts
│   │   ├── explorerRoutes.ts
│   │   └── adminRoutes.ts
│   │
│   └── tests/
│       └── engine.test.ts
│
├── src/
│   ├── assets/
│   │   └── images/
│   │
│   ├── components/
│   ├── context/
│   ├── i18n/
│   │   └── translations.ts
│   │
│   ├── lib/
│   │   ├── api.ts
│   │   └── firebaseAuth.ts
│   │
│   └── pages/
│       ├── Login
│       ├── Register
│       ├── Onboarding
│       ├── Dashboard
│       ├── ScanFood
│       └── ScanResult
│
├── scripts/
│   └── start.mjs
│
├── public/
│   ├── PWA Icons
│   └── Manifests
│
├── firestore.rules
├── firebase.json
├── Dockerfile
├── render.yaml
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## ⚙️ Installation & Setup

### Prerequisites

- Node.js >= 22.5.
- npm.
- Google Gemini API key for live OCR functionality.
- Firebase project for optional Google Sign-In.

Tested with Node.js v24.16.0.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/LabelLens-AI.git

cd LabelLens-AI
```

### 2. Install Dependencies

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is used because of an optional esbuild peer-range mismatch with Vite 8.

### 3. Configure Environment Variables

Create your local `.env` file:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

### 4. Configure API Credentials

Open `.env` and configure the required environment variables.

---

## 🔑 Environment Variables

| Variable | Side | Required | Purpose |
|---|---|---|---|
| GEMINI_API_KEY | Backend | Yes for OCR | Gemini API key |
| GEMINI_MODEL | Backend | No | OCR model override |
| SESSION_SECRET | Backend | Recommended | Session signing secret |
| PORT | Backend | No | Server port (default 3000) |
| APP_URL | Backend | No | Public application URL |
| ADMIN_PASSCODE | Backend | No | Optional admin elevation |
| GOOGLE_CLIENT_ID | Backend | No | Optional standalone OAuth client |
| FIREBASE_API_KEY | Backend | Google Auth | Firebase API key for ID-token verification |
| FIREBASE_PROJECT_ID | Backend | Google Auth | Firebase project ID |
| VITE_FIREBASE_API_KEY | Frontend | Google Auth | Public Firebase Web SDK key |
| VITE_FIREBASE_AUTH_DOMAIN | Frontend | Google Auth | Firebase authentication domain |
| VITE_FIREBASE_PROJECT_ID | Frontend | Google Auth | Firebase project ID |
| VITE_FIREBASE_STORAGE_BUCKET | Frontend | Optional | Firebase Storage bucket |
| VITE_FIREBASE_MESSAGING_SENDER_ID | Frontend | Optional | Firebase messaging sender ID |
| VITE_FIREBASE_APP_ID | Frontend | Optional | Firebase application ID |

**Important:** Never expose `GEMINI_API_KEY` or `SESSION_SECRET` in frontend code. Only `VITE_FIREBASE_*` values intended for browser Firebase configuration should be bundled into the frontend.

---

## 🗄️ Database Setup

LabelLens uses SQLite with Write-Ahead Logging (WAL) mode.

Database location:

```text
data/labellens.db
```

Database initialization happens automatically through:

```text
server/db/database.ts
```

On a fresh installation, the application initializes the required tables:

- users
- health_profiles
- scans
- scan_findings
- alias_dictionary
- products_cache
- admin_config
- favorites
- notifications

The initial alias dictionary contains 79 seeded ingredient aliases.

Existing database files are preserved through `CREATE TABLE IF NOT EXISTS` and non-destructive column migrations.

---

## 🔐 Firebase Setup – Optional Google Sign-In

Firebase is used for optional Google Sign-In.

1. Create or select a Firebase project.
2. Enable Authentication.
3. Enable Google as a sign-in provider.
4. Add `localhost` and your deployed domain to Authorized Domains.
5. Register a Firebase Web App.
6. Configure the relevant `VITE_FIREBASE_*`, `FIREBASE_API_KEY`, and `FIREBASE_PROJECT_ID` environment variables.

If Firestore is enabled, deploy the security rules using:

```bash
npx firebase-tools deploy --only firestore:rules
```

Do not commit Firebase private configuration or service-account credentials.

---

## 🤖 Gemini AI Setup

LabelLens uses Google Gemini Vision for food label OCR and ingredient extraction.

1. Visit [Google AI Studio](https://aistudio.google.com/).
2. Generate a Gemini API key.
3. Add the key to the backend `.env` file:

```env
GEMINI_API_KEY=your_actual_api_key
GEMINI_MODEL=gemini-4-hydrogen
```

**Security:** Keep the Gemini API key exclusively on the backend. Never use a `VITE_` prefix for this secret.

---

## ▶️ Development & Production Commands

### TypeScript Validation

```bash
npm run lint
```

### Run Backend Unit Tests

```bash
npm test
```

### Start Development Server

```bash
npm run dev
```

### Build Production Application

```bash
npm run build
```

### Start Production Server

```bash
npm start
```

Default local server:

```text
http://localhost:3000
```

---

## 🛡️ Security Information

LabelLens follows several security practices:

- scrypt-based password hashing.
- HMAC-SHA256 session token signing.
- HttpOnly session cookies.
- CSRF origin/header verification for cookie-based mutations.
- Server-side Firebase ID-token verification for Google Sign-In.
- Image file-signature validation.
- Environment-based secret management.
- Backend-only Gemini API credentials.
- SQLite database excluded from Git.
- Uploaded images excluded from Git.
- Private keys and service-account files excluded from Git.

### Files That Must Never Be Committed

```text
.env
firebase-applet-config.json
data/*.db
data/*.db-wal
data/*.db-shm
uploads/
service-account.json
*.pem
*.key
*.p12
```

Firebase Web SDK configuration values are public client identifiers, not private service-account credentials. Protect the associated API key with appropriate restrictions and secure Firebase Authentication rules.

---

## ⚠️ Limitations

- Live food label OCR requires a valid Gemini API key and internet connectivity.
- Open Food Facts lookups and alternative suggestions require internet access and depend on product availability.
- OCR accuracy depends on image quality, lighting, label orientation, and printed text clarity.
- Ingredient alias detection may not recognize every regional or newly introduced ingredient.
- Risk scores are informational and should not be interpreted as clinical assessments.
- SQLite databases and uploaded images require persistent storage when deployed on platforms such as Render.
- Google Sign-In requires valid Firebase configuration and authorized domains.

---

## 🚀 Future Enhancements

- Multilingual OCR for regional Indian food labels, including Tamil and Hindi.
- Built-in barcode camera scanning.
- Automated email delivery for password resets.
- Email-change verification.
- Expanded regional ingredient alias dictionary.
- Improved food product comparison.
- Additional food transparency and nutritional insights.

---

## 🌱 Project Vision

**LabelLens aims to make packaged food labels easier to understand, helping consumers make more informed food choices through AI-powered ingredient transparency.**

Decode ingredients. Understand risks. Choose smarter.

---

## 👨‍💻 Author & Project

**Project:** LabelLens – AI-Powered Hidden Harmful Ingredient Detection System

**Category:** Artificial Intelligence | Full-Stack Development | Food Technology | Health Awareness

**Repository:** [LabelLens-AI](https://github.com/YOUR_USERNAME/LabelLens-AI)

---

<p align="center">
  <strong>Made with ❤️ for smarter food awareness.</strong>
</p>
