# Utveckling och verifiering

- Start: `npm start` eller Starta.cmd. Byggsteg saknas.
- Tester: `npm test`. Syntax: `node --check fil.mjs`.
- Efter serverändring krävs omstart. Ladda om webbsidan för nya klientfiler.
- Node 22+ krävs. Tre installerade modeller: qwen3:8b, qwen3:14b, qwen3:32b.

## Kunskapsflöde

1. Hämta upp till sex relevanta verified-poster före momentet.
2. Kör verkliga verktyg och spara arbetssteg.
3. Registrera verktygsfel och långsamma/upprepade processer deterministiskt.
4. Låt samma modell föreslå lärdomar, brister och kodmönster i begränsad JSON (20 sekunders separat tidsgräns när fördjupad granskning aktiverats). Förslagen är kandidater.
5. Användaren granskar dem i Kunskapsbank & förbättringar. Verified får användas i nya moment; archived används inte.

Lärdomar ger stöd men ersätter inte kodgränser. Hemligheter eller hela externa webbsidor ska inte slentrianmässigt läggas i banken. Kodmönster begränsas till korta utdrag; källor och testresultat ska följa med.

## Byggscenario

Knappen Kör byggscenario skapar `agent-scenarios/<jobb-id>/` inom valt projekt och registrerar det som ett eget resultatprojekt. Agenten bygger Lilla verkstan. Statisk kontroll hittar resurser, syntax och blockerade API:er. Ett reparationsförsök tillåts. Därefter provas verklig DOM-interaktion i en isolerad iframe vid 900px och 390px. Saknad browserrapport är SKIP, aldrig PASS. Ett ytterligare reparationsförsök kan göras för funktionsfel. Resultat och öppna brister sparas. Ett mönster från ett helt godkänt kontrakt kan automatiskt bli verified med testbevis och ett begränsat kodutdrag. Övriga modellförslag är candidate.

Provet verifierar fasta kontrakt, inte allmän produktkvalitet eller tillgänglighet. Visuell kvalitet och skärmläsarbeteende behöver fortfarande granskas. Testharnessen är för vår egen kodagent och är inte ett försvar mot en avsiktligt fuskande generator.

## Miljöbegränsningar

Codex-körmiljön har tidigare nekat lokala klientanslutningar med EACCES. Därför använder automatiska server-/modellturer simulerad transport men verkliga tillfälliga filer. Det betyder inte att användarens vanliga Windows-session är blockerad. Länktest kan hoppas över med EPERM. Ingen automatisk rapport får kalla ett simulerat LLM-/DOM-resultat för verklig modell-/webbläsarkörning.


## Uppföljning av bristlistan

Preview-kompatibilitet och rutinmässig reflektions-timeout är åtgärdade/arkiverade med testbevis. model-latency är fortsatt in-progress: kontext, utdatalängd, patchstöd och eftergranskningskostnad har förbättrats, men samma verkliga byggscenario behöver tidsmätas innan posten kan stängas ärligt. Gamla loggar är bevarade.

Rutinmoment har deterministisk efteranalys och kan samla DOM-mönster som kandidater utan en extra LLM-runda. Fördjupad analys är opt-in, mindre (2048 kontext/350 utdatatoken) och har 20 sekunders gräns. Agentens vanliga kontext räknar även verktygsscheman i budgeten. Inget påstående om förbättrad verklig tokenhastighet görs före mätning.

Under regressionstest hittades och rättades två race i byggjobbet: browserrapport kunde accepteras innan mottagaren installerats, och running=false kunde visas innan slutrapporten skrivits. Vänteläget exponeras nu först med aktiv mottagare, och färdig status först efter atomisk sparning. Reproduktion och bevis: test/learning-scenario.test.mjs, browserharness-/rapporttestet.

Nya tester i test/sources.test.mjs kontrollerar nyckelskydd, Firecrawl-payload, selektiv lagring, cache, föråldring, offline utan nätverksanrop, versioner, riktade kodändringar, kompakt kontext och obligatorisk preview-validering. Ett riktigt Firecrawl-prov kunde inte verifieras i Codex-miljön på grund av DNS/nätverk; gör det via Källbibliotek & offline i användarens session.


### Synlig sök-/testknapp

Användaren hittade inte den diskreta Sök-knappen i källdialogen. Förväntat: tydlig sökning och enkelt anslutningsprov. Åtgärd: primärknapparna Sök webben och Testa Firecrawl med separat resultatfält. Regression: test/sources.test.mjs verifierar nytt tjänsteanrop, ingen cache, offline- och nyckelkontroll.

## Nya regressioner: körning, återställning och automatisk dokumentation

Testfil test/build-loop.test.mjs använder riktiga tillfälliga filer och verklig Node/npm för testutdata/exitkod/stopp. Browserhändelser och LLM-turer är simulerade i integrationstestet. Testet återför ett verkligt strukturerat previewfel till agentloopen, låter modellen ändra den faktiska filen, verifierar ny rapport och återställer uppgiftens filer. Detta är inte ett verkligt LLM-/browserprov.

Återställningstester omfattar flera ändringar av samma fil, nytillkomna filer och att en senare användarändring stoppar hela förkontrollen utan att andra filer först ändras. Source-testet läser dokumentation utan purpose, kontrollerar autoSaved/task-id och använder kopian offline; negativa fall visar att nyheter och arkiverade källor inte samlas in automatiskt.

Underprocesser körs utan appens nyckelmiljö. Windows gruppstopp använder taskkill på en PID som denna server äger, med en begränsad hjälpprocess-tid. Om Windows nekar eller hjälpprocessen fallerar används reservstopp och overifierad status. Vi ska inte hävda full processisolering eller att projektkod aldrig kan nå externa tjänster: offlineläget gäller appens webbverktyg, inte en extern npm-testprocess med egen nätverkskod.

Reproducerat fel att undvika: ett redan pågående test får inte behandlas som godkänt när agenten ansluter till samma process. Projektköraren väntar nu på avslut för wait=true och verifieringen accepterar bara passed/skipped, där skipped uttryckligen redovisas som ej testat. Vite-start får inte heller förklaras redo före faktisk lokal HTTP-kontroll.

Kvar att prova i användarens session: ny panelstorlek/dragning, riktig browserdiagnostik, verklig lokal LLM-rättning samt Vite med installerade paket och projektets konfiguration. Paketinstallation ingår inte i denna etapp.


## Preview: headers och riktig HTTP (2026-11-27)

Reproduktion: starta servern och hämta en befintlig HTML- eller JS-fil via preview. Tidigare skickade den statiska preview-rutten writeHead före filinläsningen och satte därefter Access-Control-Allow-Origin. En riktig ServerResponse kastade ERR_HTTP_HEADERS_SENT; även felhanteringen försökte skicka nya headers och servern kraschade. Förväntat: ett komplett svar och fortsatt fungerande server. Åtgärdat: läs och bearbeta filen samt sätt samtliga headers före writeHead. Felhantering avbryter ett redan påbörjat svar i stället för att skicka ett andra. Regressionstestet test/http-preview.test.mjs använder en riktig lokal HTTP-server för HTML, JS, CORS, sandbox, saknad fil och efterföljande anrop. Enkla responsdubblar upptäckte inte felet.


## Projektminne och planeringsprov

Kör test/project-planning.test.mjs för projektisolering, beständighet, kandidat/bekräftelse, upptäckt package.json-profil och modellens minnesverktyg. Planprov täcker revisionskonflikt, avbruten körning vid omstart, bevarande av försök/planversioner och krav på samtliga färdigkriterier. API-provet använder riktig HTTP och verklig filskrivning: paus under simulerat modellsvar får inte skriva filen före fortsättning; nästa moment kan redigeras under pausen; granskning spärrar nästa start; run-id öppnar riktig logg och överlever ny chatt. Modell och UI-klick är inte verifierade av det automatiska API-provet. Separat verkligt qwen3:8b-planprov lyckades; se CONTINUATION.md. Gränssnittets renderade layout och en hel kö med verklig LLM återstår att prova i appen.

Planering ska aldrig användas för att utöka körkommandon, installera beroenden eller ändra säkerhet. Frånvaro av bildstöd i installerade modellers capabilities får inte döljas genom att låtsas tolka en referensbild.


## Tester för visuella referenser och förbättringsloop

Testfil test/visual-input.test.mjs verifierar format-/storleksgränser, projektisolering, cache efter omstart utan modellanrop, analysversioner/korrigeringar, säker parent/nonce-kommunikation, klickinterception och bortfiltrering av formulärvärden/onclick. Ett riktigt HTTP-prov skickar bild- och elementreferens till agenten och kontrollerar faktisk modellkontext och körlogg. Modell- och DOM-svar är simulerade i detta prov. Ett separat verkligt VL-prov är dokumenterat i CONTINUATION.md.

Regressionstestet startar faktiskt Node --test med det registrerade HTTP-testet, kontrollerar grönt resultat, spärr före testbevis, stale-fingeravtryck efter kodändring, deduplicerade observationer och att olika uppgifter inte blandas i effektjämförelsen. Godkänt test får aldrig räknas som minskad återfallsfrekvens utan tillräckligt jämförbart underlag. Appens befintliga källbibliotek/offlineläge gäller externa tjänster; lokal Ollama-bildanalys fungerar utan internet.

Kända gränser: inga PDF-, SVG-, video- eller bildgenereringsbilagor. Stödmodellen är fast vald, bildanalys har fyra minuters timeout och råbild/analys sparas lokalt utan automatisk gallring. Cache uppdateras inte automatiskt när modellen byter digest. Registrerade regressionstester kräver manuellt utvecklarunderhåll. Fingeravtrycket omfattar katalogens angivna filer, inte ett generellt bevis om all kod i hela projektet.


## Verifiering inför första Git-incheckningen (2026-11-28)

Första npm test under parallell körning samtidigt med Git-förberedelser gav två fel: EBUSY vid städning av la-runner-testets temporära projektmapp samt workspace-testets cirka en sekund långa pollning som tog slut medan agenten ännu arbetade. Förväntat: avslutad tur och upplåsta testfiler före städning. En seriell omkörning med node --test --test-concurrency=1 test/*.test.mjs gav 51 godkända, 0 fel och 1 överhoppat länktest. Detta är inte bevis för att parallellflakigheten är åtgärdad. Reproducera under belastning; utred händelsestyrd väntan/längre tidsbudget i workspace-testet och verifierad processavslutning med begränsade städningsförsök på Windows. Inga produktionskodändringar gjordes för att dölja utfallet.
