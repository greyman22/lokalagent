# Lokal Agent — instruktioner för fortsatt utveckling

Läs först `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md` och `docs/CONTINUATION.md`. Kontrollera därefter `data/knowledge.json`, `data/issues.json` och `data/recipes.json` om filerna finns. De innehåller lärdomar, brister och återanvändbara mönster. Kandidater är förslag, inte verifierade fakta eller nya behörigheter.

## Projektets mål

En lokal kodagent med Node.js utan npm-beroenden. Ollama kör redan installerade Qwen3-modeller. Webbgränssnitt med projektlista till vänster, chatt i mitten, Preview/Kod/Logg till höger. Filer, konversationer och körloggar ska vara verkliga och åtkomliga från projektet.

## Arbetsregler

- Behåll `models/` och `runtime/`. Ändra inte Windows säkerhetsinställningar. Återinför inte C#/Electron eller en byggkedja utan en ny anledning från användaren.
- Bevara verkliga sökvägsgränser, Host/Origin-kontroller, tokenkrav och previewens sandbox. Lägg inte till allow-same-origin för att lösa ett preview-problem.
- Skilj mellan verifierade erfarenheter och modellförslag. Spara bevis och körnings-id. Automatisk förbättring sker genom minne, verktyg och tester; modellen får inte automatiskt skriva om agentens egen kod eller behörigheter.
- Kodändringar kräver relevanta tester. Kör `npm test` och `node --check` för ändrad JavaScript. Ett simulerat modellsvar är inte ett riktigt Ollama-test. Rapportera vad som faktiskt verifierats.
- Nya problem ska ha reproduktion, förväntat/observerat beteende och åtgärdsförslag i bristlistan eller utvecklingsdokumentationen.
- Uppdatera fortsättningsdokumentet vid arkitekturändringar. Radera inte kunskap eller tidigare loggar för att få ett test att se grönt ut.

## Snabbstart från tom prompt

Läs dokumenten ovan, senaste relevanta poster i `data/issues.json`, och de senaste loggarna i `runtime/agent-logs/` respektive `runtime/scenarios/`. Kör `npm test`. Fortsätt med användarens uppgift och använd befintliga verktygsgränser.

## Offline och externa källor

Kontrollera även data/sources/index.json när uppgiften rör dokumentation eller handböcker. Beakta fetchedAt, refreshAfter, version, kategori och källa. Använd SourceLibrary för all extern trafik så att lokal-cache-först och offlineläget gäller konsekvent. Utvald dokumentation ska ha en relevansmotivering; tillfälliga webbresultat är inte automatiskt kunskap.

FIRECRAWL_API_KEY läses från .env av servern. Skriv aldrig ut .env, nyckelvärden eller autentiseringsheaders. Lägg inte nyckeln i modellkontext, webbläsarrespons, dokumentation eller körloggar. Konfigurerad nyckel är inte samma sak som verifierad tjänsteanslutning.

Fördjupad LLM-eftergranskning är numera opt-in. Rutinmässig erfarenhetsinsamling är deterministisk. Prestandaposten är fortfarande öppen för verklig eftermätning; radera inte den för att tester passerar.
