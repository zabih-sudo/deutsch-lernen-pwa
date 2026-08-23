#!/usr/bin/env python3
# Konverter: Bestands-Wörter (data/*.json) mit echten Kaikki-DE-Daten anreichern.
# - Synonyme (DE<->DE, aus Kaikki) -> synonyms-Feld am Eintrag
# - Beispielsätze (echte Kaikki-Beispiele) -> example ergaenzen, falls Bestand leer
# - Formen (Plural/Genus/Komparativ) korrigieren/vervollstaendigen aus Kaikki
# Striktes App-Schema. Keine Erfindung. Deduplizierung + Validierung.
import json, os, re, unicodedata, sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(BASE, "_import", "_raw")
DATA = os.path.join(BASE, "data")

def norm(w):
    return unicodedata.normalize("NFC", (w or "").strip())

def disp(e):
    if e["wordType"] == "verb": return norm(e["verb"]["infinitiv"]).lower()
    if e["wordType"] == "noun": return norm(e["noun"]["singular"]).lower()
    return norm(e["adjective"]["grundform"]).lower()

def kaikki_pos(e):
    p = (e.get("pos") or "").lower()
    if p.startswith("verb"): return "verb"
    if p.startswith("noun") or p == "prop": return "noun"
    if p.startswith("adj"): return "adjective"
    return None

# --- Formen aus Kaikki 'forms' extrahieren ---
def find_form(entry, *tags):
    want = set(tags)
    best = None
    for f in entry.get("forms", []) or []:
        ft = set(f.get("tags", []))
        if want.issubset(ft):
            return f.get("form")
        if best is None and want & ft:
            best = f.get("form")
    return best

def extract_synonyms(entry):
    syns = set()
    for s in entry.get("synonyms", []) or []:
        w = norm(s.get("word")).strip()
        if w: syns.add(w)
    # Synonyme können auch in senses stecken
    for sense in entry.get("senses", []) or []:
        for s in sense.get("synonyms", []) or []:
            w = norm(s.get("word")).strip()
            if w: syns.add(w)
    return sorted(syns)

def extract_example(entry):
    for s in entry.get("examples", []) or []:
        txt = norm(s.get("text")).strip()
        if txt: return txt
    for sense in entry.get("senses", []) or []:
        for ex in sense.get("examples", []) or []:
            txt = norm(ex.get("text")).strip()
            if txt: return txt
    # glosses als fallback text (kein Beispiel, nur Definition)
    return ""

def main():
    # 1) Bestand laden
    files = {"verb": "verben.json", "noun": "nomen.json", "adjective": "adjektive.json"}
    bestand = []
    for fn in files.values():
        bestand += json.load(open(os.path.join(DATA, fn), encoding="utf-8"))
    by_disp = {}
    for e in bestand:
        by_disp.setdefault(disp(e), []).append(e)

    # 2) Kaikki durchsuchen, Matches sammeln
    enrich = {}  # disp -> {synonyms, example, forms...}
    seen = set()
    with open(os.path.join(RAW, "kaikki_de.jsonl"), encoding="utf-8") as f:
        for i, line in enumerate(f):
            if i % 50000 == 0:
                sys.stderr.write(f"  ...{i} lines, {len(enrich)} matches\n")
            try:
                d = json.loads(line)
            except Exception:
                continue
            w = norm(d.get("word")).lower()
            if w not in by_disp:
                continue
            kpos = kaikki_pos(d)
            if not kpos:
                continue
            # Nur Eintraege gleicher Wortart matchen
            cand = [e for e in by_disp[w] if e["wordType"] == kpos]
            if not cand:
                continue
            rec = enrich.setdefault(w, {"synonyms": set(), "examples": [], "forms": {}})
            # Synonyme
            for s in extract_synonyms(d):
                if s.lower() != w:
                    rec["synonyms"].add(s)
            # Beispiel
            ex = extract_example(d)
            if ex:
                rec["examples"].append(ex)
            # Formen je nach Wortart
            if kpos == "noun":
                pl = find_form(d, "plural") or find_form(d, "nominative", "plural")
                if pl: rec["forms"]["plural"] = pl
            elif kpos == "adjective":
                comp = find_form(d, "comparative")
                if comp: rec["forms"]["komparativ"] = comp
                sup = find_form(d, "superlative")
                if sup: rec["forms"]["superlativ"] = sup

    sys.stderr.write(f"Matched lemmata: {len(enrich)}\n")

    # 3) Bestand anreichern
    changed = 0
    for e in bestand:
        w = disp(e)
        rec = enrich.get(w)
        if not rec:
            continue
        modified = False
        if "synonyms" in e:
            # bereits vorhanden -> nur ergaenzen
            exist = set(e.get("synonyms") or [])
            add = rec["synonyms"] - exist
            if add:
                e["synonyms"] = sorted(exist | add)
                modified = True
        else:
            if rec["synonyms"]:
                e["synonyms"] = sorted(rec["synonyms"])
                modified = True
        # Beispiel ergaenzen falls leer
        if not e.get("example") and rec["examples"]:
            e["example"] = rec["examples"][0]
            modified = True
        # Formen korrigieren
        if e["wordType"] == "noun" and rec["forms"].get("plural"):
            if not e["noun"].get("plural") or e["noun"]["plural"] != rec["forms"]["plural"]:
                e["noun"]["plural"] = rec["forms"]["plural"]
                modified = True
        if e["wordType"] == "adjective":
            if rec["forms"].get("komparativ"):
                e["adjective"]["komparativ"] = rec["forms"]["komparativ"]
                modified = True
            if rec["forms"].get("superlativ"):
                e["adjective"]["superlativ"] = rec["forms"]["superlativ"]
                modified = True
        if modified:
            changed += 1

    # 4) Deduplizierung + Validierung beim Schreiben
    out = {}
    for wt, fn in files.items():
        arr = [e for e in bestand if e["wordType"] == wt]
        # Dedupe nach id
        ids = set()
        clean = []
        for e in arr:
            if e.get("id") in ids:
                continue
            ids.add(e.get("id"))
            # Pflichtfelder pruefen
            ok = True
            if wt == "verb" and ("verb" not in e or not e["verb"].get("infinitiv")): ok = False
            if wt == "noun" and ("noun" not in e or not e["noun"].get("singular")): ok = False
            if wt == "adjective" and ("adjective" not in e or not e["adjective"].get("grundform")): ok = False
            if ok:
                clean.append(e)
        out[fn] = clean
        json.dump(clean, open(os.path.join(DATA, fn), "w", encoding="utf-8"),
                  ensure_ascii=False, indent=1)
        sys.stderr.write(f"{fn}: {len(clean)} Eintraege geschrieben\n")

    sys.stderr.write(f"Angereicherte Eintraege: {changed}\n")
    print(f"DONE. Matches={len(enrich)}, changed={changed}")

if __name__ == "__main__":
    main()
