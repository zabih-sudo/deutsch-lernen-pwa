#!/usr/bin/env python3
# Konverter: Kaikki.org JSONL (DE + FA) -> App-Schema
# Ziel: bestehende data/verben.json, nomen.json, adjektive.json erweitern.
# Striktes Schema: { id, wordType, topic, persian, example, verb/noun/adjective }
# Synonyme aus Kaikki als 'synonyms'-Feld am Eintrag (fuer Synonym-Ansicht, nur Wörterbuch-Daten).
import json, sys, os, re, unicodedata

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(BASE, "_import", "_raw")

def load_jsonl(path, limit=None):
    out = []
    with open(path, encoding="utf-8") as f:
        for i, line in enumerate(f):
            if limit and i >= limit: break
            line = line.strip()
            if not line: continue
            try:
                out.append(json.loads(line))
            except Exception:
                continue
    return out

# --- Kaikki DE Struktur-Erkundung (eine Zeile) ---
def inspect(path, n=1):
    rows = load_jsonl(path, n)
    if not rows:
        print("LEER:", path); return
    for r in rows[:n]:
        print("TOP-KEYS:", list(r.keys()))
        print(json.dumps(r, ensure_ascii=False)[:1200])
        print("-"*60)

def de_pos_to_wordtype(pos):
    p = (pos or "").lower()
    if p.startswith("verb"): return "verb"
    if p.startswith("noun") or p == "prop": return "noun"
    if p.startswith("adj"): return "adjective"
    return None

def extract_synonyms_de(entry):
    syns = set()
    for s in entry.get("synonyms", []) or []:
        # s: {"word":"...","nodes":[...]}
        w = (s.get("word") or "").strip()
        if w: syns.add(w)
    return sorted(syns)

def extract_persian_de(entry):
    # Kaikki DE: translations -> list of {languages:[...], targets:[{word, language}]}
    pers = []
    for t in entry.get("translations", []) or []:
        for tg in t.get("targets", []) or []:
            if (tg.get("language") or "").lower() in ("fa", "persian", "farsi"):
                w = (tg.get("word") or "").strip()
                if w: pers.append(w)
    return pers

def extract_example_de(entry):
    for s in entry.get("examples", []) or []:
        txt = (s.get("text") or "").strip()
        if txt: return txt
    # Ansonsten aus senses/glosses
    for sense in entry.get("senses", []) or []:
        for ex in sense.get("examples", []) or []:
            txt = (ex.get("text") or "").strip()
            if txt: return txt
    return ""

def normalize(w):
    return unicodedata.normalize("NFC", w).strip()

def slug(w):
    return re.sub(r"[^a-z0-9]+", "", normalize(w).lower())

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "inspect":
        inspect(os.path.join(RAW, "kaikki_de.jsonl"), 1)
        inspect(os.path.join(RAW, "kaikki_fa.jsonl"), 1)
