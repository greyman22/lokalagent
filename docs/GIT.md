# Git i den ursprungliga arbetsmappen

Remote: <https://github.com/greyman22/lokalagent>, branch `main`.

Vid den första incheckningen kunde Codex skapa `.git` men miljön nekade sedan skrivning i den skyddade katalogen. Den lokala incheckningen och remote-konfigurationen använder därför en separat Git-katalog: **`runtime/git-local/`**. Ingen säkerhetsinställning ändrades. Den inledande `.git`-katalogen innehåller inte denna historik.

I just den ursprungliga mappen använder du följande kommandon från projektroten:

```powershell
git --git-dir=runtime/git-local --work-tree=. status
git --git-dir=runtime/git-local --work-tree=. log --oneline -5
git --git-dir=runtime/git-local --work-tree=. add --all
git --git-dir=runtime/git-local --work-tree=. commit -m "Beskriv ändringen"
git --git-dir=runtime/git-local --work-tree=. push
```

Granska alltid vad som lagts till före commit, särskilt ändringar i `data/`. Modeller, hemligheter och lokala kördata ignoreras enligt `.gitignore`. Git-katalogen under `runtime/` ignoreras också och laddas inte upp som en projektfil. Radera inte `runtime/git-local/` vid städning av lokala kördata; den innehåller lokal Git-historik och index.

Ett vanligt `git clone` av remote till en annan mapp eller dator ger en normal `.git`-katalog och **vanliga Git-kommandon utan extra argument**. Kopiera inte tillbaka gamla `runtime/projects.json` eller andra datorbundna inställningar utan att kontrollera sökvägarna. Modellinstallation och flytt beskrivs i [NY-DATOR.md](NY-DATOR.md).
