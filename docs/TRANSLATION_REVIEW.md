# Translation Review & Localization Notes

All 16 locale packs live under `src/locales/<code >/common.json`:

- **Preserved base languages**: `en` (English, LTR), `ur` (Urdu, RTL)
- **Newly added RTL language**: `ar` (Arabic, RTL)
- **Newly added LTR languages**: `zh` (Chinese Simplified), `es` (Spanish), `fr` (French), `de` (German), `ja` (Japanese), `ko` (Korean), `hi` (Hindi), `pt` (Portuguese), `ru` (Russian), `bn` (Bengali), `id` (Indonesian), `tr` (Turkish), `it` (Italian)

## Areas Flagged for Native Human Review

While all 919 translation keys per language have full structural parity and natural phrasing, the 14 newly added languages (`zh`, `ar`, `es`, `fr`, `de`, `ja`, `ko`, `hi`, `pt`, `ru`, `bn`, `id`, `tr`, `it`) were authored programmatically during the multilingual upgrade and should undergo native speaker review before broad regional release, especially for:

1. **Spiritual & Faith Terminology (`spiritualPage.*`, `widgets.prayer_times.*`)**
   - Prayer names (`fajr`, `dhuhr`, `asr`, `maghrib`, `isha`), `tahajjud`, `taraweeh`, `dhikr`, `dua`, `sadaqah`, `qaza`, and `ramadanOverride` use regional Islamic transliterations or script equivalents that vary by community convention (for example in `zh`, `ja`, `ko`, `ru`, `de`, `fr`).
   - Calculation authority names (`MuslimWorldLeague`, `UmmAlQura`, `Karachi`, `MoonsightingCommittee`, etc.) and Asr juristic method names (`Shafi / Standard`, `Hanafi`).

2. **Simplified Wage & Household Terms (`wagePage.*`, `homePage.*`, `familyPage.*`)**
   - `wagePage.*` uses plain-spoken, low-jargon terms for daily wages, worked/missed/rest days, and agreed vs received pay. Native review should confirm the register remains warm, clear, and non-bureaucratic.
   - `familyPage.*` supervised child mode copy (`childSafeBadge`, `guardianConsentCheckbox`, star rewards) should be reviewed for age-friendly tone.

3. **Academic & Study Terminology (`studyPage.*`, `extraUi.*`)**
   - Terms like `CGPA`, `credits`, `assignment`, `attendance threshold`, and `research stage` (`proposal`, `literature`, `methodology`, `writing`, `defense`, `published`) carry region-specific academic terminology across European, East Asian, and South Asian universities.

4. **Literal Command / Confirmation Tokens (Must Remain Exact)**
   - `settings.privacy.deleteWarning` and `settings.privacy.typeDeleteLabel` intentionally keep the uppercase literal word `DELETE`, because the confirmation input in `SettingsPage` compares against `'DELETE'`.
   - `tasksPage.quickHintPlaceholder` retains `!urgent today` as example syntax tokens for quick task parsing.

5. **Pre-existing Urdu String Note**
   - `ur`: `pages.modulePlaceholderDesc` intentionally preserves the original Urdu sentence without repeating `{{module}}`. All original `en` and `ur` keys and translations were retained alongside new keys in `languageSelector.*`, `countries.*`, and `extraUi.*`.
