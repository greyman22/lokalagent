# Lokalt API för utveckling och felsökning

Alla /api-anrop kräver X-Agent-Token från den lokala sidans meta[name=agent-token]. POST kräver application/json. Host måste vara 127.0.0.1:3210 och eventuell Origin samma lokala origin. Sökvägar är relativa till valt projekt om inget annat anges.

| Metod | Sökväg | Funktion |
| --- | --- | --- |
| GET | /api/projects | Projekt, aktuellt val och previewBase |
| POST | /api/projects | Lägg till {name,path} för befintlig mapp |
| POST | /api/projects/select | Välj {id} när inget arbete pågår |
| POST | /api/tools | Läs-/diagnostikverktyg {name,arguments}; ingen generell skrivning via denna route |
| GET | /api/agent | Pågående status, messages, steps, trace och runs |
| POST | /api/agent | Starta {model,prompt,requireWrite?}; returnerar 202 |
| POST | /api/agent/stop | Stoppa pågående agenttur |
| POST | /api/agent/new | Rensa det aktuella samtalet; filer och agentloggar behålls |
| GET | /api/runs/log?id=… | Faktisk logg för en körning i aktuellt projekt, högst sista 200k tecken |
| GET | /api/learning | knowledge, recipes och issues |
| POST | /api/learning/status | {kind,id,status}; verifiering/arkivering respektive briststatus |
| GET | /api/scenario | Pågående/senaste byggjobb med checks och resultatprojekt |
| POST | /api/scenario | Starta byggjobb {model} i separat undermapp |
| POST | /api/scenario/stop | Stoppa byggjobb |
| POST | /api/scenario/report | Intern browserharness: {id,nonce,checks}; ska inte användas för att fabricera testutfall |
| GET | /api/models | Installerade modeller från Ollama |

Kunskaps-/mönsterstatus: candidate, verified, archived. Briststatus: open, in-progress, resolved. Modellgenererade brister är tydligt märkta som förslag, inte reproducerade fakta.

Äldre åtkomsttest-endpoints finns kvar för regressionstester men är inte primär arbetsyta. Uppgifter om interna token-/nonce-värden ska inte läggas i publika filer eller klistras in i extern webbkommunikation.

## Källbibliotek

| Metod | Sökväg | Funktion |
| --- | --- | --- |
| GET | /api/sources | Inställningar, konfigurerad-flagga och lokala källmetadata |
| POST | /api/sources/settings | {offline:boolean, deepReview:boolean}; båda är valfria, inga andra fält tillåts |
| GET | /api/sources/read?id=…&start=… | Läs en lokal källa utan nätverk |
| POST | /api/sources/search | {query,forceRefresh?}; lokalt/sökcache först, annars Firecrawl |
| POST | /api/sources/fetch | {url,purpose,reason?,category?,version?,freshDays?,forceRefresh?} |

purpose är temporary eller documentation. Endast documentation med reason sparas som ny kunskap. category är app-development, device-manuals eller general-reference. Offline tillåter inte externa anrop ens med forceRefresh. Verktygen search_web, read_web, search_sources, read_source använder samma service. API-nyckeln kan aldrig sättas/läsas via dessa endpoints.

För att inspektera ett verkligt publikt JSON-/text-API finns också fetch_api (HTTP GET). Det använder den direkta läsaren, behåller HTTP-status/rå text, sparar inte driftdata som kunskap och blockeras offline. Det manuella /api/fetch behåller samma API-inspektionsbeteende. read_web används för dokumentation med Firecrawl.

## Projektkörning, diff och previewdiagnostik

| Metod | Sökväg | Funktion |
| --- | --- | --- |
| GET | /api/processes | Valt projekts processer, senaste utdata och status |
| POST | /api/processes/start | {action:dev/test/build/check}; inväntar ledig agent, inga fria terminalsträngar |
| POST | /api/processes/stop | {id}; endast process som hör till valt projekt och denna serverstart |
| GET | /api/preview/events | Senaste konsol-/felhändelser för valt projekt |
| POST | /api/preview/events | Intern iframe-rapport, kräver projectId, nonce och token |
| GET | /api/changes?run=… | Före-/efter-diff för en körning som tillhör projektet |
| POST | /api/changes/restore | {run,path?}; en fil eller alla återställningsbara filer, hashkontrollerad |
| POST | /api/sources/archive | {id}; arkiverar utan att radera tidigare dokumentfiler |

Nätverksinställningarna tillåter nu även autoSaveDocs:boolean (standard true). Dokumentation som sparas automatiskt får selection med automatic, rule och taskId. Nyckeln lämnar aldrig serverkonfigurationen till dessa endpoints.


## Projektminne och arbetskö

Alla endpoints kräver ordinarie token/Host/Origin och valt projekt. revision är den senaste versionen från GET. Modellförslag till minnet är alltid kandidat.

| Metod | Sökväg | Underlag/resultat |
| --- | --- | --- |
| GET | /api/project-memory | revision, entries och aktuell upptäckt profil |
| POST | /api/project-memory | {revision,kind,text,id?} sparar bekräftad post; {revision,id,remove:true} tar bort |
| GET | /api/plan | aktuell plan, kriterier, försök och arkiv |
| POST | /api/plan | {revision,goal,items:[{title,prompt,criteria}]} ersätter och arkiverar tidigare plan |
| POST | /api/plan/generate | {revision,goal,model}; verktygsfritt planförslag via lokal modell |
| POST | /api/plan/start | {revision,model}; startar ett moment eller fortsätter pausad tur |
| POST | /api/plan/pause | {}; begär kooperativ paus |
| POST | /api/plan/edit | {revision,id,title,prompt,criteria} eller {revision,id,remove:true} |
| POST | /api/plan/add | {revision,title,prompt,criteria}; lägger sist |
| POST | /api/plan/approve | {revision,id,checked:[true,...]}; samtliga kriterier krävs |
| POST | /api/plan/revise | {revision,id}; skickar granskningsmoment tillbaka för redigering/nytt försök |
| GET | /api/models/capabilities | lokala modellnamn, vision true/false/null, deklarerade capabilities, ingen bildinferens |

En pausad tur kan stoppas med befintliga /api/agent/stop. Projektbyte/andra agentjobb blockeras medan turen lever, även under paus. Ny chatt tömmer meddelandena men bevarar huvudsessionens körningshistorik.


## Bildbilagor, element och regressioner

| Metod | Endpoint | Funktion |
| --- | --- | --- |
| POST | /api/images/upload | Binär PNG/JPEG, högst 6 MB; X-Agent-Token, X-Project-Id och URL-kodat X-File-Name |
| GET | /api/images | Valt projekts metadata och analystexter, aldrig råbildbytes |
| POST | /api/images/analyze | {projectId,id,force?}; lokal stödmodell eller sparad analys |
| POST | /api/images/annotation | {projectId,id,text}; användarkorrigering knuten till senaste analysversion |
| POST | /api/preview/selection | {projectId,nonce,selection}; begränsade DOM-data från aktuell preview |
| GET | /api/regressions | Fast katalog, kopplingar, aktuella bevis, körningar och återfallsstatistik |
| POST | /api/regressions/link | {kind,knowledgeId,issueId?,regressionId,reproduction,expected,observed,matchText?,coverageConfirmed:true} |
| POST | /api/regressions/run | {id}; endast katalog-id, kör Node-tester och loggar verkligt resultat |

POST /api/agent accepterar attachments:[bild-id] med högst tre poster och selectionId. Referenser måste höra till valt projekt; oanalyserade bilder avvisas innan kodagenten startas. Referenserna följer med användarmeddelandet i historiken. Befintliga learning/status kräver nu aktuellt kopplat testbevis för verified och resolved. Gamla verifieringar kvarstår som historik.
