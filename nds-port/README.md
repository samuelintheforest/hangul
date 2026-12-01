# Hangu DS (`hangu-ds.nds`)

Native Nintendo DS homebrew port of **Hangu** (Korean 1A Vocabulary, Grammar, 3D Prepositions & Calendar Trainer) built in C++20 with **BlocksDS (Wonderful Toolchain) + libnds + NitroFS** and pixel-perfect **Galmuri11 / Galmuri14** Korean bitmap fonts.

Compatible with **Anbernic RG DS (DraStic)**, **DeSmuME**, **melonDS (with or without JIT)**, and **real Nintendo DS / DS Lite / DSi / 3DS hardware**.

## Features
- **374 CSV Vocabulary Entries** packed into `vocab.bin` (49 KB) with full mastery tracking (`New`, `Still Learning`, `Mastered`) saved to `fat:/hangu_save.bin` (CRC32 verified).
- **Full 11,172-Syllable Galmuri Pixel Font** (`Galmuri11` 12px + `Galmuri14` 16px packed directly from `.bdf` bitmaps into `hangul.hbf`, 620 KB) with a 256-slot RAM LRU cache.
- **988 Pre-Baked Dual-Speed Korean Speech Clips** (`audio.pak`, 38.6 MB native DS IMA-ADPCM) supporting **Ultra Slow**, **Slow**, and **Normal** speeds with natural pitch.
- **Touch 2-Bulsik (두벌식) Hangul Keyboard IME** supporting compound vowels, double batchim, automatic syllable re-splitting, jamo-by-jamo backspace, and `+Char` hints.
- **All 7 Practice Modes + Visual Grammar Guide**:
  1. Quick Match & Write (in-place deck preservation)
  2. Sentence Organizer (Tile Bank + `[?]` morpheme/particle inspector + Write)
  3. Conjugation Forge (`Dict → Pres/Past`, `Pres ↔ Past`, 10 rule tags)
  4. Numbers & Counters Lab (Stylus Drag & Match, Native vs Sino, `한/두/세/네/스무`, Builder)
  5. Classic Flashcards (Zero-peek flip animation, Write Mode, D-Pad Left/Right grading)
  6. **3D Prepositions Lab** (Native DS Hardware GL 3D on Top Screen, translucent glass walls, D-Pad camera orbit, Explorer / Spot / Place)
  7. **Calendar & Date Studio** (Interactive 7-col Calendar, all 7 weekdays, 12 months `유월`/`시월`, years, `# of months`, 4 Stylus Drag & Drop boards, Date Drill)
  8. **Visual Grammar Guide** (Separated 6 topics + Interactive Batchim Tester)

## Build & Run

```bash
# 1. Generate binary vocabulary & Hangul bitmap font
python3 nds-port/tools/pack_vocab.py --verify
python3 nds-port/tools/build_hangul_font.py

# 2. Synthesize & pack dual-speed Korean IMA-ADPCM audio (requires ffmpeg + edge-tts)
uv run --with edge-tts python3 nds-port/tools/bake_audio.py --concurrency 10

# 3. Compile hangu-ds.nds (requires BlocksDS / Wonderful Toolchain at /opt/wonderful)
make -C nds-port

# 4. Run host C++20 unit tests
cmake -B nds-port/build-host -S nds-port -DBUILD_HOST_TESTS=ON
cmake --build nds-port/build-host
ctest --test-dir nds-port/build-host --output-on-failure

# 5. Launch on DeSmuME, melonDS, Anbernic RG DS (DraStic), or real DS/DSi/3DS hardware
desmume nds-port/hangu-ds.nds
flatpak run net.kuribo64.melonDS nds-port/hangu-ds.nds
```
