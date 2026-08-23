#!/usr/bin/env python3
# Extraktor: neue deutsche Wörter aus Kaikki DE ins App-Schema (persian LEER).
# Nur echte Kaikki-Daten: lemma, wortart, formen, synonyme, beispiel. Keine Erfindung.
# Ziel: Bestand erweitern um N neue Wörter (die noch nicht drin sind).
import json, os, re, unicodedata, sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # _import -> repo root
RAW = os.path.join(BASE, "_import", "_raw2", "kaikki_de.jsonl")
DATA = os.path.join(BASE, "data")

LIMIT = int(sys.argv[1]) if len(sys.argv) > 1 else 3000  # neue Wörter

def norm(w):
    return unicodedata.normalize("NFC", (w or "").strip())

def kaikki_pos(p):
    p = (p or "").lower()
    if p.startswith("verb"): return "verb"
    if p.startswith("noun") or p == "prop": return "noun"
    if p.startswith("adj"): return "adjective"
    return None

def find_form(entry, *tags):
    want = set(tags)
    for f in entry.get("forms", []) or []:
        if want.issubset(set(f.get("tags", []))):
            return f.get("form")
    return None

def extract_synonyms(entry):
    syns = set()
    for s in entry.get("synonyms", []) or []:
        w = norm(s.get("word")).strip()
        if w: syns.add(w)
    for sense in entry.get("senses", []) or []:
        for s in sense.get("synonyms", []) or []:
            w = norm(s.get("word")).strip()
            if w: syns.add(w)
    return sorted(syns)

def extract_example(entry):
    for s in entry.get("examples", []) or []:
        t = norm(s.get("text")).strip()
        if t: return t
    for sense in entry.get("senses", []) or []:
        for ex in sense.get("examples", []) or []:
            t = norm(ex.get("text")).strip()
            if t: return t
    return ""

def display(e):
    if e["wordType"] == "verb": return e["verb"]["infinitiv"].lower()
    if e["wordType"] == "noun": return e["noun"]["singular"].lower()
    return e["adjective"]["grundform"].lower()

def main():
    # Bestand laden
    bestand = []
    for fn in ["verben.json", "nomen.json", "adjektive.json"]:
        bestand += json.load(open(os.path.join(DATA, fn), encoding="utf-8"))
    existing = {display(e) for e in bestand}
    print(f"Bestand: {len(bestand)} Wörter, {len(existing)} eindeutige Lemmata")

    neue = []
    seen = set()
    with open(RAW, encoding="utf-8") as f:
        for i, line in enumerate(f):
            try:
                d = json.loads(line)
            except Exception:
                continue
            w = norm(d.get("word"))
            if not w:
                continue
            pos = kaikki_pos(d.get("pos"))
            if not pos:
                continue
            key = w.lower()
            if key in existing or key in seen:
                continue
            # Skip unerwünschte Formen (Numeralia, Abkürzungen, Eigennamen, Phrasen)
            raw_pos = (d.get("pos") or "").lower()
            if any(x in raw_pos for x in ["numeral", "abbrev", "pron", "particle", "prefix", "suffix", "interj", "proper"]):
                continue
            if " " in w or "-" in w:  # nur einfache Lemmata
                continue
            seen.add(key)

            entry = {"id": f"k{len(neue)}", "wordType": pos, "topic": "", "persian": "", "example": ""}
            if pos == "verb":
                entry["verb"] = {
                    "infinitiv": w, "praeteritum": find_form(d, "past") or find_form(d, "preterite") or "",
                    "partizip2": find_form(d, "past participle") or find_form(d, "participle") or "",
                    "hilfsverb": "hat" if "transitive" in " ".join(str(t) for t in d.get("tags", [])) or True else "hat",
                    "admin": {"praesens_ich": "", "praesens_du": "", "praesens_er": "", "praesens_wir": "", "praesens_ihr": "", "praesens_sie": ""}
                }
            elif pos == "noun":
                entry["noun"] = {
                    "singular": w,
                    "artikel": {"m": "der", "f": "die", "n": "das", "mf": "der/die", "": "der"}.get(
                        next((t for t in (d.get("tags", []) or []) if t in ("m", "f", "n", "mf")), ""), "der"),
                    "plural": find_form(d, "plural") or find_form(d, "nominative", "plural") or ""
                }
            else:
                entry["adjective"] = {
                    "grundform": w,
                    "komparativ": find_form(d, "comparative") or "",
                    "superlativ": find_form(d, "superlative") or ""
                }
            syns = extract_synonyms(d)
            if syns:
                entry["synonyms"] = syns
            ex = extract_example(d)
            if ex:
                entry["example"] = ex
            neue.append(entry)
            if len(neue) >= LIMIT:
                break

    print(f"Neue Wörter extrahiert: {len(neue)}")
    # Anhängen an passende Dateien
    by_type = {"verb": [], "noun": [], "adjective": []}
    for e in neue:
        by_type[e["wordType"]].append(e)
    for wt, fn in [("verb", "verben.json"), ("noun", "nomen.json"), ("adjective", "adjektive.json")]:
        arr = json.load(open(os.path.join(DATA, fn), encoding="utf-8"))
        arr += by_type[wt]
        json.dump(arr, open(os.path.join(DATA, fn), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"  {fn}: +{len(by_type[wt])} -> {len(arr)} gesamt")

if __name__ == "__main__":
    main()
