KOALA & CO. — DECEMBER 1–27 BUILD

FILES
- index.html: daily puzzle content and page structure
- game.js: gameplay, scoring, archive and date-specific birthday presentation
- style.css: retro theme, responsive layout and animations
- dictionary.js: bundled English word dictionary
- semantic-engine.js: free in-browser semantic word scoring

RUN LOCALLY
1. Keep all five files in this same folder.
2. Open this folder in Visual Studio Code.
3. Install the Live Server extension if needed.
4. Right-click index.html and choose Open with Live Server.

DECEMBER CONTENT
- Six rounds are configured for every date from December 1 through December 27, 2026.
- December 28–31 remain without custom puzzle entries; the existing fallback configuration is retained.
- December 27 has a date-specific birthday banner and gentle floating flowers, petals, candles and hearts.
- Replace the placeholder words, quiz options and Keepsake text in CONFIG.days / CONFIG.keepsakes in index.html whenever you are ready.

NOTES
- Progress is stored in each player's browser local storage.
- The semantic model is downloaded on first use from the Hugging Face CDN; an internet connection is required for that first model load.
- Fonts use Google Fonts. The dictionary is bundled locally; uncommon missing words can use the existing dictionary lookup fallback.
- GitHub Pages can host this static project for free from a public repository.
