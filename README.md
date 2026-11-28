# Lokal Agent

En lokal appbyggare med Node.js, Ollama och en webbvy. Agentens egen server har inga npm-beroenden eller byggsteg. Projekt som utvecklas i appen kan ha egna installerade beroenden.

## Ny dator och modeller

Se [Git i den ursprungliga arbetsmappen](docs/GIT.md) för lokal Git-hantering.

Se [Installera på en ny dator](docs/NY-DATOR.md) för Node/Ollama, nedladdning av alla fyra modeller, modellmappar och privat backup. Modellvikter, API-nycklar och lokala kördata ingår inte i Git.

## Starta

Dubbelklicka **Starta.cmd** eller kör `npm start`. Öppna **http://127.0.0.1:3210** och håll terminalen öppen. Efter uppdatering: Ctrl+C, starta igen och ladda om sidan.

Välj projekt och någon av de installerade Qwen3-modellerna: 8B, 14B eller 32B. Första projektet Hello world pekar på `C:\Users\rw\Documents\LokalAgentProjekt\HelloWorld`. Plusknappen lägger till befintliga projektmappar. Modeller hämtas inte automatiskt.

## Arbetsytan

| Yta | Innehåll |
| --- | --- |
| Vänster | Projekt, kunskapsbank, källbibliotek och byggscenario |
| Mitten | Chatt, modellval, stopp och bevarade arbetssteg |
| Höger | Preview, Kod med fillista, Ändringar och Logg |

Dra gränserna mellan ytorna för att ändra bredd. Vänster- och högerbredd sparas; chatten tar utrymmet däremellan. Gränserna kan även fokuseras med Tab och flyttas med piltangenter; Home eller dubbelklick återställer standardbredd. Projekt/högerspalt kan döljas. På små skärmar visas panelerna separat.

## Bygg, kör, granska och rätta

Be exempelvis: ”Lägg till ett kontaktformulär och kontrollera att sidan fungerar.” Agenten kan läsa/söka kod, skapa filer, göra riktade textändringar med hashkontroll, köra fasta projektprofiler och läsa process-/previewfel.

Efter filändringar görs relevanta kontroller. Fel återförs till modellen för ett begränsat rättningsförsök. Saknade funktionstester eller browserrapporter markeras uttryckligen som ej verifierade. Det är inte samma sak som ett godkänt test.

Under **Logg → Kör projektet** finns:

- **Starta projekt:** statisk preview eller projektets installerade Vite med egen konfiguration.
- **Kör tester:** npm-skriptet test eller upptäckta Node-testfiler. Om tester saknas visas det.
- **Bygg:** projektets build-skript om ett sådant finns.
- **Syntaxkontroll:** Node --check för upptäckta JavaScript-filer.
- **Stoppa:** avslutar en process som appen äger. Stopp som OS inte kan verifiera får en särskild status.

Kommandon, stdout/stderr och exitkoder visas och sparas under runtime/process-logs/. Test/build/check har en tidsgräns på 120 sekunder per underprocess. Inga fria terminalsträngar eller automatiska paketinstallationer erbjuds. Vite behöver redan vara installerat i projektet. HMR är avstängt i den isolerade previewen; sidan laddas i stället om. Dev-processer fortsätter tills de stoppas eller appservern avslutas.

Projektets skript körs med användarens vanliga rättigheter och kan ha sidoeffekter. Detta är ingen OS-sandbox. Appens egna nycklar förs inte vidare i processmiljön. Offlineläget begränsar appens webbverktyg, inte nätverkskod som finns i projektets egna testskript.

## Preview och felsökning

Preview visar statisk HTML/CSS/JavaScript och Vite-projekt genom en projektbunden proxy. Den är isolerad från appens styr-API och har aldrig allow-same-origin. Browserdialoger och localStorage stöds inte; använd vanliga formulärfält och HTML-dialoger.

JavaScript-fel, misslyckade resurser, unhandledrejection och konsolmeddelanden visas under **Logg → Preview-fel och konsol** och sparas under runtime/preview-events/. **Be agenten rätta felen** skickar registrerade fel som underlag. Den automatiska byggloopen kan också begära en ny previewladdning och invänta dess rapport. Appfliken måste vara öppen för detta.

Browserrapporten visar att sidan laddades utan registrerade körfel under observationen. Den testar inte alla knappar eller användarflöden. Det separata byggscenariot har mer specifika interaktionstester.

## Ändringar och återställning

Öppna **Ändringar**, välj en uppgift och expandera en fil för rad-diff. Återställ en fil eller **Återställ hela uppgiften**. Första ursprungsversionen sparas även när agenten redigerar samma fil flera gånger. Nytillkomna filer tas bort vid återställning; tomma mappar kan bli kvar.

Återställning stoppas om filen ändrats efter den aktuella uppgiften. Hela urvalet förkontrolleras innan någon fil ändras. En samtidig ändring kan fortfarande ge ett delvis genomfört återställningsförlopp; journalen visar vilka filer som redan är återställda. Senare arbete ska aldrig skrivas över utan kontroll.

Journaler och före-/efter-filer finns under runtime/changes/. Äldre körningar från före denna funktion kan sakna journal. Byggscenariots resultatprojekt sparar också sin chatthistorik och sina ändringsjournaler.

## Dokumentation samlas in automatiskt

Ja: när agenten läser en teknisk referens under en bygguppgift kan appen själv spara den, även om modellen inte har valt purpose=documentation. Appens regel söker efter en relevant docs-/reference-/manual-källa och tekniskt innehåll i en byggkontext. Modellens uttryckliga dokumentationsval är ytterligare ett sätt att spara en användbar källa.

Källan får kategori, relevansmotivering, URL, hämtningsdatum, version, aktualitetsintervall och task-id. Automatiskt sparade poster är märkta i gränssnittet och körloggen. Nyheter, råa API-driftdata och vanliga sökträffar sparas inte automatiskt som dokumentation. Urvalet är en begränsad regel, inte en garanti för att varje användbar sida känns igen.

Öppna **Källbibliotek & offline** för att läsa/söka, lägga till en källa, arkivera den eller ändra automatisk insamling. Arkiverade källor återinförs inte av automatiken; ett uttryckligt manuellt sparande kan aktivera dem igen. Färska lokala kopior används före nätverket. Utvecklingsdokumentation är som standard färsk i 30 dagar, prylhandböcker i 180; detta kan ändras. Äldre kopior fungerar offline men markeras som potentiellt inaktuella.

Firecrawl-nyckeln läses server-side ur .env. Den exponeras inte i modellkontext, gränssnitt eller loggar. **Testa Firecrawl** gör ett nytt sökanrop utan cache. **Sök webben** börjar lokalt; välj ny sökning om lokala träffar inte räcker. Tillfälliga sökresultat cachas sju dagar men är inte dokumentation. read_source/search_sources använder aldrig nätverk. fetch_api gör verklig publik HTTP GET-inspektion online utan att spara API-driftdata som kunskap.

Källor finns under data/sources/. Kategorier: Apputveckling, Prylar & handböcker och Övrig referens. Relevanta utdrag kan läsas in inför nya frågor. Två initiala sammanfattade Firecrawl-referenser är märkta som sammanfattningar, inte som lyckade livehämtningar med användarens nyckel.

## Lärdomar, arbetssteg och brister

Arbetssteg visas öppet under pågående arbete, fälls ihop efteråt och kan öppnas igen. Samtal och steg sparas per projekt. Ny chatt rensar samtalet men tar inte bort projektfiler, journaler eller agentloggar.

Efter moment samlas konkreta fel och processobservationer. Kunskapsbank och recept skiljer verified från candidate. Verifierade erfarenheter väljs inför nya frågor; kandidater kräver granskning. Godkänt byggscenario kan aktivera ett avgränsat testat mönster med bevis. Den valfria fördjupade LLM-eftergranskningen är avstängd som standard. Agenten ändrar inte sina modellvikter, sin egen kod eller sina behörigheter automatiskt.

Banker: data/knowledge.json, recipes.json och issues.json. Konversationer: runtime/conversations/. Agentloggar: runtime/agent-logs/. Arkiverade brister visas med **Visa avslutade brister**. Prestandaposten kvarstår för verklig eftermätning.

## Byggscenario och fortsatt utveckling

**Kör byggscenario** bygger Lilla verkstan i en separat undermapp och registrerar resultatet som eget projekt. Statisk kontroll samt sökning, kategorifilter, tema och kontaktformulär provas vid 900 och 390 pixlars bredd. Håll appfliken öppen. Saknad rapport är SKIP, aldrig PASS. Resultatet finns i runtime/scenarios/. **Öppna resultatprojekt** visar sidan efteråt.

För en ny konversation: ”Läs AGENTS.md och docs/CONTINUATION.md, kontrollera bristlistan och fortsätt utvecklingen.” Se också docs/ARCHITECTURE.md, docs/DEVELOPMENT.md och docs/API.md.

Kör `npm test` och `node --check` för ändrad JavaScript. Testerna använder verkliga filer och vissa verkliga Node/npm-processer. Modell-/DOM-flöden och Vite-API kan använda fixtures; det är inte ett riktigt LLM-, Vite- eller visuellt browserprov. Nya funktioner behöver också användas i den vanliga Windows-sessionen.


## Projektminne och arbetsplan

Öppna **Projektminne & arbetsplan** till vänster. Spara teknikval, designbeslut och önskemål som ska följa projektet. Agentens förslag måste bekräftas innan de används. Upptäckta körskript visas separat; antecknade kommandon ändrar inte vilka kommandon agenten får köra.

Beskriv ett mål och välj **Föreslå plan med modellen**, eller skapa ett moment utan modell. Granska/redigera uppgifter och färdigkriterier. **Starta nästa moment** kör genom den vanliga agenten med logg, ändringsjournal och verifiering. **Pausa** väntar till nästa säkra gräns; **Fortsätt / försök igen** återupptar. Under paus går återstående moment att ändra. Efter en tur granskar du resultatet, bockar av kriterierna och startar nästa moment själv. Efter omstart återstartas inget automatiskt. Redan sparade filer finns kvar även efter stopp. Paustiden ingår i turens totalgräns på tio minuter.

Under avgränsningar finns **Kontrollera modellernas bildstöd**. Bildbilagor och elementmarkering stöds nu; se avsnittet Bilder och visuell återkoppling nedan. Previewens isolering behålls.


## Bilder och visuell återkoppling

**Bifoga bilder** i chatten tar PNG/JPEG och låter den lokala stödmodellen Qwen3-VL 8B Instruct läsa text och beskriva bilden. Vänta tills analysen är klar, öppna bilagan och rätta eventuella feltolkningar innan du skickar frågan. Den valda kodmodellen får analysen tillsammans med din instruktion. **Sparade bilder** återanvänder projektets lokala analyser utan nytt modellanrop. Högst tre bilder per fråga. Bilder anpassas till högst 2048 pixlar och sparas lokalt; inga externa bildtjänster används.

**Markera element** i preview: klicka på något i sidan, skriv exempelvis ”gör knappen grön” och skicka. Agenten får text, attribut och position och måste själv hitta rätt kod med filverktygen. Previewens isolering är kvar.

## Regressioner och återfall

Öppna **Regressioner & återfall** för att köra registrerade tester. **Koppla test och reproduktion** i kunskapsbanken binder en lärdom till ett fel och test. Granska att testet täcker reproduktionen. Ett aktuellt grönt test krävs för ny verifiering; ett gammalt grönt resultat blir föråldrat när de registrerade filerna ändras. Återfall mäts separat. Exakt feltext eller en automatiskt registrerad brist behövs för automatisk igenkänning. Appen påstår inte att agenten förbättrats bara för att ett test gått igenom.
