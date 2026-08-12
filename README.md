# Deutsch Lernen (mit Farsi)

**🔗 App öffnen: https://zabih-sudo.github.io/deutsch-lernen-pwa/**

Eine schlanke, werbefreie, quelloffene Progressive Web App zum Deutschlernen — Wörterbuch mit persischer Übersetzung, Favoriten, thematischen Lektionen mit Quiz, und Aussprache per Tap-to-Listen.

Entstanden, weil die verfügbaren Store-Apps für Sprachlernen entweder tracken oder vor Werbung kaum benutzbar sind. Diese App macht beides bewusst nicht.

Der Wortschatz startet aktuell auf B2-Niveau (Zabihs Zertifikatsvorbereitung), die App selbst ist aber nicht darauf beschränkt — offen für alle Niveaus und alle, die Deutsch lernen wollen.

## Prinzipien

- **Kein Backend, keine Analytics, keine Accounts.** Alles läuft lokal im Browser (`localStorage`). Es geht nichts über das Netz.
- **Wissen ist nicht in der App gefangen.** Jede Seite ist druckbar (`Drucken → Als PDF speichern` im Browser), keine Extra-Library nötig.
- **Kein Build-Schritt, kein Framework.** Reines HTML/CSS/JS. Ein Wort beitragen heißt: einen JSON-Eintrag ergänzen, keine Toolchain lernen.
- **Installierbar** als PWA, offlinefähig via Service Worker.

## Lokal starten

Kein Build nötig — einfach mit einem lokalen Webserver ausliefern (Service Worker + `fetch()` brauchen `http://`, kein `file://`):

```bash
python3 -m http.server 8080
# dann http://localhost:8080 öffnen
```

## Datenstatus

| Wortart | Einträge | Status |
|---|---|---|
| Verben | 321 | ✅ vollständig (bereinigt: Quelldatei enthielt 79 doppelte Zeilen und einen Zahlen-Artefakt in Beispielsätzen, siehe `scripts/convert_verben.py`) |
| Nomen | 90 | 🟡 Batch 1, Topic „alltag" (10 Einträge) fehlt noch — wurde als zu A1/A2-Niveau abgelehnt und muss neu kompiliert werden |
| Adjektive | 0 | ⬜ noch nicht begonnen |

Neue Wortlisten werden extern (Claude Web, YAML-Format) kompiliert und in `data/sources/` abgelegt. `scripts/convert_*.py` wandelt sie nach `data/*.json` um, dem Format, das die App tatsächlich lädt.

## Datenschema

```json
{
  "id": "anfangen",
  "wordType": "verb",
  "topic": null,
  "persian": "شروع کردن",
  "example": "Das internationale Kulturfestival fing pünktlich um 20 Uhr an...",
  "verb": { "infinitiv": "anfangen", "praeteritum": "fing an", "partizip2": "angefangen" }
}
```

- `verb`: `{ infinitiv, praeteritum, partizip2 }`
- `noun`: `{ artikel, singular, plural }` (`plural: null` nur bei echten Pluraletantum)
- `adjective`: `{ grundform, komparativ, superlativ }`
- `topic`: optional — gesetzt gruppiert Wörter zu thematischen Lektionen, sonst automatische Häppchen

## Mitmachen

Ein neues Wort beitragen: passenden JSON-Eintrag in `data/verben.json`, `data/nomen.json` oder `data/adjektive.json` ergänzen (Schema oben), PR öffnen. Keine Registrierung, kein Build, kein Framework-Wissen nötig.

## Lizenz

MIT — siehe [LICENSE](LICENSE).
