# Fortsätt här

## Nuvarande funktioner

Lokal arbetsyta med projekt, tre modellval, chatt, beständig steghistorik, begränsad filredigering och preview. Filvisning finns under Kod i högerspalten. Logg visar valbar faktisk JSONL-körlogg samt senaste byggprov. Vänsterspalten har projekt, kunskapsgranskning och byggprov.

Första projektet: Hello world, C:\Users\rw\Documents\LokalAgentProjekt\HelloWorld. Rör inte dess befintliga filer vid utvecklingstester utan en konkret uppgift; byggprovet använder en egen undermapp.

## Kända erfarenheter

- Programkontroll blockerade våra egna .NET-DLL:er. Node-baserad webbapp fungerade utan ändrad säkerhet.
- Modellen gav tidigare upp efter att ha skickat en absolut sökväg. Nu normaliseras sökvägar endast inom valt projekt och mappåtkomst verifieras först.
- prompt() blockerades i preview. Använd DOM-formulär eller HTML-dialog. Utöka inte sandbox-behörigheter.
- Modellens påstående om utfört arbete räcker inte. Hello world-knappen kräver lyckad skrivning; byggprovet har verkliga kontroller.

## Första uppgifter i ny konversation

1. Läs AGENTS.md, arkitektur och data/issues.json.
2. Läs senaste scenariofil och dess agentloggar om användaren ber om utfall.
3. Kör relevanta tester före vidare ändringar och uppdatera dokumentation.
4. Fortsätt med högst prioriterade reproducerade brist, inte varje obekräftat modellförslag.

## Naturliga nästa förbättringar

Rikare kodpatchar i stället för hela filer, bättre resultatreuse inom en tur, jämförelse av samma scenario mellan modeller, regressioner för bekräftade lärdomar, och separat verifiering av renderad tillgänglighet. Inget av detta ska beskrivas som redan färdigt.

## Nästa fortsättning: källor och prestanda

FIRECRAWL_API_KEY finns i användarens .env. Visa aldrig innehållet. Läs config.mjs, firecrawl.mjs och sources.mjs för integrationen. Använd befintlig SourceLibrary för allt nätverk; bygg inte en sidoingång som kringgår offlineläget.

data/sources innehåller utvald dokumentation med datum/version/kategori och tydlig provenance. Det ligger separat från lärdomar och bristlistan. Använd search_sources/read_source för lokal åtkomst, read_web purpose=documentation för relevanta dokument och search_web för sökning. Alla äldre anrop ska också följa offlinespärren.

Två brister är avslutade med bevis. model-latency inväntar en ny verklig körning för effektmätning. Gör inte om in-progress till resolved enbart för att enhetstester går grönt. Jämför samma 8B-scenario före/efter och se körningens modelMetrics.

Appen har checkbox för offline och opt-in fördjupad eftergranskning. Kör npm test och syntaxkontroll innan vidare ändringar. Firecrawl-liveprovet behöver göras i vanliga Windows-sessionen eftersom Codex inte kunde nå tjänsten.

## Senaste verifiering och kvarstående effektmätning

Firecrawl v2 sök-/scrapeformat är kontrollerat mot officiell dokumentation. Nyckelns närvaro är verifierad utan utskrift av värdet. Både sid- och sök-liveprov stoppades av nätverksbegränsningen i Codex-miljön; inget felaktigt påstående om accepterad nyckel eller lyckad Firecrawl-hämtning får göras. Testa detta i appens normala session. Två märkta sammanfattningar av officiell Firecrawl-dokumentation finns lokalt som första källor.

Preview-slutkontrollen gäller nu också vanliga skrivande chattuppgifter, inte bara snabbknappar och byggscenario. Om index.html finns och webbfiler ändras ska statisk validering och ett eventuellt faktiskt rättningsförsök ske före godkänd slutrapport. Mät sedan det verkliga 8B-byggprovet igen innan model-latency arkiveras.

## Firecrawl-knappar

Källbibliotek & offline har en tydlig primärknapp **Sök webben**, samt en separat **Testa Firecrawl** högst upp. Testknappen gör ett nytt sökanrop utan lokal/sökcache och sparar inte dokumentation. Godkänt betyder att tjänsten svarat, inte bara att en nyckel är konfigurerad. Offline eller saknad nyckel avvisas före anropet. Positivt resultat loggas som firecrawl-test i runtime/events.jsonl; fel loggas av API-felhanteringen.

## Nästa etapp genomförd: byggloop och automatisk källinsamling

Läs även project-runner.mjs, execution.mjs, changes.mjs, preview-diagnostics.mjs och documentation-policy.mjs. Arbetsytan har nu dragbara vänster-/högergränser, och därmed justerbar chattbredd. Högerspalten har Ändringar med fil-diff och återställning samt kör-/testkontroller och previewfel under Logg.

Dokumentation byggs nu upp automatiskt genom både uttryckligt modellval och en regel i appen. En teknisk referens som läses av agenten under en bygguppgift kan få selection.automatic=true och task-id. Läs inte detta som att alla lästa sidor ska sparas. API-driftdata, nyheter och vanliga sökresultat lämnas utanför; offline och arkiv respekteras.

Statiska projekt är första huvudfallet. Projekt med installerad Vite stöds genom vite-host.mjs och en proxy i den isolerade previewen. Inga paket installeras automatiskt. Test/build/check-skript är riktiga projektkommandon; de körs med användarens rättigheter och kan ha sidoeffekter i projektet.

Nästa riktiga verifiering: be agenten ändra ett statiskt projekt, se process-/previewrapport, granska diff och återställ en fil/hela uppgiften. Prova därefter ett Vite-projekt med beroenden på plats. I Codex-tester används verkliga filer och Node/npm, men simulerad modell/DOM för den automatiska rättningsloopen. Prestandaposten i data/issues.json är fortfarande öppen för riktig eftermätning.


## Etapp 5 följd av 4 genomförd

Läs project-memory.mjs, work-plan.mjs, web/project-workspace.js och test/project-planning.test.mjs. Vänstermenyn har Projektminne & arbetsplan. Upptäckta profilfakta visas separat; bara användarbekräftat minne används som bestående preferenser. Agenten kan lämna kandidater genom propose_project_memory. Planera med modell eller skapa ett manuellt moment; ange kriterier, starta, pausa/fortsätt, granska och bekräfta innan nästa moment. Efter omstart krävs ett nytt uttryckligt försök; gamla försök/loggar bevaras. Paus är kooperativ och omfattas av turens tiominutersgräns.

Riktig lokal kontroll 2026-11-27: Ollama /api/show för qwen3:8b, qwen3:14b och qwen3:32b deklarerade completion/tools/thinking och inte vision. Ingen bildinferens utförd. Ett riktigt planförslag via app-API med qwen3:8b gav HTTP 200 och två väntande moment med fyra kriterier vardera på cirka 23,5 sekunder, i en tillfällig testmapp. Inga användarprojekt ändrades. Köflödets paus, filskrivning, redigering, loggkoppling, bekräftelse och nästa moment provas via riktig lokal HTTP och verkliga filer men simulerad modell. Visuell markering och referensbilder återstår som separat etapp; gränserna är dokumenterade, inga previewbehörigheter utökade. Den äldre prestandabristen är fortsatt öppen; ett planprov bevisar inte förbättrad byggprestanda.

Slutkontroll för etapp 5/4: npm test gav 47 godkända, 0 fel, 1 överhoppat länktest (miljön tillåter inte länkskapande). node --check passerade för ändrad JavaScript och nya moduler. API-provet täcker även modellfel, spärrad nästa uppgift och nytt försök med bibehållen försökshistorik. Renderade UI-klick har inte provats automatiskt.


## Bildbilagor samt etapp 7 och 6

Nya moduler: vision.mjs, visual-selection.mjs, regressions.mjs, web/visual-input.js och web/regression-view.js. Composer har Bifoga bilder och Sparade bilder. Analys sker med den separata stödmodellen qwen3-vl:8b-instruct, visas före sändning och kan korrigeras. Vald Qwen3-kodmodell använder textreferensen; inga råbildbytes i agentlogg. Sparad analys kan återanvändas lokalt utan nytt anrop. Preview har Markera element och kopplar DOM-underlag till nästa fråga. Regler om iframe/nonce/token och opaque sandbox kvarstår.

Regressioner & återfall visar fasta testknappar och mätningar. I Kunskapsbanken finns Koppla test och reproduktion. Ny verifiering kräver reproduktion, brist och aktuellt testbevis. Historiska verified-poster raderas inte. Utvecklaren måste lägga till ett relevant katalogtest när befintliga tester inte täcker en ny lärdom; modellen får inte själv välja ett godtyckligt kommando som bevis. Effektmätning kräver jämförbara frågor/projekt och tillräckligt många verkliga observationer. Äldre prestandaposten ska fortsatt vara öppen tills riktig jämförbar eftermätning finns.

Riktig VL-kontroll 2026-11-27: qwen3-vl:8b-instruct med digest 70e58e37beb15464e19aa903dedb2cba828b89c0fb186f75ff2738c7347b96eb läste testbildens HELLO LOKAL 123 korrekt på cirka 31 sekunder. Lokal cache återanvändes. Rapport: runtime/verification/vision-smoke-result.json. Det bevisar grundläggande lokal bildtolkning, inte generell OCR-/layoutnoggrannhet. Hela överlämningen till kodagenten och elementmarkeringen har integrationstestats med riktiga HTTP-anrop/filer och simulerad kodmodell/DOM. Renderade browserklick återstår att prova i användarens app.

Slutkontroll bild/7/6: npm test gav 51 godkända, 0 fel, 1 överhoppat länktest; node --check passerade för samtliga ändrade/nya JS-moduler. Den befintliga HTTP-headerlärdomen har kopplats till en reproduktion, brist och ett verkligt godkänt http-preview-test i runtime/regressions. Just denna brist är resolved med bevis; model-latency har inte avslutats. Någon minskad återfallsfrekvens är ännu inte visad.


## Git och flytt till annan dator (2026-11-28)

Projektet versionshanteras mot https://github.com/greyman22/lokalagent. Läs docs/NY-DATOR.md för återinstallation och de fyra exakta Ollama-taggarna. models/, runtime/, .env, observationsloggar, sökcache och lokala testrester är ignorerade. Granska framtida ändringar i kunskaps-/källfiler före publicering; repo är publikt. Runtime innehåller privat projektminne, planer, bilder, konversationer och körningar och behöver separat backup. Ollama ska installeras/startas separat på ny dator eftersom runtime/ollama.exe inte ingår.

I den ursprungliga Codex-arbetsmappen används separat Git-metadata i runtime/git-local eftersom skrivning i .git nekades av miljön. Använd git --git-dir=runtime/git-local --work-tree=. för status/commit/push här. En ny vanlig clone använder standard-.git. Se docs/GIT.md.
