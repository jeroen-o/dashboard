# GitHub-gebruik dashboard

Dagelijks bijgewerkt overzicht van het gebruik van alle eigen repositories: weergaven, unieke bezoekers, clones, commits, verwijzende bronnen en populaire pagina's.

- `index.html` — het dashboard (één bestand, data ingebakken, geen externe calls)
- `scripts/collect.mjs` — haalt de statistieken op via de GitHub REST API
- `scripts/template.html` — sjabloon voor het dashboard
- `data/history.json` — dagelijkse opslag van verkeer (GitHub zelf bewaart maar 14 dagen)
- `.github/workflows/update.yml` — draait dagelijks om ±06:17 en handmatig via *Run workflow*

## Instellen

1. Maak een **fine-grained personal access token** (Settings → Developer settings → Fine-grained tokens):
   - Repository access: *All repositories*
   - Permissions: **Administration: Read-only** (nodig voor traffic), **Contents: Read-only**, **Metadata: Read-only**
2. Zet het token in dit repo als secret `GH_STATS_TOKEN` (Settings → Secrets and variables → Actions).
3. Optioneel, als *variables*:
   - `INCLUDE_PRIVATE` = `true` om privé-repos mee te nemen (let op: dit repo/de Pages-site is openbaar)
   - `EXCLUDE_REPOS` = komma-gescheiden lijst repo-namen die je wilt overslaan
4. Actions → *Dashboard bijwerken* → *Run workflow*.
5. Settings → Pages → Deploy from branch → `main` / root. Het dashboard staat dan op `https://jeroen-o.github.io/dashboard/`.
