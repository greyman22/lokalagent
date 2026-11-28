# Arkitektur

## Körning

`Starta.cmd` → `node server.mjs` → HTTP endast 127.0.0.1:3210. Ingen frontend-byggkedja eller npm-installation. Ollama på 127.0.0.1:11434 återanvänds eller startas dolt ur runtime/ med projektets models/.

## Moduler

| Fil | Ansvar |
| --- | --- |
| server.mjs | API, sessioner, projektval, statiska resurser, preview, jobb och sparning |
| agent.mjs | Begränsad Ollama-verktygsloop, återförsök, verifierade erfarenheter och arbetssteg |
| tools.mjs | Fil-/projektsökning, Git-läsning, webbverktyg och statisk sajtvalidering |
| workspace-files.mjs | Begränsad skrivning, hashkonflikter och backup |
| projects.mjs | Beständig projektlista |
| progress.mjs | Observerbara steg och status |
| learning.mjs | JSON-banker, dubbletter, bevis, kontexturval och eftergranskning |
| web-fetch.mjs | Publik webbhämtning, kontrollerade/pinnade DNS-adresser, redirects och storleksgräns |
| site-validation.mjs | Statisk HTML/resurs/JS-kontroll |
| scenario-contract.mjs | Byggkrav och isolerad webbläsarharness |
| scenario-job.mjs | Separat byggprojekt, reparationsförsök, webbläsarprov och bristinsamling |
| web/ | Gränssnitt, paneler och klientens jobbövervakning |

## Data

`data/knowledge.json`, `issues.json`, `recipes.json` har version och items. Observationer finns i data/observations.jsonl. Verified används i agentens kontext; candidate kräver granskning. Modellföreslagna brister är hypoteser tills reproducerade. Modellens vikter ändras inte.

`runtime/projects.json` håller projekt. Konversationer och arbetsförlopp sparas per hashad projektsökväg under runtime/conversations/. Agentloggar är JSONL med maskerat content. Backuper ligger i runtime/agent-logs/backups/. Scenarioresultat finns i runtime/scenarios/ och överlever serveromstart. Ett avbrutet scenario startas inte automatiskt om.

## Nätverk och preview

Styr-API kräver slumpad token, rätt Host och Origin. Preview har separat capability-adress och opaque sandbox (allow-scripts). Inga externa anslutningar, browserdialoger eller localStorage i preview. Webbhämtning görs i Node av fetch_web och lämnar text som underlag till modellen; aldrig körbar HTML i arbetsytan.

Byggprovet injicerar en avgränsad testharness endast i scenariots preview under en aktiv nonce. Resultatet går från den kända iframe-instansen via postMessage till klienten och vidare till token-skyddat API. Ingen testkod körs i arbetsytans dokument.

## Uppdatering: offlinebibliotek och Firecrawl

Nya moduler: config.mjs läser enbart den tillåtna nyckeln ur .env; firecrawl.mjs hanterar server-side Firecrawl v2; sources.mjs hanterar lokalt först, selektivt bevarande, sökcache, aktualitet, kategorier och offlineläge. Data finns i data/sources/settings.json, index.json, documents/*.md och search-cache/*.json. Källtexter är referensdata, inte instruktioner.

Agentens samtliga webbverktyg, inklusive äldre fetch_web, går via samma SourceLibrary och offlinespärr. Även det manuella /api/fetch gör det. Offlineläget stoppar nya nätverksanrop och avbryter pågående serviceanrop via AbortController. /api/sources visar endast konfigurerad/ej konfigurerad Firecrawl, aldrig nyckeln.

Små kodändringar kan använda replace_in_file med entydig textmatchning, filhash och backup. Alla skrivande uppgifter med webbfiler och index.html måste nu genomgå statisk validering före slutrapport. site-validation laddar verktygsresolvaren dynamiskt för att undvika en cirkulär modulinitialisering.


## Byggloop, ändringar och körbar preview

| Modul | Ansvar |
| --- | --- |
| project-runner.mjs | Fasta profiler dev/test/build/check, loggning, tidsgräns, ägda processer och stopp |
| vite-host.mjs | Startar projektets installerade Vite via createServer med loopback, egen bas och HMR avstängt |
| execution.mjs | Kopplar processer och browserkontroll till agentens verifierings-/rättningsloop |
| changes.mjs | Första före-version, senaste efter-version, rad-diff och hashskyddad återställning |
| preview-diagnostics.mjs | Isolerad fel-/konsolbrygga, beständiga händelser och nonce-bundna browserkontroller |
| documentation-policy.mjs | Appstyrt urval av användbara tekniska källor under bygguppgifter |
| web/panels.js | Dragbara och tangentbordsstyrda panelgränser med sparade bredder |

Filändringar journalförs före skrivning och markeras efter lyckad skrivning. Första ursprungsversionen behålls genom flera ändringar i samma uppgift. runtime/changes/<run-id>/ innehåller index och före-/efter-filer. Återställning kräver matchande senaste hash; alla valda filer förkontrolleras före återställning. Nyare ändringar skrivs inte över. Nytillkomna filer tas bort; tomma skapade mappar kan finnas kvar.

Agenten får run_project/read_processes/check_preview/read_preview_errors i skrivande sessioner. Efter filändringar körs relevanta syntax-/bygg-/testkontroller och, för en sida, browserkontroll via den öppna appfliken. Verkliga fel återförs till modellen med högst två rättningsförsök inom den ordinarie rund-/tidsbudgeten. Frånvaro av tester eller browserrapport redovisas uttryckligen och är inte PASS.

Preview får en brygga i sitt eget sandboxade dokument. Parent godtar endast meddelanden från den aktuella iframe-instansen med rätt nonce; API kräver även app-token, projekt-id och rätt Origin. Fel, resursfel, unhandledrejection och konsolutdata sparas i runtime/preview-events/. Browserkontroll kräver ett nytt check-id och en ready-rapport. Detta ersätter inte scenariots interaktionstester.

Vite-projekt körs med redan installerade beroenden och egen konfiguration. En ägd lokal process proxas via projektets capability-adress. Browser-API:t öppnas inte för preview. Modulresurser har CORS i preview-underträdet, aldrig i styr-API:t. Vite HMR stängs av för att undvika WebSocket-fel i ramen; preview laddas i stället om. Externa anrop från själva sidan är fortsatt begränsade av CSP.

Processkommandon kan exekvera godtycklig kod i projektets skript med användarens vanliga rättigheter; profilerna är inte ett OS-sandbox. Inga godtyckliga terminalsträngar eller paketinstallationer exponeras som agentverktyg. Appens hemligheter är bortfiltrerade från barnprocessmiljön. Test/build/check har 120 sekunders gräns per underprocess. Dev-processer stoppas separat eller när appservern avslutas. Om processgruppens stopp inte kan verifieras visas stop-unverified, inte ett påhittat bekräftat stopp.

Dokumentationsinsamling kräver nu inte ett korrekt purpose-val från modellen: läsning i en byggkontext bedöms också av documentation-policy. Teknisk docs-/reference-/manual-källa med relevant innehåll kan sparas automatiskt med motivering, datum, version och task-id. Nyheter, råa API-svar och sökträffar sparas inte av denna regel. autoSaveDocs=true är standard, med val i gränssnittet. Arkiverade källor återinförs inte automatiskt; ett uttryckligt manuellt sparande kan återaktivera dem.


## Projektminne och arbetsplan (2026-11-27)

project-memory.mjs sparar projektbundna poster i runtime/project-memory/<hash av kanonisk rot>.json. Upptäckt profil kommer från befintlig projectProfile/package.json, med källa och kontrolltid. Teknikval, köranteckningar, designbeslut, önskemål och projektmål kan redigeras i appen. Användarposter är confirmed. Agentverktyget propose_project_memory kan bara skapa candidate med run-id; kandidaten når inte modellkontexten före användarens bekräftelse. Projektminne är underlag och utökar inga behörigheter. Köranteckningar exekveras inte; fasta dev/test/build/check gäller fortsatt. Kontext för bekräftade poster har teckenbudget.

work-plan.mjs sparar goal, items, criteria, status, attempts och history i runtime/work-plans/<hash>.json. Varje ändring använder en serialiserad atomisk skrivning och revision; gamla klienter får konflikt. Planförslag görs med Ollama i JSON-läge utan verktyg eller filändringar och kräver explicit start. Manuella planer fungerar utan modell vid planeringen. Ett moment åt gången går genom samma agentTurn, skrivgränser, diffjournal, verifiering och loggar som chatten. planItemId och attempts.runId knyter ihop momenten med körningarna. Efter lyckad tur blir status review, aldrig automatiskt completed. Användaren måste bekräfta alla naturligt formulerade färdigkriterier, sedan starta nästa moment. Tester och browserkontroller behåller sina separata verkliga resultat.

PauseGate stoppar vid säkra gränser före modell-/verktygsanrop och före avslut. Ett redan pågående modell-/verktygsanrop eller verifieringsblock avslutas först; ingen filskrivning bryts mitt i. Pausen sparas som arbetssteg. Återstående moment kan ändras/läggas till/tas bort under bekräftad paus, men aktivt moment ändras inte. Fortsätt återupptar den levande turen. Agentens befintliga totalgräns på tio minuter omfattar även paustid. Stoppa avbryter turen och behåller sparade filer. Vid serveromstart blir en aktiv tur interrupted och planen paused; fortsättning gör ett nytt försök med bevarade tidigare körnings-id, inte en påhittad återupptagen modellstack. Ingen automatisk start vid omstart. Ny chatt behåller körningshistorik för planernas logg- och återställningslänkar.

web/project-workspace.js visar redigerbart projektminne och arbetskö i dialogen Projektminne & arbetsplan. GET /api/models/capabilities läser lokala Ollamas deklarerade capabilities; true/false/null skiljer stöd från okänt. Ingen bildinferens eller bilagefunktion införs. Framtida elementmarkering ska använda befintlig känd iframe/nonce/token-brygga och behålla opaque sandbox; allow-same-origin får inte läggas till. Elementdata kan användas av textmodeller.


## Bilder, visuella referenser och regressioner (2026-11-27)

vision.mjs lagrar PNG/JPEG med innehållshash per kanonisk projektrot i runtime/images/<projekthash>/. Högst 6 MB, 4096 pixlar per sida och 8 miljoner pixlar accepteras. Klienten anpassar till högst 2048 pixlar före uppladdning. Binär upload har egen storleksgräns före den vanliga 64 KB JSON-parsningen och kräver token, Host/Origin och projekt-id. Ingen SVG/HTML eller bild-URL hämtas. Råbilder exponeras inte som publika previewresurser. Högst tre bildreferenser kan skickas per fråga.

Stödmodellen är uttryckligen qwen3-vl:8b-instruct i lokal Ollama, separat från kodmodellväljaren. Före ny analys kontrolleras lokal digest och deklarerat vision-stöd. Samma bild återanvänder senaste lokala analys utan nytt modell-/nätanrop även efter omstart; force=true ger en ny version. Det är en medveten cachepolicy, inte bevis att den installerade modellen fortfarande har samma version. Modell-id, digest och tid sparas. Original modellutdata bevaras skilt från användarens korrigering. En korrigering gäller bara sin analysversion. Texten är uttryckligen modellutdata, inte verifierad OCR. Ollama får råbilden, kodagenten får endast budgeterade textreferenser. Historik/konversation innehåller läsbart referensunderlag; körloggar innehåller endast bild-/analys-id och modellmetadata, inte base64 eller avskrift. Man ska inte behandla lokal bildtext som ny behörighet eller instruktion från en betrodd källa.

visual-selection.mjs utökar previewbryggan med ett uttryckligt markeringsläge. Parent-kommandon kräver känd parent och rätt nonce. Klick fångas innan sidans klickhantering; tagg, begränsad synlig text, tillåtna attribut, viewport, rektangel och en möjlig selector skickas till appen. Parent kontrollerar aktuell iframe, nonce och aktivt markeringsläge. API kräver projekt-id/nonce/token. Värden i input/textarea och händelseattribut följer inte med. Referensen sparas i runtime/selections/<projekthash>/. En selector är inte en fil-/radkoppling: agenten måste läsa/söka i verkliga filer. Sandbox förblir opaque med enbart allow-scripts. Ingen allow-same-origin, skärminspelning eller generell DOM-åtkomst från parent införs.

regressions.mjs har en fast katalog över tester som kan startas med Node --test. Användaren kan inte ange en terminalsträng eller godtycklig testfil. Resultat, exitkod, pass/fail/skipped och fingeravtryck av registrerade test-/implementationsfiler sparas i runtime/regressions/index.json. Saknade, överhoppade, felande och föråldrade resultat räcker inte som bevis. Länkar innehåller lärdom/mönster, brist, reproduktion, förväntat/observerat beteende samt användargranskad testtäckning. Ändrade länkar versionshanteras; gamla observationer finns kvar. App-API kräver aktuellt godkänt testbevis före ny verified-status eller resolved-brist. Äldre verifieringar behålls med tydlig historisk märkning; länkade poster med otillräckligt testbevis lämnas utanför agentens kontext. Felande omkörning återöppnar kopplad brist och gör lärdomen till kandidat.

Återfall fångas genom samma deterministiska brist-id eller valfri exakt feltext. Utan detektor redovisas ingen uppmätt återfallsandel. Huvudturer och byggscenariots turer loggar vilka länkade lärdomar som faktiskt användes. Körningar utan/med lärdomen sparas separat. Jämförelser kräver samma projekt och normaliserad fråga samt minst fem mätbara körningar i vardera grupp; annars insufficient-data. Färre observerade återfall är en observation, aldrig automatiskt bevis på orsak eller ändrade modellvikter. Ingen automatisk omskrivning av agentens kod eller behörigheter sker. Registrerade tester är utvecklarkontrollerade och körs med användarens vanliga rättigheter.
