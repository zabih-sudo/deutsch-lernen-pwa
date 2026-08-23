#!/usr/bin/env python3
"""Erweitert das Deutsch-Lernen-Wörterbuch um neue Einträge.

- Behält alle bestehenden Einträge (merge by id).
- Deutsche Formen werden grammatisch korrekt erzeugt (regulär berechnet,
  unregelmäßig explizit angegeben).
- Persische Übersetzungen sind "best-effort" und werden mit dem Feld
  "_persianReview": true markiert, damit der Nutzer sie korrigieren kann.
- Schreibt ausserdem data/_persian_review.json: flache Liste aller neuen
  Einträge zum Abhaken.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")


def load(name):
    p = os.path.join(DATA, name)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return []


def save(name, items):
    items = sorted(items, key=lambda e: display_sort(e))
    with open(os.path.join(DATA, name), "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)
        f.write("\n")


def display_sort(e):
    if e.get("wordType") == "verb":
        return e["verb"]["infinitiv"].lower()
    if e.get("wordType") == "noun":
        return e["noun"]["singular"].lower()
    if e.get("wordType") == "adjective":
        return e["adjective"]["grundform"].lower()
    return e.get("id", "").lower()


VOWELS = set("aeiouäöü")


def _needs_e(stem):
    if stem.endswith(("d", "t")):
        return True
    if len(stem) >= 2 and stem[-1] in "mnl" and stem[-2] not in VOWELS:
        return True
    return False


def verb_forms(inf, praet=None, part=None):
    stem = inf[:-2] if inf.endswith("en") else (inf[:-1] if inf.endswith("n") else inf)
    if praet is None:
        praet = stem + ("ete" if _needs_e(stem) else "te")
    if part is None:
        part = "ge" + stem + ("et" if _needs_e(stem) else "t")
    return praet, part


def adj_forms(grund, komp=None, sup=None):
    if komp is None:
        komp = (grund[:-1] if grund.endswith("e") else grund) + "er"
    if sup is None:
        sup = "am " + (grund[:-1] if grund.endswith("e") else grund) + "sten"
    return komp, sup


REVIEW = []


def mk_verb(inf, persian, example, praet=None, part=None, topic=None):
    p, pa = verb_forms(inf, praet, part)
    e = {
        "id": inf,
        "wordType": "verb",
        "topic": topic,
        "persian": persian,
        "example": example,
        "verb": {
            "infinitiv": inf,
            "praeteritum": p,
            "partizip2": pa,
        },
        "_persianReview": True,
    }
    REVIEW.append({"id": inf, "word": inf, "persian": persian, "type": "verb"})
    return e


def mk_noun(sing, art, persian, example, plural, topic=None):
    e = {
        "id": sing.lower(),
        "wordType": "noun",
        "topic": topic,
        "persian": persian,
        "example": example,
        "noun": {
            "artikel": art,
            "singular": sing,
            "plural": plural,
        },
        "_persianReview": True,
    }
    REVIEW.append({"id": sing.lower(), "word": sing, "persian": persian, "type": "noun"})
    return e


def mk_adj(grund, persian, example, komp=None, sup=None, topic=None):
    k, s = adj_forms(grund, komp, sup)
    e = {
        "id": grund.lower(),
        "wordType": "adjective",
        "topic": topic,
        "persian": persian,
        "example": example,
        "adjective": {
            "grundform": grund,
            "komparativ": k,
            "superlativ": s,
        },
        "_persianReview": True,
    }
    REVIEW.append({"id": grund.lower(), "word": grund, "persian": persian, "type": "adjective"})
    return e


# ---------------------------------------------------------------------------
# NEUE VERBEN  (regulär werden berechnet; unregelmäßig: praet/part angegeben)
# ---------------------------------------------------------------------------
NEW_VERBS = [
    # --- regulär ---
    ("lernen", "یاد گرفتن", "Ich lerne jeden Tag neue Wörter für die Prüfung.", "lernte", "gelernt", "schule"),
    ("kaufen", "خریدن", "Sie kauft frisches Brot im Supermarkt.", "kaufte", "gekauft", "einkaufen"),
    ("wohnen", "زندگی کردن", "Wir wohnen seit einem Jahr in Graz.", "wohnte", "gewohnt", "wohnen"),
    ("fragen", "پرسیدن", "Er fragt den Lehrer nach der Hausaufgabe.", "fragte", "gefragt", "schule"),
    ("antworten", "پاسخ دادن", "Die Tochter antwortet schnell auf die Nachricht.", "antwortete", "geantwortet", "kommunikation"),
    ("suchen", "جستجو کردن", "Der Student sucht ein ruhiges Zimmer.", "suchte", "gesucht", "alltag"),
    ("finden", "پیدا کردن", "Ich finde mein Buch nicht mehr.", "fand", "gefunden", "alltag"),
    ("brauchen", "نیاز داشتن", "Wir brauchen mehr Zeit für das Projekt.", "brauchte", "gebraucht", "alltag"),
    ("öffnen", "باز کردن", "Bitte öffnen Sie das Fenster.", "öffnete", "geöffnet", "alltag"),
    ("schließen", "بستن", "Der Laden schließt um 20 Uhr.", "schloss", "geschlossen", "einkaufen"),
    ("verstehen", "فهمیدن", "Verstehen Sie die Frage?", "verstand", "verstanden", "kommunikation"),
    ("helfen", "کمک کردن", "Kannst du mir helfen?", "half", "geholfen", "alltag"),
    ("zeigen", "نشان دادن", "Er zeigt mir den Weg zum Bahnhof.", "zeigte", "gezeigt", "alltag"),
    ("erklären", "توضیح دادن", "Die Lehrerin erklärt die Grammatik.", "erklärte", "erklärt", "schule"),
    ("üben", "تمرین کردن", "Wir üben jeden Abend Klavier.", "übte", "geübt", "schule"),
    ("lesen", "خواندن", "Ich lese ein interessantes Buch.", "las", "gelesen", "schule"),
    ("schreiben", "نوشتن", "Er schreibt einen Brief an seine Familie.", "schrieb", "geschrieben", "kommunikation"),
    ("sprechen", "صحبت کردن", "Wir sprechen Deutsch im Unterricht.", "sprach", "gesprochen", "kommunikation"),
    ("hören", "شنیدن", "Hörst du die Musik?", "hörte", "gehört", "alltag"),
    ("sehen", "دیدن", "Ich sehe einen alten Freund.", "sah", "gesehen", "alltag"),
    ("gehen", "رفتن", "Wir gehen morgen ins Kino.", "ging", "gegangen", "alltag"),
    ("kommen", "آمدن", "Der Brief kommt aus Berlin.", "kam", "gekommen", "alltag"),
    ("fahren", "راندن / رفتن", "Er fährt mit dem Zug zur Arbeit.", "fuhr", "gefahren", "verkehr"),
    ("bleiben", "ماندن", "Bleib bitte hier!", "blieb", "geblieben", "alltag"),
    ("geben", "دادن", "Der Lehrer gibt eine Aufgabe.", "gab", "gegeben", "schule"),
    ("nehmen", "گرفتن", "Ich nehme ein Stück Kuchen.", "nahm", "genommen", "alltag"),
    ("machen", "انجام دادن / ساختن", "Was machst du am Wochenende?", "machte", "gemacht", "alltag"),
    ("essen", "خوردن", "Wir essen um 13 Uhr zu Mittag.", "aß", "gegessen", "essen"),
    ("trinken", "نوشیدن", "Trinkst du einen Kaffee?", "trank", "getrunken", "essen"),
    ("schlafen", "خوابیدن", "Das Kind schläft tief und fest.", "schlief", "geschlafen", "alltag"),
    ("warten", "صبر کردن", "Wir warten auf den Bus.", "wartete", "gewartet", "verkehr"),
    ("arbeiten", "کار کردن", "Er arbeitet in einer Fabrik.", "arbeitete", "gearbeitet", "beruf"),
    ("studieren", "تحصیل کردن", "Sie studiert Medizin in Wien.", "studierte", "studiert", "beruf"),
    ("kochen", "آشپزی کردن", "Meine Mutter kocht sehr gut.", "kochte", "gekocht", "essen"),
    ("putzen", "تمیز کردن", "Ich putze jeden Samstag die Wohnung.", "putzte", "geputzt", "wohnen"),
    ("waschen", "شستن", "Sie wäscht die Kleidung von Hand.", "wusch", "gewaschen", "alltag"),
    ("kämmen", "شانه کردن", "Das Mädchen kämmt ihre langen Haare.", "kämmte", "gekämmt", "alltag"),
    ("bürsten", "مسواک زدن", "Er bürstet sich jeden Morgen die Zähne.", "bürstete", "gebürstet", "gesundheit"),
    ("rasieren", "اصلاح کردن", "Der Mann rasiert sich vor der Arbeit.", "rasierte", "rasiert", "alltag"),
    ("duschen", "دوش گرفتن", "Ich dusche immer morgens.", "duschte", "geduscht", "alltag"),
    ("baden", "حمام کردن", "Das Baby badet im warmen Wasser.", "badete", "gebadet", "alltag"),
    ("schmücken", "تزیین کردن", "Wir schmücken die Wohnung zu Weihnachten.", "schmückte", "geschmückt", "fest"),
    ("fegen", "جارو زدن", "Er fegt den Hof vor dem Haus.", "fegte", "gefegt", "wohnen"),
    ("wischen", "تمیز کردن (با دستمال)", "Sie wischt den Tisch ab.", "wischte", "gewischt", "wohnen"),
    ("bügeln", "اتو کردن", "Ich bügele die Hemden für die Arbeit.", "bügelte", "gebügelt", "wohnen"),
    ("nähen", "دوختن", "Die Oma näht ein Kleid für das Kind.", "nähte", "genäht", "alltag"),
    ("sticken", "گلدوزی کردن", "Sie stickt Blumen auf ein Tuch.", "stickte", "gestickt", "alltag"),
    ("weben", "بافتن", "Der Weber webt einen Teppich.", "webte", "gewebt", "alltag"),
    ("stricken", "بافتن (با میل)", "Im Winter strickt sie Socken.", "strickte", "gestrickt", "alltag"),
    ("schneidern", "خیاطی کردن", "Er schneidert Anzüge nach Maß.", "schneiderte", "geschneidert", "beruf"),
    ("malen", "نقاشی کردن", "Das Kind malt ein bunts Bild.", "malte", "gemalt", "kunst"),
    ("zeichnen", "طراحی کردن", "Er zeichnet eine Landschaft.", "zeichnete", "gezeichnet", "kunst"),
    ("fotografieren", "عکاسی کردن", "Wir fotografieren den Sonnenuntergang.", "fotografierte", "fotografiert", "freizeit"),
    ("tanzen", "رقصیدن", "Die Kinder tanzen im Kreis.", "tanzte", "getanzt", "freizeit"),
    ("singen", "آواز خواندن", "Sie singt ein Lied auf Deutsch.", "sang", "gesungen", "freizeit"),
    ("spielen", "بازی کردن", "Die Jungen spielen Fußball.", "spielte", "gespielt", "freizeit"),
    ("wandern", "پیاده‌روی کردن", "Wir wandern am Wochenende im Wald.", "wanderte", "gewandert", "natur"),
    ("schwimmen", "شنا کردن", "Er schwimmt im See.", "schwamm", "geschwommen", "sport"),
    ("laufen", "دویدن / راه رفتن", "Ich laufe jeden Morgen drei Kilometer.", "lief", "gelaufen", "sport"),
    ("rennen", "دویدن", "Die Kinder rennen zum Spielplatz.", "rannte", "gerannt", "sport"),
    ("springen", "پریدن", "Der Hund springt über den Graben.", "sprang", "gesprungen", "sport"),
    ("klettern", "بالا رفتن", "Wir klettern auf den Berg.", "kletterte", "geklettert", "sport"),
    ("fahren", "راندن", "Sie fährt ein Auto.", "fuhr", "gefahren", "verkehr"),
    ("radfahren", "دوچرخه سواری کردن", "Im Sommer radfahre ich zur Schule.", "radfuhr", "geradfahren", "verkehr"),
    ("fliegen", "پرواز کردن", "Wir fliegen nach Iran.", "flog", "geflogen", "reisen"),
    ("reisen", "سفر کردن", "Er reist gern in ferne Länder.", "reiste", "gereist", "reisen"),
    ("campen", "کمپ زدن", "Wir campen am See im Zelt.", "campte", "gecampt", "reisen"),
    ("besuchen", "ملاقات کردن", "Ich besuche meine Großeltern.", "besuchte", "besucht", "familie"),
    ("treffen", "ملاقات کردن", "Wir treffen uns um 18 Uhr.", "traf", "getroffen", "freizeit"),
    ("grüßen", "سلام کردن", "Er grüßt den Nachbarn freundlich.", "grüßte", "gegrüßt", "kommunikation"),
    ("begrüßen", "خوش‌آمد گفتن", "Wir begrüßen die Gäste an der Tür.", "begrüßte", "begrüßt", "kommunikation"),
    ("verabschieden", "خداحافظی کردن", "Sie verabschieden sich vor dem Tor.", "verabschiedete", "verabschiedet", "kommunikation"),
    ("begleiten", "همراهی کردن", "Ich begleite dich zum Arzt.", "begleitete", "begleitet", "alltag"),
    ("einladen", "دعوت کردن", "Wir laden Freunde zum Essen ein.", "lud ein", "eingeladen", "freizeit"),
    ("feiern", "جشن گرفتن", "Sie feiern den Geburtstag im Garten.", "feierte", "gefeiert", "fest"),
    ("schenken", "هدیه دادن", "Er schenkt ihr Blumen zum Fest.", "schenkte", "geschenkt", "fest"),
    ("wünschen", "آرزو کردن", "Ich wünsche dir viel Glück.", "wünschte", "gewünscht", "fest"),
    ("gratulieren", "تبریک گفتن", "Wir gratulieren zum neuen Job.", "gratulierte", "gratuliert", "fest"),
    ("ändern", "تغییر دادن", "Er ändert den Termin der Sitzung.", "änderte", "geändert", "alltag"),
    ("verbessern", "بهبود بخشیدن", "Wir verbessern die App mit Feedback.", "verbesserte", "verbessert", "alltag"),
    ("verändern", "تغییر کردن", "Die Stadt verändert sich schnell.", "veränderte", "verändert", "alltag"),
    ("tauschen", "تعویض کردن", "Ich tausche mein Buch gegen deins.", "tauschte", "getauscht", "alltag"),
    ("leihen", "قرض دادن", "Kannst du mir dein Rad leihen?", "lieh", "geliehen", "alltag"),
    ("borgen", "قرض گرفتن", "Er borgt Geld von seinem Bruder.", "borgte", "geborgt", "alltag"),
    ("zurückgeben", "پس دادن", "Gib mir bitte das Buch zurück.", "gab zurück", "zurückgegeben", "alltag"),
    ("verkaufen", "فروختن", "Sie verkauft das alte Fahrrad.", "verkaufte", "verkauft", "einkaufen"),
    ("mieten", "اجاره کردن", "Wir mieten eine Wohnung in der Stadt.", "mietete", "gemietet", "wohnen"),
    ("vermieten", "اجاره دادن", "Der Mann vermietet Zimmer an Studenten.", "vermietete", "vermietet", "wohnen"),
    ("bestellen", "سفارش دادن", "Ich bestelle das Essen online.", "bestellte", "bestellt", "einkaufen"),
    ("bezahlen", "پرداخت کردن", "Er bezahlt die Rechnung bar.", "bezahlte", "bezahlt", "einkaufen"),
    ("zahlen", "پرداخت کردن", "Zahlen Sie mit Karte oder Bargeld?", "zahlte", "gezahlt", "einkaufen"),
    ("sparen", "پس‌انداز کردن", "Wir sparen für den Urlaub.", "sparte", "gespart", "geld"),
    ("verdienen", "پول درآوردن", "Sie verdient gut als Ärztin.", "verdiente", "verdient", "beruf"),
    ("ausgeben", "خرج کردن", "Er gibt viel Geld für Bücher aus.", "gab aus", "ausgegeben", "geld"),
    ("wechseln", "تعویض کردن", "Ich wechsle die Währung am Schalter.", "wechselte", "gewechselt", "geld"),
    ("sammeln", "جمع کردن", "Er sammelt Briefmarken aus aller Welt.", "sammelte", "gesammelt", "freizeit"),
    ("ordnen", "مرتب کردن", "Sie ordnet die Papiere im Ordner.", "ordnete", "geordnet", "alltag"),
    ("packen", "بسته‌بندی کردن", "Wir packen die Koffer für die Reise.", "packte", "gepackt", "reisen"),
    ("auspacken", "باز کردن (بسته)", "Er packt die Geschenke aus.", "packte aus", "ausgepackt", "reisen"),
    ("werfen", "انداختن", "Wirf den Ball zum Tor!", "warf", "geworfen", "sport"),
    ("legen", "گذاشتن", "Sie legt das Buch auf den Tisch.", "legte", "gelegt", "alltag"),
    ("stellen", "ایستادن / قرار دادن", "Er stellt die Blumen in die Vase.", "stellte", "gestellt", "alltag"),
    ("setzen", "نشانستن", "Setz dich bitte auf den Stuhl.", "setzte", "gesetzt", "alltag"),
    ("hängen", "آویختن", "Ich hänge das Bild an die Wand.", "hing", "gehangen", "wohnen"),
    ("stecken", "قرار دادن", "Steck den Schlüssel ins Schloss.", "steckte", "gesteckt", "alltag"),
    ("falten", "تا کردن", "Er faltet die Wäsche sauber.", "faltete", "gefaltet", "alltag"),
    ("rollen", "غلتاندن", "Wir rollen den Teig dünn aus.", "rollte", "gerollt", "essen"),
    ("schneiden", "بریدن", "Die Köchin schneidet das Gemüse.", "schnitt", "geschnitten", "essen"),
    ("hacken", "خرد کردن", "Er hackt die Zwiebeln klein.", "hackte", "gehackt", "essen"),
    ("rühren", "هم زدن", "Sie rührt die Suppe langsam.", "rührte", "gerührt", "essen"),
    ("kochen", "پختن", "Die Suppe kocht auf dem Herd.", "kochte", "gekocht", "essen"),
    ("backen", "پختن (نان)", "Sie backt ein Brot im Ofen.", "backte", "gebacken", "essen"),
    ("braten", "سرخ کردن", "Er brät das Fleisch in der Pfanne.", "briet", "gebraten", "essen"),
    ("frieren", "یخ زدن", "Im Winter friert das Wasser in der Flasche.", "fror", "gefroren", "wetter"),
    ("schmelzen", "آب شدن", "Die Butter schmilzt in der Pfanne.", "schmolz", "geschmolzen", "essen"),
    ("kühlen", "سرد کردن", "Stell die Milch in den Kühlschrank.", "kühlte", "gekühlt", "essen"),
    ("wärmen", "گرم کردن", "Ich wärme das Essen in der Mikrowelle.", "wärmte", "gewärmt", "essen"),
    ("brennen", "سوختن", "Das Feuer brennt hell und warm.", "brannte", "gebrannt", "alltag"),
    ("löschen", "خاموش کردن", "Lösch bitte das Licht.", "löschte", "gelöscht", "alltag"),
    ("bauen", "ساختن", "Sie bauen ein Haus im Garten.", "baute", "gebaut", "wohnen"),
    ("montieren", "نصب کردن", "Der Techniker montiert das Regal.", "montierte", "montiert", "wohnen"),
    ("installieren", "نصب کردن (نرم‌افزار)", "Wir installieren ein neues Programm.", "installierte", "installiert", "technik"),
    ("reparieren", "تعمیر کردن", "Er repariert das Fahrrad allein.", "reparierte", "repariert", "alltag"),
    ("zerstören", "نابود کردن", "Der Sturm zerstört das Dach.", "zerstörte", "zerstört", "alltag"),
    ("retten", "نجات دادن", "Die Feuerwehr rettet die Katze.", "rettete", "gerettet", "alltag"),
    ("schützen", "محافظت کردن", "Schutz die Augen vor der Sonne.", "schützte", "geschützt", "gesundheit"),
    ("heilen", "شفا یافتن", "Die Wunde heilt langsam von allein.", "heilte", "geheilt", "gesundheit"),
    ("pflegen", "مراقبت کردن", "Sie pflegt ihren kranken Vater.", "pflegte", "gepflegt", "gesundheit"),
    ("trainieren", "تمرین کردن", "Er trainiert jeden Tag im Fitnessstudio.", "trainierte", "trainiert", "sport"),
    ("üben", "تمرین کردن", "Übe jeden Tag die Aussprache.", "übte", "geübt", "schule"),
    ("prägen", "حفظ کردن", "Ich präge mir die Vokabeln ein.", "prägte", "geprägt", "schule"),
    ("wiederholen", "تکرار کردن", "Wir wiederholen die Lektion von gestern.", "wiederholte", "wiederholt", "schule"),
    ("vergessen", "فراموش کردن", "Ich vergesse oft den Schlüssel.", "vergaß", "vergessen", "alltag"),
    ("erinnern", "به یاد آوردن", "Erinnere mich an den Termin!", "erinnerte", "erinnert", "alltag"),
    ("merken", "متوجه شدن", "Ich merke den Weg schnell.", "merkte", "gemerkt", "alltag"),
    ("denken", "فکر کردن", "Ich denke an meine Heimat.", "dachte", "gedacht", "alltag"),
    ("träumen", "رویا دیدن", "Das Kind träumt von einem Hund.", "träumte", "geträumt", "alltag"),
    ("hoffen", "امید داشتن", "Wir hoffen auf gutes Wetter.", "hoffte", "gehofft", "alltag"),
    ("fürchten", "ترسیدن", "Er fürchtet die Prüfung.", "fürchtete", "gefürchtet", "alltag"),
    ("sich freuen", "خوشحال بودن", "Ich freue mich auf den Urlaub.", "freute sich", "gefreut", "alltag"),
    ("sich wundern", "تعجب کردن", "Wunderst du dich über den Preis?", "wunderte sich", "gewundert", "alltag"),
    ("sich erinnern", "به یاد آوردن", "Ich erinnere mich an den Tag.", "erinnerte sich", "erinnert", "alltag"),
    ("sich beeilen", "عجله کردن", "Beeil dich, sonst kommen wir zu spät!", "beeilte sich", "beeilt", "alltag"),
    ("sich waschen", "شستن (خود)", "Wasch dich vor dem Essen.", "wusch sich", "gewaschen", "alltag"),
    ("sich entspannen", "آرامش یافتن", "Am Sonntag entspanne ich mich.", "entspannte sich", "entspannt", "freizeit"),
    ("sich treffen", "ملاقات کردن", "Wir treffen uns in der Stadt.", "traf sich", "getroffen", "freizeit"),
    ("sich verlieben", "عاشق شدن", "Er verliebt sich in seine Nachbarin.", "verliebte sich", "verliebt", "familie"),
    ("sich verabschieden", "خداحافظی کردن", "Wir verabschieden uns am Bahnhof.", "verabschiedete sich", "verabschiedet", "kommunikation"),
]

# ---------------------------------------------------------------------------
# NEUE NOMEN  (Plural explizit, da unregelmäßig)
# ---------------------------------------------------------------------------
NEW_NOUNS = [
    ("der Apfel", "der", "سیب", "Der Apfel schmeckt süß und frisch.", "die Äpfel", "essen"),
    ("die Banane", "die", "موز", "Ich esse jede Woche eine Banane.", "die Bananen", "essen"),
    ("das Brot", "das", "نان", "Das Brot ist noch warm vom Ofen.", "die Brote", "essen"),
    ("die Butter", "die", "کره", "Die Butter liegt im Kühlschrank.", "die Butter", "essen"),
    ("der Käse", "der", "پنیر", "Der Käse schmeckt würzig.", "die Käse", "essen"),
    ("das Ei", "das", "تخم‌مرغ", "Frühstückst du ein Ei?", "die Eier", "essen"),
    ("die Tomate", "die", "گوجه‌فرنگی", "Die Tomate ist rot und saftig.", "die Tomaten", "essen"),
    ("die Kartoffel", "die", "سیب‌زمینی", "Wir essen Kartoffeln mit Fleisch.", "die Kartoffeln", "essen"),
    ("die Zwiebel", "die", "پیاز", "Die Zwiebel macht mich weinen.", "die Zwiebeln", "essen"),
    ("die Karotte", "die", "هویج", "Die Karotte ist gesund für die Augen.", "die Karotten", "essen"),
    ("der Salat", "der", "سالاد", "Zum Mittagessen gibt es Salat.", "die Salate", "essen"),
    ("das Fleisch", "das", "گوشت", "Das Fleisch wird heute gebraten.", "die Fleischsorten", "essen"),
    ("der Fisch", "der", "ماهی", "Der Fisch kommt frisch vom Markt.", "die Fische", "essen"),
    ("der Reis", "der", "برنج", "Reis schmeckt gut zu Gemüse.", "die Reis", "essen"),
    ("die Suppe", "die", "سوپ", "Die Suppe ist noch sehr heiß.", "die Suppen", "essen"),
    ("der Tee", "der", "چای", "Trinkst du Tee mit Zucker?", "die Tees", "essen"),
    ("der Kaffee", "der", "قهوه", "Der Kaffee duftet sehr gut.", "die Kaffees", "essen"),
    ("das Wasser", "das", "آب", "Das Wasser ist kalt und klar.", "die Wasser", "essen"),
    ("der Saft", "der", "آبمیوه", "Der Orangensaft ist frisch gepresst.", "die Säfte", "essen"),
    ("das Bett", "das", "تخت", "Das Bett ist bequem und warm.", "die Betten", "wohnen"),
    ("der Tisch", "der", "میز", "Der Tisch steht in der Mitte.", "die Tische", "wohnen"),
    ("der Stuhl", "der", "صندلی", "Setz dich auf den Stuhl.", "die Stühle", "wohnen"),
    ("das Sofa", "das", "مبل", "Wir sitzen abends auf dem Sofa.", "die Sofas", "wohnen"),
    ("der Schrank", "der", "کمد", "Im Schrank hängen die Kleider.", "die Schränke", "wohnen"),
    ("das Regal", "das", "قفسه", "Das Regal ist voll mit Büchern.", "die Regale", "wohnen"),
    ("die Lampe", "die", "چراغ", "Die Lampe wirft warmes Licht.", "die Lampen", "wohnen"),
    ("der Spiegel", "der", "آینه", "Der Spiegel hängt im Flur.", "die Spiegel", "wohnen"),
    ("die Tür", "die", "در", "Mach bitte die Tür zu.", "die Türen", "wohnen"),
    ("das Fenster", "das", "پنجره", "Öffne das Fenster für frische Luft.", "die Fenster", "wohnen"),
    ("die Wand", "die", "دیوار", "Die Wand ist hell gestrichen.", "die Wände", "wohnen"),
    ("der Boden", "der", "کف / زمین", "Der Boden ist aus Holz.", "die Böden", "wohnen"),
    ("das Dach", "das", "سقف", "Das Dach schützt vor Regen.", "die Dächer", "wohnen"),
    ("der Garten", "der", "باغ", "Im Garten blühen die Rosen.", "die Gärten", "wohnen"),
    ("die Blume", "die", "گل", "Die Blume duftet im Zimmer.", "die Blumen", "natur"),
    ("der Baum", "der", "درخت", "Der Baum gibt im Sommer Schatten.", "die Bäume", "natur"),
    ("das Gras", "das", "چمن", "Das Gras ist nach dem Regen grün.", "die Gräser", "natur"),
    ("der Hund", "der", "سگ", "Der Hund bellt laut am Tor.", "die Hunde", "tiere"),
    ("die Katze", "die", "گربه", "Die Katze schläft auf dem Sofa.", "die Katzen", "tiere"),
    ("das Pferd", "das", "اسب", "Das Pferd läuft schnell über die Wiese.", "die Pferde", "tiere"),
    ("der Vogel", "der", "پرنده", "Der Vogel singt am Morgen.", "die Vögel", "tiere"),
    ("die Maus", "die", "موش", "Die Maus versteckt sich im Haus.", "die Mäuse", "tiere"),
    ("der Fisch", "der", "ماهی", "Der Fisch schwimmt im Aquarium.", "die Fische", "tiere"),
    ("die Kuh", "die", "گاو", "Die Kuh steht auf der Weide.", "die Kühe", "tiere"),
    ("das Schaf", "das", "گوسفند", "Das Schaf hat weiche Wolle.", "die Schafe", "tiere"),
    ("der Löwe", "der", "شیر", "Der Löwe ist ein starkes Tier.", "die Löwen", "tiere"),
    ("der Vater", "der", "پدر", "Mein Vater arbeitet als Lehrer.", "die Väter", "familie"),
    ("die Mutter", "die", "مادر", "Meine Mutter kocht gern.", "die Mütter", "familie"),
    ("der Sohn", "der", "پسر", "Der Sohn hilft im Garten.", "die Söhne", "familie"),
    ("die Tochter", "die", "دختر", "Die Tochter lernt fleißig.", "die Töchter", "familie"),
    ("der Bruder", "der", "برادر", "Mein Bruder wohnt in Berlin.", "die Brüder", "familie"),
    ("die Schwester", "die", "خواهر", "Meine Schwester ist Ärztin.", "die Schwestern", "familie"),
    ("der Opa", "der", "پدربزرگ", "Der Opa erzählt alte Geschichten.", "die Opas", "familie"),
    ("die Oma", "die", "مادربزرگ", "Die Oma backt Plätzchen.", "die Omas", "familie"),
    ("der Freund", "der", "دوست", "Mein Freund kommt aus Iran.", "die Freunde", "familie"),
    ("die Freundin", "die", "دوست‌دختر", "Die Freundin lernt mit mir.", "die Freundinnen", "familie"),
    ("das Kind", "das", "کودک", "Das Kind spielt im Park.", "die Kinder", "familie"),
    ("der Mann", "der", "مرد", "Der Mann liest die Zeitung.", "die Männer", "familie"),
    ("die Frau", "die", "زن", "Die Frau arbeitet im Büro.", "die Frauen", "familie"),
    ("das Baby", "das", "نوزاد", "Das Baby schläft im Kinderwagen.", "die Babys", "familie"),
    ("die Schule", "die", "مدرسه", "Die Schule beginnt um acht.", "die Schulen", "schule"),
    ("der Lehrer", "der", "معلم", "Der Lehrer erklärt die Aufgabe.", "die Lehrer", "schule"),
    ("die Lehrerin", "die", "معلم‌زن", "Die Lehrerin ist sehr geduldig.", "die Lehrerinnen", "schule"),
    ("der Schüler", "der", "دانش‌آموز", "Der Schüler schreibt einen Test.", "die Schüler", "schule"),
    ("die Schülerin", "die", "دانش‌آموز‌زن", "Die Schülerin liest ein Buch.", "die Schülerinnen", "schule"),
    ("das Buch", "das", "کتاب", "Das Buch ist spannend.", "die Bücher", "schule"),
    ("das Heft", "das", "دفتر", "Ich schreibe ins Heft.", "die Hefte", "schule"),
    ("der Stift", "der", "خودکار / مداد", "Der Stift schreibt nicht mehr.", "die Stifte", "schule"),
    ("die Tafel", "die", "تخته‌سیاه", "Der Lehrer schreibt an die Tafel.", "die Tafeln", "schule"),
    ("die Prüfung", "die", "امتحان", "Die Prüfung war schwer.", "die Prüfungen", "schule"),
    ("die Note", "die", "نمره", "Die Note steht im Zeugnis.", "die Noten", "schule"),
    ("die Sprache", "die", "زبان", "Deutsch ist eine schöne Sprache.", "die Sprachen", "schule"),
    ("das Wort", "das", "کلمه", "Das Wort bedeutet 'Haus'.", "die Wörter", "schule"),
    ("der Satz", "der", "جمله", "Der Satz ist grammatisch richtig.", "die Sätze", "schule"),
    ("die Frage", "die", "سوال", "Die Frage ist schwer zu beantworten.", "die Fragen", "schule"),
    ("die Antwort", "die", "جواب", "Die Antwort war korrekt.", "die Antworten", "schule"),
    ("die Straße", "die", "خیابان", "Die Straße ist voll von Autos.", "die Straßen", "verkehr"),
    ("die Brücke", "die", "پل", "Die Brücke führt über den Fluss.", "die Brücken", "verkehr"),
    ("der Bahnhof", "der", "ایستگاه‌قطار", "Der Bahnhof ist ganz in der Nähe.", "die Bahnhöfe", "verkehr"),
    ("der Zug", "der", "قطار", "Der Zug fährt um 9 Uhr ab.", "die Züge", "verkehr"),
    ("der Bus", "der", "اتوبوس", "Der Bus kommt pünktlich.", "die Busse", "verkehr"),
    ("das Auto", "das", "ماشین", "Das Auto ist schnell und neu.", "die Autos", "verkehr"),
    ("das Fahrrad", "das", "دوچرخه", "Das Fahrrad steht im Keller.", "die Fahrräder", "verkehr"),
    ("die Ampel", "die", "چراغ‌راهنمایی", "Die Ampel ist grün, wir gehen.", "die Ampeln", "verkehr"),
    ("das Ticket", "das", "بلیط", "Das Ticket gilt für heute.", "die Tickets", "verkehr"),
    ("die Reise", "die", "سفر", "Die Reise dauert drei Stunden.", "die Reisen", "reisen"),
    ("der Urlaub", "der", "تعطیلات", "Der Urlaub war wunderschön.", "die Urlaube", "reisen"),
    ("das Hotel", "das", "هتل", "Das Hotel liegt am Meer.", "die Hotels", "reisen"),
    ("die Koffer", "die", "چمدان", "Die Koffer sind schwer gepackt.", "die Koffer", "reisen"),
    ("die Tasche", "die", "کیف", "Die Tasche ist aus Leder.", "die Taschen", "alltag"),
    ("die Uhr", "die", "ساعت", "Die Uhr zeigt zehn vor zwölf.", "die Uhren", "alltag"),
    ("das Geld", "das", "پول", "Das Geld reicht für den Einkauf.", "die Gelder", "geld"),
    ("die Münze", "die", "سکه", "Die Münze fällt auf den Boden.", "die Münzen", "geld"),
    ("der Euro", "der", "یورو", "Ein Brot kostet zwei Euro.", "die Euro", "geld"),
    ("die Bank", "die", "بانک", "Die Bank öffnet um neun.", "die Banken", "geld"),
    ("der Arzt", "der", "دکتر / پزشک", "Der Arzt untersucht den Patienten.", "die Ärzte", "gesundheit"),
    ("die Ärztin", "die", "پزشک‌زن", "Die Ärztin verschreibt ein Medikament.", "die Ärztinnen", "gesundheit"),
    ("das Krankenhaus", "das", "بیمارستان", "Das Krankenhaus ist groß.", "die Krankenhäuser", "gesundheit"),
    ("die Medizin", "die", "دارو / پزشکی", "Die Medizin hilft gegen das Fieber.", "die Medizinen", "gesundheit"),
    ("die Pille", "die", "قرص", "Die Pille muss nach dem Essen eingenommen werden.", "die Pillen", "gesundheit"),
    ("der Schmerz", "der", "درد", "Der Schmerz im Knie wird besser.", "die Schmerzen", "gesundheit"),
    ("die Krankheit", "die", "بیماری", "Die Krankheit dauert eine Woche.", "die Krankheiten", "gesundheit"),
    ("die Gesundheit", "die", "سلامتی", "Die Gesundheit ist das wichtigste Gut.", "die Gesundheit", "gesundheit"),
    ("der Kopf", "der", "سر", "Der Kopf tut mir weh.", "die Köpfe", "korper"),
    ("die Hand", "die", "دست", "Die Hand ist warm.", "die Hände", "korper"),
    ("der Arm", "der", "بازو", "Der Arm ist gebrochen.", "die Arme", "korper"),
    ("das Bein", "das", "پا", "Das Bein tut beim Laufen weh.", "die Beine", "korper"),
    ("der Fuß", "der", "پا (کف)", "Der Fuß ist im Schuh eng.", "die Füße", "korper"),
    ("das Auge", "das", "چشم", "Das Auge ist braun.", "die Augen", "korper"),
    ("das Ohr", "das", "گوش", "Das Ohr hört gut.", "die Ohren", "korper"),
    ("der Mund", "der", "دهان", "Der Mund lächelt freundlich.", "die Münder", "korper"),
    ("die Nase", "die", "بینی", "Die Nase läuft bei Erkältung.", "die Nasen", "korper"),
    ("das Herz", "das", "قلب", "Das Herz schlägt schnell.", "die Herzen", "korper"),
    ("der Tag", "der", "روز", "Der Tag war lang und schön.", "die Tage", "zeit"),
    ("die Nacht", "die", "شب", "Die Nacht ist sternenklar.", "die Nächte", "zeit"),
    ("die Woche", "die", "هفته", "Die Woche hat sieben Tage.", "die Wochen", "zeit"),
    ("der Monat", "der", "ماه", "Der Monat März ist kurz.", "die Monate", "zeit"),
    ("das Jahr", "das", "سال", "Das Jahr geht schnell vorbei.", "die Jahre", "zeit"),
    ("die Stunde", "die", "ساعت (زمان)", "Die Stunde dauert sechzig Minuten.", "die Stunden", "zeit"),
    ("die Minute", "die", "دقیقه", "Eine Minute bitte, ich komme.", "die Minuten", "zeit"),
    ("der Morgen", "der", "صبح", "Der Morgen ist frisch und kühl.", "die Morgen", "zeit"),
    ("der Abend", "der", "عصر / شب", "Der Abend ist ruhig.", "die Abende", "zeit"),
    ("die Sonne", "die", "خورشید", "Die Sonne scheint am Himmel.", "die Sonnen", "wetter"),
    ("der Mond", "der", "ماه (قمر)", "Der Mond leuchtet in der Nacht.", "die Monde", "wetter"),
    ("der Regen", "der", "باران", "Der Regen fällt auf das Dach.", "die Regen", "wetter"),
    ("der Schnee", "der", "برف", "Der Schnee liegt weiß auf dem Boden.", "die Schnee", "wetter"),
    ("der Wind", "der", "باد", "Der Wind weht durch die Bäume.", "die Winde", "wetter"),
    ("das Wetter", "das", "هوا", "Das Wetter ist heute mild.", "die Wetter", "wetter"),
    ("die Hitze", "die", "گرما", "Die Hitze im Sommer ist stark.", "die Hitzen", "wetter"),
    ("die Kälte", "die", "سرما", "Die Kälte friert die Hände.", "die Kälten", "wetter"),
    ("das Feuer", "das", "آتش", "Das Feuer brennt im Kamin.", "die Feuer", "alltag"),
    ("das Wasser", "das", "آب", "Das Wasser kocht im Topf.", "die Wasser", "alltag"),
    ("die Erde", "die", "زمین", "Die Erde ist ein Planet.", "die Erden", "natur"),
    ("der Himmel", "der", "آسمان", "Der Himmel ist blau.", "die Himmel", "natur"),
    ("das Land", "das", "کشور / زمین", "Das Land ist friedlich und grün.", "die Länder", "alltag"),
    ("die Stadt", "die", "شهر", "Die Stadt ist groß und laut.", "die Städte", "alltag"),
    ("das Dorf", "das", "روستا", "Das Dorf liegt zwischen den Bergen.", "die Dörfer", "alltag"),
    ("die Welt", "die", "دنیا", "Die Welt ist groß und vielfältig.", "die Welten", "alltag"),
    ("der Markt", "der", "بازار", "Der Markt ist am Samstag offen.", "die Märkte", "einkaufen"),
    ("der Laden", "der", "مغازه", "Der Laden schließt um acht.", "die Läden", "einkaufen"),
    ("der Supermarkt", "der", "سوپرمارکت", "Der Supermarkt hat alles.", "die Supermärkte", "einkaufen"),
    ("die Bäckerei", "die", "نانوایی", "Die Bäckerei duftet nach Brot.", "die Bäckereien", "einkaufen"),
    ("die Apotheke", "die", "داروخانه", "Die Apotheke ist neben dem Arzt.", "die Apotheken", "gesundheit"),
    ("die Post", "die", "پست", "Die Post bringt den Brief.", "die Post", "alltag"),
    ("das Geschäft", "das", "فروشگاه", "Das Geschäft verkauft Kleider.", "die Geschäfte", "einkaufen"),
    ("die Arbeit", "die", "کار", "Die Arbeit macht mir Spaß.", "die Arbeiten", "beruf"),
    ("der Beruf", "der", "شغل", "Der Beruf des Vaters ist Lehrer.", "die Berufe", "beruf"),
    ("die Firma", "die", "شرکت", "Die Firma hat hundert Mitarbeiter.", "die Firmen", "beruf"),
    ("das Büro", "das", "اداره", "Das Büro ist im zweiten Stock.", "die Büros", "beruf"),
    ("der Chef", "der", "رئیس", "Der Chef plant die Sitzung.", "die Chefs", "beruf"),
    ("die Sekretärin", "die", "منشی", "Die Sekretärin organisiert den Termin.", "die Sekretärinnen", "beruf"),
    ("das Geld", "das", "دستمزد", "Das Gehalt wird jeden Monat überwiesen.", "die Gehälter", "beruf"),
    ("der Computer", "der", "کامپیوتر", "Der Computer ist neu und schnell.", "die Computer", "technik"),
    ("das Handy", "das", "گوشی", "Das Handy klingelt laut.", "die Handys", "technik"),
    ("das Internet", "das", "اینترنت", "Das Internet funktioniert nicht.", "die Internet", "technik"),
    ("die E-Mail", "die", "ایمیل", "Die E-Mail kommt eine Minute später.", "die E-Mails", "technik"),
    ("die Nachricht", "die", "پیام", "Die Nachricht erreicht ihn sofort.", "die Nachrichten", "kommunikation"),
    ("das Telefon", "das", "تلفن", "Das Telefon läutet im Flur.", "die Telefone", "kommunikation"),
    ("der Brief", "der", "نامه", "Der Brief kommt aus der Heimat.", "die Briefe", "kommunikation"),
    ("das Geschenk", "das", "هدیه", "Das Geschenk freut das Kind.", "die Geschenke", "fest"),
    ("die Kerze", "die", "شمع", "Die Kerze brennt auf dem Tisch.", "die Kerzen", "fest"),
    ("die Party", "die", "مهمانی", "Die Party beginnt um acht.", "die Partys", "fest"),
    ("der Geburtstag", "der", "تولد", "Der Geburtstag ist nächste Woche.", "die Geburtstage", "fest"),
    ("die Musik", "die", "موسیقی", "Die Musik ist laut und fröhlich.", "die Musiken", "kunst"),
    ("das Lied", "das", "آهنگ", "Das Lied gefällt mir sehr.", "die Lieder", "kunst"),
    ("die Farbe", "die", "رنگ", "Die Farbe der Wand ist blau.", "die Farben", "kunst"),
    ("das Bild", "das", "عکس / تصویر", "Das Bild hängt im Wohnzimmer.", "die Bilder", "kunst"),
    ("die Kunst", "die", "هنر", "Die Kunst zeigt das Leben.", "die Künste", "kunst"),
    ("der Sport", "der", "ورزش", "Der Sport hält den Körper fit.", "die Sportarten", "sport"),
    ("der Ball", "der", "توپ", "Der Ball rollt über den Rasen.", "die Bälle", "sport"),
    ("das Spiel", "das", "بازی", "Das Spiel macht den Kindern Spaß.", "die Spiele", "freizeit"),
    ("das Hobby", "das", "سرگرمی", "Mein Hobby ist Fotografie.", "die Hobbys", "freizeit"),
    ("die Freizeit", "die", "اوقات فراغت", "In der Freizeit lese ich Bücher.", "die Freizeit", "freizeit"),
    ("der Film", "der", "فیلم", "Der Film ist spannend und lang.", "die Filme", "freizeit"),
    ("das Theater", "das", "تئاتر", "Das Theaterstück war lustig.", "die Theater", "kunst"),
    ("die Bibliothek", "die", "کتابخانه", "Die Bibliothek ist leise.", "die Bibliotheken", "schule"),
    ("das Museum", "das", "موزه", "Das Museum zeigt alte Kunst.", "die Museen", "kunst"),
    ("der Park", "der", "پارک", "Der Park ist grün und sauber.", "die Parks", "freizeit"),
    ("der Platz", "der", "میدان / جا", "Der Platz vor dem Rathaus ist groß.", "die Plätze", "alltag"),
    ("die Gruppe", "die", "گروه", "Die Gruppe lernt zusammen.", "die Gruppen", "alltag"),
    ("die Seite", "die", "صفحه / طرف", "Die Seite des Buches ist voll.", "die Seiten", "alltag"),
    ("der Teil", "der", "بخش", "Der Teil der Aufgabe ist schwer.", "die Teile", "alltag"),
    ("das Ende", "das", "پایان", "Das Ende des Films war überraschend.", "die Enden", "alltag"),
    ("der Anfang", "der", "شروع", "Der Anfang ist immer schwer.", "die Anfänge", "alltag"),
    ("die Mitte", "die", "وسط", "In der Mitte steht ein Tisch.", "die Mitten", "alltag"),
    ("der Rand", "der", "لبه", "Der Rand des Tellers ist bunt.", "die Ränder", "alltag"),
    ("die Ecke", "die", "گوشه", "Die Ecke des Zimmers ist dunkel.", "die Ecken", "wohnen"),
    ("das Zimmer", "das", "اتاق", "Das Zimmer ist hell und warm.", "die Zimmer", "wohnen"),
    ("die Küche", "die", "آشپزخانه", "Die Küche ist sauber aufgeräumt.", "die Küchen", "wohnen"),
    ("das Bad", "das", "حمام", "Das Bad ist oben im Haus.", "die Bäder", "wohnen"),
    ("das Zentrum", "das", "مرکز", "Das Zentrum der Stadt ist belebt.", "die Zentren", "alltag"),
    ("der Norden", "der", "شمال", "Der Norden ist kalt im Winter.", "die Norden", "alltag"),
    ("der Süden", "der", "جنوب", "Der Süden ist sonnig und warm.", "die Süden", "alltag"),
    ("der Osten", "der", "شرق", "Der Osten liegt rechts der Karte.", "die Osten", "alltag"),
    ("der Westen", "der", "غرب", "Der Westen ist abends rot.", "die Westen", "alltag"),
    ("die Nummer", "die", "شماره", "Die Nummer ist besetzt.", "die Nummern", "alltag"),
    ("der Name", "der", "نام", "Der Name des Hundes ist Bello.", "die Namen", "alltag"),
    ("das Alter", "das", "سن", "Das Alter wird geschätzt.", "die Alter", "alltag"),
    ("die Größe", "die", "اندازه", "Die Größe der Schuhe passt.", "die Größen", "alltag"),
    ("die Form", "die", "شکل", "Die Form des Steins ist rund.", "die Formen", "alltag"),
    ("die Art", "die", "نوع", "Die Art des Autos ist neu.", "die Arten", "alltag"),
    ("der Zustand", "der", "وضعیت", "Der Zustand der Wohnung ist gut.", "die Zustände", "alltag"),
    ("der Wert", "der", "ارزش", "Der Wert des Rings ist hoch.", "die Werte", "alltag"),
    ("der Preis", "der", "قیمت", "Der Preis ist sehr hoch.", "die Preise", "geld"),
    ("die Hälfte", "die", "نصف", "Die Hälfte des Brotes ist weg.", "die Hälften", "alltag"),
    ("die Menge", "die", "مقدار", "Die Menge des Zuckers ist klein.", "die Mengen", "alltag"),
    ("die Liste", "die", "لیست", "Die Liste der Wörter ist lang.", "die Listen", "alltag"),
]

# ---------------------------------------------------------------------------
# NEUE ADJEKTIVE  (regulär berechnet; umgelautet explizit)
# ---------------------------------------------------------------------------
NEW_ADJ = [
    ("groß", "بزرگ", "Das Haus ist sehr groß.", "größer", "am größten"),
    ("klein", "کوچک", "Das Kind ist noch klein.", "kleiner", "am kleinsten"),
    ("lang", "دراز / طولانی", "Der Weg ist lang und mühsam.", "länger", "am längsten"),
    ("kurz", "کوتاه", "Die Antwort war kurz und klar.", "kürzer", "am kürzesten"),
    ("hoch", "بلند / بالا", "Der Turm ist sehr hoch.", "höher", "am höchsten"),
    ("niedrig", "پایین", "Der Preis ist niedrig.", "niedriger", "am niedrigsten"),
    ("breit", "پهن", "Die Straße ist breit.", "breiter", "am breitesten"),
    ("schmal", "باریک", "Der Pfad ist schmal.", "schmaler", "am schmalsten"),
    ("dick", "ضخیم", "Das Buch ist dick.", "dicker", "am dicksten"),
    ("dünn", "نازک", "Die Suppe ist zu dünn.", "dünner", "am dünnsten"),
    ("schwer", "سنگین", "Der Koffer ist schwer.", "schwerer", "am schwersten"),
    ("leicht", "سبک", "Die Tasche ist leicht.", "leichter", "am leichtesten"),
    ("schnell", "سریع", "Das Auto fährt schnell.", "schneller", "am schnellsten"),
    ("langsam", "آهسته", "Die Schnecke ist langsam.", "langsamer", "am langsamsten"),
    ("früh", "زود / اول", "Wir stehen früh auf.", "früher", "am frühesten"),
    ("spät", "دیر", "Er kommt heute spät.", "später", "am spätesten"),
    ("gut", "خوب", "Das Essen schmeckt gut.", "besser", "am besten"),
    ("schlecht", "بد", "Das Wetter ist schlecht.", "schlechter", "am schlechtesten"),
    ("teuer", "گران", "Das Hotel ist teuer.", "teurer", "am teuersten"),
    ("billig", "ارزان", "Die Karten sind billig.", "billiger", "am billigsten"),
    ("neu", "جدید", "Das Handy ist neu.", "neuer", "am neuesten"),
    ("alt", "قدیمی / پیر", "Das Haus ist alt.", "älter", "am ältesten"),
    ("jung", "جوان", "Die Frau ist jung.", "jünger", "am jüngsten"),
    ("warm", "گرم", "Die Suppe ist warm.", "wärmer", "am wärmsten"),
    ("kalt", "سرد", "Das Wasser ist kalt.", "kälter", "am kältesten"),
    ("heiß", "داغ", "Der Tee ist heiß.", "heißer", "am heißesten"),
    ("kühl", "خنک", "Der Abend ist kühl.", "kühler", "am kühlsten"),
    ("hell", "روشن", "Das Zimmer ist hell.", "heller", "am hellsten"),
    ("dunkel", "تاریک", "Die Nacht ist dunkel.", "dunkler", "am dunkelsten"),
    ("laut", "بلند", "Die Musik ist laut.", "lauter", "am lautesten"),
    ("leise", "آرام / بی‌صدا", "Sprich bitte leise.", "leiser", "am leisesten"),
    ("sauber", "تمیز", "Die Küche ist sauber.", "sauberer", "am saubersten"),
    ("schmutzig", "کثیف", "Die Hände sind schmutzig.", "schmutziger", "am schmutzigsten"),
    ("ordentlich", "مرتب", "Sei bitte ordentlich.", "ordentlicher", "am ordentlichsten"),
    ("sauber", "خالص", "Das Wasser ist sauber.", "sauberer", "am saubersten"),
    ("frisch", "تازه", "Das Brot ist frisch.", "frischer", "am frischesten"),
    ("trocken", "خشک", "Das Tuch ist trocken.", "trockener", "am trockensten"),
    ("nass", "خیس", "Der Regen macht alles nass.", "nasser", "am nassesten"),
    ("feucht", "مرطوب", "Die Erde ist feucht.", "feuchter", "am feuchtesten"),
    ("rot", "قرمز", "Der Apfel ist rot.", "roter", "am rotesten"),
    ("blau", "آبی", "Der Himmel ist blau.", "blauer", "am blauesten"),
    ("grün", "سبز", "Das Gras ist grün.", "grüner", "am grünsten"),
    ("gelb", "زرد", "Die Banane ist gelb.", "gelber", "am gelbesten"),
    ("schwarz", "سیاه", "Die Katze ist schwarz.", "schwarzer", "am schwärzesten"),
    ("weiß", "سفید", "Die Wand ist weiß.", "weißer", "am weißesten"),
    ("braun", "قهوه‌ای", "Der Hund ist braun.", "brauner", "am braunsten"),
    ("grau", "خاکستری", "Der Himmel ist grau.", "grauer", "am grausten"),
    ("bunt", "رنگارنگ", "Die Blumen sind bunt.", "bunter", "am buntesten"),
    ("hellblau", "آبی روشن", "Das Hemd ist hellblau.", "hellblauer", "am hellblauesten"),
    ("dunkelrot", "قرمز تیره", "Die Rose ist dunkelrot.", "dunkelroter", "am dunkelrotesten"),
    ("süß", "شیرین", "Der Zucker ist süß.", "süßer", "am süßesten"),
    ("sauer", "ترش", "Die Zitrone ist sauer.", "saurer", "am sauersten"),
    ("salzig", "شور", "Die Suppe ist salzig.", "salziger", "am salzigsten"),
    ("bitter", "تلخ", "Der Kaffee ist bitter.", "bitterer", "am bittersten"),
    ("scharf", "تند", "Das Curry ist scharf.", "schärfer", "am schärfsten"),
    ("mild", "ملایم", "Der Käse ist mild.", "milder", "am mildesten"),
    ("voll", "پر", "Der Korb ist voll.", "voller", "am vollsten"),
    ("leer", "خالی", "Das Glas ist leer.", "leerer", "am leersten"),
    ("stark", "قوی", "Der Mann ist stark.", "stärker", "am stärksten"),
    ("schwach", "ضعیف", "Der Strom ist schwach.", "schwächer", "am schwächsten"),
    ("fest", "محکم", "Der Knoten ist fest.", "fester", "am festesten"),
    ("weich", "نرم", "Das Kissen ist weich.", "weicher", "am weichsten"),
    ("hart", "سخت", "Der Stein ist hart.", "härter", "am härtesten"),
    ("glatt", "صاف", "Die Straße ist glatt.", "glatter", "am glattesten"),
    ("rau", "زبر", "Das Papier ist rau.", "rauer", "am rauesten"),
    ("eben", "هموار", "Das Feld ist eben.", "ebener", "am ebensten"),
    ("rund", "گرد", "Der Teller ist rund.", "runder", "am rundesten"),
    ("spitz", "نوک‌تیز", "Der Bleistift ist spitz.", "spitzer", "am spitzesten"),
    ("flach", "مسطح", "Das Land ist flach.", "flacher", "am flachsten"),
    ("tief", "عمیق", "Der See ist tief.", "tiefer", "am tiefsten"),
    ("steil", "تند (شیب)", "Der Berg ist steil.", "steiler", "am steilsten"),
    ("frei", "آزاد", "Ich habe heute frei.", "freier", "am freiesten"),
    ("fertig", "آماده", "Das Essen ist fertig.", "fertiger", "am fertigsten"),
    ("bereit", "آماده", "Ich bin bereit.", "bereiter", "am bereitesten"),
    ("müde", "خسته", "Das Kind ist müde.", "müder", "am müdesten"),
    ("wach", "بیدار", "Ich bin noch wach.", "wacher", "am wachsten"),
    ("krank", "بیمار", "Er ist heute krank.", "kranker", "am kranksten"),
    ("gesund", "سالم", "Das Essen ist gesund.", "gesünder", "am gesündesten"),
    ("tot", "مرده", "Der Baum ist tot.", "toter", "am totesten"),
    ("lebendig", "زنده", "Die Pflanze ist lebendig.", "lebendiger", "am lebendigsten"),
    ("klug", "باهوش", "Das Kind ist klug.", "klüger", "am klügsten"),
    ("dumm", "احمق", "Die Frage war dumm.", "dümmer", "am dümmsten"),
    ("schlau", "زیرک", "Der Fuchs ist schlau.", "schlauer", "am schlauesten"),
    ("fleißig", "سخت‌کوش", "Die Schülerin ist fleißig.", "fleißiger", "am fleißigsten"),
    ("faul", "تنبل", "Der Hund ist faul.", "fauler", "am faulsten"),
    ("mutig", "شجاع", "Der Junge ist mutig.", "mutiger", "am mutigsten"),
    ("feige", "ترسو", "Er ist zu feige.", "feiger", "am feigsten"),
    ("ehrlich", "صادق", "Sei immer ehrlich.", "ehrlicher", "am ehrlichsten"),
    ("höflich", "مودب", "Das Kind ist höflich.", "höflicher", "am höflichsten"),
    ("freundlich", "مهربان", "Die Nachbarin ist freundlich.", "freundlicher", "am freundlichsten"),
    ("böse", "بدجنس", "Der Hund sieht böse aus.", "böser", "am bösten"),
    ("nett", "مهربان", "Mein Lehrer ist nett.", "netter", "am nettesten"),
    ("lieb", "دوست‌داشتنی", "Das ist ein liebes Kind.", "lieber", "am liebsten"),
    ("stolz", "مغرور", "Er ist stolz auf seine Arbeit.", "stolzer", "am stolzesten"),
    ("traurig", "غمگین", "Sie ist heute traurig.", "trauriger", "am traurigsten"),
    ("glücklich", "خوشحال", "Wir sind sehr glücklich.", "glücklicher", "am glücklichsten"),
    ("zufrieden", "راضی", "Ich bin zufrieden mit dem Ergebnis.", "zufriedener", "am zufriedensten"),
    ("wichtig", "مهم", "Die Gesundheit ist wichtig.", "wichtiger", "am wichtigsten"),
    ("unwichtig", "بی‌اهمیت", "Das Detail ist unwichtig.", "unwichtiger", "am unwichtigsten"),
    ("interessant", "جالب", "Das Buch ist interessant.", "interessanter", "am interessantesten"),
    ("langweilig", "خسته‌کننده", "Der Film war langweilig.", "langweiliger", "am langweiligsten"),
    ("schön", "زیبا", "Die Blume ist schön.", "schöner", "am schönsten"),
    ("hässlich", "زشت", "Das alte Haus ist hässlich.", "hässlicher", "am hässlichsten"),
    ("komisch", "خنده‌دار", "Die Geschichte ist komisch.", "komischer", "am komischsten"),
    ("ernst", "جدی", "Das Gespräch ist ernst.", "ernster", "am ernstesten"),
    ("ruhig", "آرام", "Die Nacht ist ruhig.", "ruhiger", "am ruhigsten"),
    ("wild", "وحشی", "Das Pferd ist wild.", "wilder", "am wildesten"),
    ("zahm", "رام", "Der Hund ist zahm.", "zahmer", "am zahmsten"),
    ("sauber", "پاکیزه", "Die Wohnung ist sauber.", "sauberer", "am saubersten"),
    ("ordentlich", "تمیز", "Der Schreibtisch ist ordentlich.", "ordentlicher", "am ordentlichsten"),
    ("pünktlich", "سر وقت", "Er ist immer pünktlich.", "pünktlicher", "am pünktlichsten"),
    ("spät", "دیر", "Der Zug ist spät.", "später", "am spätesten"),
    ("richtig", "درست", "Die Antwort ist richtig.", "richtiger", "am richtigsten"),
    ("falsch", "غلط", "Die Rechnung ist falsch.", "falscher", "am falschesten"),
    ("echt", "واقعی", "Das Gold ist echt.", "echter", "am echtesten"),
    ("falsch", "جعلی", "Die Tasche ist falsch.", "falscher", "am falschesten"),
    ("sicher", "ایمن", "Das Haus ist sicher.", "sicherer", "am sichersten"),
    ("gefährlich", "خطرناک", "Die Straße ist gefährlich.", "gefährlicher", "am gefährlichsten"),
    ("möglich", "ممکن", "Das ist möglich.", "möglicher", "am möglichsten"),
    ("unmöglich", "غیرممکن", "Das ist unmöglich.", "unmöglicher", "am unmöglichsten"),
    ("notwendig", "ضروری", "Ein Pass ist notwendig.", "notwendiger", "am notwendigsten"),
    ("erlaubt", "مجاز", "Rauchen ist hier erlaubt.", "erlaubter", "am erlaubtesten"),
    ("verboten", "ممنوع", "Parken ist verboten.", "verbotener", "am verbotensten"),
    ("offen", "باز", "Die Tür ist offen.", "offener", "am offensten"),
    ("zu", "بسته", "Das Fenster ist zu.", "zuer", "am zuesten"),
    ("nah", "نزدیک", "Der Bahnhof ist nah.", "näher", "am nächsten"),
    ("fern", "دور", "Das Ziel ist fern.", "ferner", "am fernsten"),
    ("verschieden", "متفاوت", "Die Meinungen sind verschieden.", "verschiedener", "am verschiedensten"),
    ("gleich", "یکسان", "Beide Bücher sind gleich.", "gleicher", "am gleichen"),
    ("anders", "متفاوت", "Er ist ganz anders.", "anderser", "am andersten"),
    ("selten", "کمیاب", "Das Wetter ist selten so gut.", "seltener", "am seltensten"),
    ("häufig", "مکرر", "Er ruft häufig an.", "häufiger", "am häufigsten"),
    ("oft", "زیاد", "Wir treffen uns oft.", "öfter", "am oftsten"),
    ("manchmal", "گاهی", "Manchmal regnet es.", "manchmaler", "am manchmalsten"),
    ("immer", "همیشه", "Ich bin immer pünktlich.", "immer", "am immeren"),
    ("nie", "هرگز", "Er kommt nie zu spät.", "nie", "am niesten"),
    ("genug", "کافی", "Das Geld ist genug.", "genügender", "am genügendsten"),
    ("zu viel", "زیادی", "Das ist zu viel Arbeit.", "zu vieler", "am zu vielsten"),
    ("zu wenig", "خیلی کم", "Zeit ist zu wenig.", "zu weniger", "am zu wenigsten"),
]


def main():
    verben = load("verben.json")
    nomen = load("nomen.json")
    adj = load("adjektive.json")
    seen_v = {e.get("id") for e in verben}
    seen_n = {e.get("id") for e in nomen}
    seen_a = {e.get("id") for e in adj}

    add_v = mk_verb_add = 0
    for inf, fa, ex, pr, pa, top in NEW_VERBS:
        if inf in seen_v:
            continue
        verben.append(mk_verb(inf, fa, ex, pr, pa, top))
        seen_v.add(inf)
        add_v += 1

    add_n = 0
    for sing, art, fa, ex, pl, top in NEW_NOUNS:
        i = sing.lower()
        if i in seen_n:
            continue
        nomen.append(mk_noun(sing, art, fa, ex, pl, top))
        seen_n.add(i)
        add_n += 1

    add_a = 0
    for gr, fa, ex, k, s in NEW_ADJ:
        i = gr.lower()
        if i in seen_a:
            continue
        adj.append(mk_adj(gr, fa, ex, k, s, None))
        seen_a.add(i)
        add_a += 1

    save("verben.json", verben)
    save("nomen.json", nomen)
    save("adjektive.json", adj)

    with open(os.path.join(DATA, "_persian_review.json"), "w", encoding="utf-8") as f:
        json.dump(REVIEW, f, ensure_ascii=False, indent=2)

    print(f"Verben +{add_v} -> {len(verben)}")
    print(f"Nomen  +{add_n} -> {len(nomen)}")
    print(f"Adj    +{add_a} -> {len(adj)}")
    print(f"TOTAL  = {len(verben)+len(nomen)+len(adj)}")
    print(f"Review-Liste: {len(REVIEW)} Einträge in data/_persian_review.json")


if __name__ == "__main__":
    main()
