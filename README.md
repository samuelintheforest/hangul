# Hangu — Korean Vocabulary & Grammar Trainer

A minimalist, retro-styled **Korean 1A** vocabulary, grammar, conjugation, and numeracy trainer built with **Angular 22** (zoneless change detection, standalone components, Signals), **Tailwind CSS v4**, **Vitest**, and offline **PWA** support.

Live deployment target: `https://samuelintheforest.github.io/hangul/`

---

## Features

### 5 Interactive Study Modes (with Hangul Write Practice)
1. **Quick Match & Write** (`/play/match`)
   - 4-option multiple choice (`KR → EN`, `EN → KR`, `Mixed`) with smart same-category/subcategory distractors.
   - **Write Korean** mode with live character diff, syllable slot preview, and `+Char (H)` hint.
2. **Sentence Organizer** (`/play/sentences`)
   - Build Korean sentences from shuffled word tiles or switch to **Write Sentence** mode.
   - Interactive **Meaning Help** (`On` / `Off` toggle): hover or tap `?` on any Korean chip to inspect its dictionary root, tense, and stripped particle (`-에서`, `-은/는`, `-이/가`, `-을/를`, `-에게`, `-하고`, etc.).
3. **Conjugation Forge** (`/play/conjugation`)
   - Drills all 61 conjugatable verbs and adjectives (`Dict → Present`, `Dict → Past`, `Present ↔ Past`) across **4-Choice** and **Write Hangul** modes.
   - Automatically classifies and explains rules (`하다`, `ㅂ`-irregular, `ㄷ`-irregular, `ㅡ`-drop, `르`-irregular, `ㅎ`-irregular, vowel contractions, and regular `ㅏ/ㅗ` vs. other vowels).
4. **Numbers & Counters Lab** (`/play/numbers`)
   - **Drag & Match**: interactive drag-and-drop and tap-to-pair boards for Native Korean numbers, Sino-Korean numbers, counters (`권`, `마리`, `명`, `장`, `병`, `잔`, `층`, `쪽`, `원`, `살`), and shortened pre-counter forms.
   - **Native vs. Sino Classifier** drill.
   - **Shortened Forms (`한/두/세/네/스무`)** in Choice or Write mode.
   - **Phrase Builder** with Drag Tiles, 4-Choice, and Write modes.
5. **Classic Flashcards** (`/play/flashcards`)
   - 3D flip cards (`Space` flip, `←` Still Learning, `→` Know It) with zero-peek advance, conjugation previews on verb/adjective backs, and **Write Mode**.

### Visual Korean 1A Grammar Guide (`/grammar`)
- English reference covering **Lessons 1–9**:
  - Interactive **Batchim (`받침`) Tester** — click or type any Korean noun to inspect its final consonant and particle pairings (`이에요/예요`, `은/는`, `이/가`, `을/를`, `와/과`, `-(으)세요`).
  - Interactive **Vowel Harmony & Conjugation Breakdown** (`-아요/어요`, `하다 → 해요`, `ㅂ`-irregulars).
  - **Spatial Position Map** (`위`, `아래/밑`, `앞`, `뒤`, `옆`, `사이`, `안`, `밖`, `오른쪽`, `왼쪽`), `에` vs. `에서` contrast, `안` negation `하다` split, clock time formula, pronunciation rules (`연음` liaison & 7 final coda sounds), and searchable **Lessons 1–9 Cheat Sheet**.

### Progress Tracking, Deck Controls & Accessibility
- **3 Mastery States** persisted in `localStorage`: **New**, **Still Learning**, and **Mastered** (≥ 3 correct & ≥ 2 streak), with a hero **Verbs Mastery Tracker** on the dashboard.
- **Multi-Deck Selection**: combine any categories and subcategories (e.g. `Adjective` + `Noun`) and filter by `All`, `Still Learning`, `New Only`, `Unmastered`, or `Missed`.
- **Session Card Count & Randomness**: choose `10`, `15`, `20`, `30`, or `All` cards and `Adaptive`, `Balanced`, or `Pure Random` ordering.
- **Audio & Display Controls**: `ko-KR` Web Speech TTS (`Word`, `Sentence`, or `Both`), Auto-Audio, `[abc]` romanization toggle, `S / M / L / XL` text scaling, Light/Dark retro theme, and custom CSV deck import.
- **Installable PWA**: Web App Manifest + Angular Service Worker (`ngsw-worker.js`) for mobile home-screen installation and offline study.

---

## Tech Stack

- **Angular 22** (standalone components, `provideZonelessChangeDetection()`, Signals, `@if`/`@for`, `withHashLocation()`)
- **Tailwind CSS v4** (CSS-first `@theme` in `src/styles.css`)
- **Vitest** (`ng test`)
- **Dataset:** `public/data/korean_1a_vocabulary_categorized_with_past.csv` (374 entries)

---

## Local Development

```bash
npm install
npm start
```

Open `http://localhost:4200/` in your browser.

### Scripts

- `npm start` — Run local dev server (`ng serve`)
- `npx ng test --watch=false` — Run all Vitest unit tests
- `npm run build` — Standard production build (`dist/hangul-flow`)
- `npm run build:gh-pages` — Production build configured for `/hangul/` (`ng build --base-href=/hangul/`)

---

## GitHub Pages Deployment

The workflow in `.github/workflows/deploy.yml` runs unit tests, builds with `--base-href=/hangul/`, and deploys `dist/hangul-flow/browser` to GitHub Pages on every push to `main`.
