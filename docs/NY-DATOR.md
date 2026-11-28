# Installera Lokal Agent på en ny dator

Git-repot innehåller appens källkod, tester, dokumentation och de granskade kunskaps-/referensfiler som checkats in. Modellvikter, Ollama-programfiler, API-nycklar och lokal körhistorik ingår inte. Hämtning av modeller kräver internet; efteråt kan lokala modeller och sparade referenser användas offline.

## 1. Installera förutsättningarna

- Git: <https://git-scm.com/downloads>
- Node.js 22 eller nyare: <https://nodejs.org/en/download>. Projektet har verifierats med Node.js 24.13.1.
- Ollama för Windows: <https://ollama.com/download/windows>. Qwen3-VL kräver minst Ollama 0.12.7; välj en aktuell version som stöder modellen.

Installera programmen på vanligt sätt enligt datorns policy. Ändra inte Windows säkerhetsinställningar för att kringgå en blockering. Agentens egen Node-app saknar npm-beroenden och kräver inget `npm install`. Projekt som utvecklas med agenten kan ha egna beroenden.

## 2. Hämta koden

Kör i PowerShell i den mapp där du vill lägga projektet:

```powershell
git clone https://github.com/greyman22/lokalagent.git
cd lokalagent
node --version
ollama --version
```

Starta den installerade Ollama-appen. Den ska svara på `127.0.0.1:11434`. Om du i stället använder terminalservern, kör `ollama serve` i ett separat fönster och behåll det öppet. Starta inte en andra server om Ollama redan körs.

## 3. Hämta modellerna igen

Kör följande i PowerShell. Kommandona ansluter till den lokala Ollama-servern och använder dess modellmapp:

```powershell
$env:OLLAMA_HOST = '127.0.0.1:11434'
ollama pull qwen3:8b
ollama pull qwen3:14b
ollama pull qwen3:32b
ollama pull qwen3-vl:8b-instruct
ollama list
```

| Modell | Roll i appen |
| --- | --- |
| `qwen3:8b` | Snabbare text- och kodmodell |
| `qwen3:14b` | Alternativ för planering och kodarbete |
| `qwen3:32b` | Större kodmodell, kräver mer minne och kan vara långsammare |
| `qwen3-vl:8b-instruct` | Separat stödmodell för bildanalys och OCR |

Du kan börja med `qwen3:8b` och lägga till de större modellerna senare. Bildbilagor behöver just `qwen3-vl:8b-instruct`. Kodmodellväljaren markerar modeller som saknas. Modellernas taggar kan uppdateras hos utgivaren; en ny nedladdning garanterar inte exakt samma vikter som tidigare. Bildanalyser sparar modellens digest för spårbarhet.

På Windows använder en normalt installerad Ollama vanligen `%USERPROFILE%\.ollama\models`. Att klona Git-repot hämtar inte modeller och en modellmapp i projektet används inte automatiskt av en redan körande Ollama-server.

### Valfritt: modeller i projektets models-mapp

Detta behövs bara om du vill ha just den placeringen. Avsluta först den befintliga Ollama-appen/servern. I ett PowerShell-fönster, från projektroten:

```powershell
New-Item -ItemType Directory -Path models -Force | Out-Null
$env:OLLAMA_HOST = '127.0.0.1:11434'
$env:OLLAMA_MODELS = Join-Path (Get-Location) 'models'
ollama serve
```

Behåll fönstret öppet och kör sedan `ollama pull`-kommandona i ett annat fönster. Variabeln måste vara satt i **serverns** miljö; att bara sätta den i nedladdningsklienten flyttar inte en redan körande servers modellmapp. Inställningen ovan gäller det terminalfönstret. Använd samma serverinställning nästa gång om modellerna ska fortsätta läsas därifrån.

## 4. Lägg tillbaka lokala inställningar

Firecrawl är valfritt. För webbsökning/-inhämtning kan du skapa `.env` från den tomma exempelkonfigurationen:

```powershell
Copy-Item .env.example .env
```

Gör detta bara om `.env` inte redan finns. Fyll sedan själv i `FIRECRAWL_API_KEY` i `.env`. Checka aldrig in filen eller nyckeln. Lokala modeller och filverktyg kräver ingen Firecrawl-nyckel. Appen har ett separat offlineläge som stoppar externa anrop.

## 5. Starta och välj projektmapp

Med Ollama igång:

```powershell
npm test
npm start
```

Alternativt dubbelklicka på `Starta.cmd`. Öppna <http://127.0.0.1:3210/> och behåll serverfönstret öppet.

På den ursprungliga datorn fanns `runtime/ollama.exe`. Den filen följer inte med Git. Appen kan använda en redan körande installerad Ollama-server, så starta Ollama före agenten på den nya datorn. En saknad `runtime/ollama.exe` ska inte lösas genom att checka in programfilen.

Första projektposten innehåller den ursprungliga datorns Hello world-sökväg. Den kanske inte finns hos dig. Använd **+** i projektlistan för att lägga till en befintlig mapp på den nya datorn och välj den. Git-repot innehåller inte dina separata appprojekt.

Under **Projektminne & arbetsplan** kan du kontrollera modellernas deklarerade bildstöd. Prova sedan en liten PNG/JPEG med tydlig text. Textmodellen väljs i chatten; VL-modellen används separat för bilder. En modell som får plats i RAM är inte automatiskt snabb: GPU-stöd och faktisk hastighet måste kontrolleras på den nya datorn.

## Vad följer med, och vad behöver säkerhetskopieras separat?

| Innehåll | Git / återställning |
| --- | --- |
| Kod, tester, dokumentation och `.env.example` | Ingår |
| Incheckade `data/knowledge.json`, `issues.json`, `recipes.json` och utvalda källreferenser | Ingår som en ögonblicksbild; granska nya ändringar före framtida push |
| `models/` och andra modellviktsfiler | Ingår inte; hämta med `ollama pull` |
| `runtime/`, inklusive Ollama-programfil | Ingår inte; installera Ollama separat |
| Konversationer, arbetsplaner, projektminne, bildbilagor/-analyser, ändringsjournaler och körloggar | Ligger under `runtime/`; separat privat backup om de ska flyttas |
| `.env` och andra autentiseringsuppgifter | Ingår inte; konfigurera privat på den nya datorn |
| Automatiska observationsloggar, sökcache och lokala nätverksinställningar | Ingår inte |

Stäng agenten före eventuell separat kopiering av lokala data. Gamla projektvägar och loggreferenser kan peka på den tidigare datorn; återställ inte filändringar från en gammal backup utan att kontrollera målprojekt och aktuella filer. Privata källor eller projektspecifika lärdomar ska inte läggas i ett publikt repo bara för att de råkar ligga under `data/`.
