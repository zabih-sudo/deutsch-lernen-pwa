"use strict";

const FAV_KEY = "deutsch-lernen:favorites";
// LESSON_SIZE entfernt: Grundwortschatz lädt dynamisch ALLE passenden Wörter pro Lektion.

const LESSON_SCORE_KEY = "deutsch-lernen:lessonScores";
// Pro Lektion: { correctIds: [...], wrongIds: [...] } — distinkte Wörter, kumuliert über alle Durchläufe.

const state = {
  entries: [],
  currentDetailId: null,
  currentLesson: null,
  returnView: "dictionary", // View, zu der der Zurück-Pfeil zurückkehrt
  searchFilter: "", // Aktueller Wörterbuch-Filter (für Scroll-Wiederherstellung)
  synonymFilter: "", // Aktueller Synonym-Filter
  scrollPositions: {}, // Gespeicherte Scroll-Position je View (A–Z)
};

function displayWord(entry) {
  if (entry.wordType === "verb") return entry.verb.infinitiv;
  if (entry.wordType === "noun") return entry.noun.singular;
  if (entry.wordType === "adjective") return entry.adjective.grundform;
  return entry.id;
}

// The one extra grammatical form worth memorizing at a glance per word type —
// Präteritum for verbs (the actual pain point), article+plural for nouns,
// comparative for adjectives.
const ARTIKEL_CLASS = { der: "artikel-der", die: "artikel-die", das: "artikel-das" };

function secondaryForm(entry) {
  if (entry.wordType === "verb") return entry.verb.praeteritum;
  if (entry.wordType === "noun") {
    const cls = ARTIKEL_CLASS[entry.noun.artikel] || "";
    return `<span class="${cls}">${entry.noun.artikel}</span> · ${entry.noun.plural || "–"}`;
  }
  if (entry.wordType === "adjective") return entry.adjective.komparativ;
  return "";
}

function loadFavorites() {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
  } catch {
    return new Set();
  }
}
function saveFavorites(set) {
  localStorage.setItem(FAV_KEY, JSON.stringify([...set]));
}
let favorites = loadFavorites();

// ---------- Gamification stats ----------

const STATS_KEY = "deutsch-lernen:stats";
function loadStats() {
  const defaults = { points: 0, mastery: {}, coins: 0, avatar: "user", unlocked: ["user", "leaf"], learningDays: [] };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STATS_KEY) || "{}") };
  } catch {
    return defaults;
  }
}
function saveStats() {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}
let stats = loadStats();

function updateCoinDisplays() {
  document.querySelectorAll("[data-coin-value]").forEach((value) => {
    value.textContent = masteredCount().toLocaleString("de-DE");
  });
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function recordLearningDay() {
  const today = todayStr();
  if (!Array.isArray(stats.learningDays)) stats.learningDays = [];
  if (!stats.learningDays.includes(today)) stats.learningDays.push(today);
}

function masteredCount() {
  return Object.values(stats.mastery).filter((n) => n >= 2).length;
}

function recordAnswer(entryId, correct) {
  recordLearningDay();
  if (correct) {
    stats.points += 10;
    stats.coins += 1;
    stats.mastery[entryId] = (stats.mastery[entryId] || 0) + 1;
  } else {
    stats.mastery[entryId] = 0;
  }
  saveStats();
  updateCoinDisplays();
  // Pro-Lektions-Statistik (richtig/falsch) — kumuliert über alle Durchläufe, pro Wort einmal.
  const title = state.currentLesson && state.currentLesson.title;
  if (title) {
    try {
      const ls = JSON.parse(localStorage.getItem(LESSON_SCORE_KEY) || "{}");
      const s = ls[title] || { correctIds: [], wrongIds: [] };
      if (correct) {
        if (!s.correctIds.includes(entryId)) s.correctIds.push(entryId);
      } else {
        if (!s.wrongIds.includes(entryId)) s.wrongIds.push(entryId);
      }
      ls[title] = s;
      localStorage.setItem(LESSON_SCORE_KEY, JSON.stringify(ls));
    } catch {}
  }
  renderProfile();
}

// Liefert richtig/falsch-Zähler einer Lektion (distinkte Wörter).
function lessonScore(title) {
  try {
    const ls = JSON.parse(localStorage.getItem(LESSON_SCORE_KEY) || "{}");
    const s = ls[title] || { correctIds: [], wrongIds: [] };
    return { correct: s.correctIds.length, wrong: s.wrongIds.length };
  } catch {
    return { correct: 0, wrong: 0 };
  }
}

let avatarPickerOpen = false;

function avatarTileHtml(avatar) {
  const unlocked = stats.unlocked.includes(avatar.id);
  const active = stats.avatar === avatar.id;
  return `
    <button class="avatar-tile${active ? " active" : ""}${unlocked ? "" : " locked"}" data-avatar="${avatar.id}" style="--tile-color:${avatar.color}">
      <span class="avatar-tile-icon">${avatar.icon}</span>
      ${unlocked ? "" : `<span class="avatar-tile-cost">${ICONS.coin}${avatar.cost}</span>`}
    </button>`;
}

function renderProfile() {
  const el = document.getElementById("profile-content");
  if (!el) return;
  const mastered = masteredCount();
  const total = state.entries.length;
  const pct = total ? Math.round((mastered / total) * 100) : 0;
  const avatar = currentAvatar();
  const level = Math.floor(stats.points / 100) + 1;
  const levelEnd = level * 100;
  const levelXp = stats.points - ((level - 1) * 100);
  const levelPct = Math.min(100, levelXp);
  const levelFillPct = levelPct * 0.78;
  el.innerHTML = `
    <div class="profile-avatar-header">
      <button class="profile-avatar" id="profile-avatar-btn" style="--tile-color:${avatar.color}">${avatar.icon}</button>
      <div class="profile-level-widget" aria-label="Level ${level}: ${levelXp} von 100 Punkten">
        <img src="assets/ui/level-progress-frame.png" alt="" aria-hidden="true">
        <strong class="profile-level-number">${level}</strong>
        <span class="profile-level-fill" style="width:${levelFillPct}%"></span>
        <span class="profile-level-xp">${stats.points} / ${levelEnd}</span>
      </div>
    </div>
    <div class="avatar-picker" id="avatar-picker" ${avatarPickerOpen ? "" : "hidden"}>
      ${AVATAR_OPTIONS.map(avatarTileHtml).join("")}
    </div>
    <div class="profile-stats-grid profile-stats-grid-4">
      <div class="profile-stat-card" style="--tile-color:#E2A63B">
        <span class="profile-stat-icon">${ICONS.star}</span>
        <div class="profile-stat-value">${stats.points}</div>
        <div class="profile-stat-label">Punkte</div>
      </div>
      <div class="profile-stat-card" style="--tile-color:#1C8C93">
        <span class="profile-stat-icon">${ICONS.coin}</span>
        <div class="profile-stat-value">${stats.coins}</div>
        <div class="profile-stat-label">Münzen</div>
      </div>
      <div class="profile-stat-card" style="--tile-color:#C05B41">
        <span class="profile-stat-icon">${ICONS.flame}</span>
        <div class="profile-stat-value">${stats.learningDays.length}</div>
        <div class="profile-stat-label">Lerntage</div>
      </div>
      <div class="profile-stat-card" style="--tile-color:#8B6BA8">
        <span class="profile-stat-icon">${ICONS.award}</span>
        <div class="profile-stat-value">${mastered}</div>
        <div class="profile-stat-label">Gemeistert</div>
      </div>
    </div>
    <div class="profile-progress-card">
      <div class="profile-progress-header">
        <span>Gesamtfortschritt</span>
        <span>${mastered} / ${total} Wörter</span>
      </div>
      <div class="profile-progress-track"><div class="profile-progress-fill" style="width:${pct}%"></div></div>
    </div>
    <button class="profile-row-card" id="profile-favorites" type="button">
      <span class="profile-row-icon">${heartIcon(true)}</span>
      <span class="profile-row-label">Favoriten</span>
      <span class="profile-row-value">${favorites.size}</span>
      <span class="profile-row-chevron" aria-hidden="true">›</span>
    </button>
  `;
  document.getElementById("profile-avatar-btn").addEventListener("click", () => {
    avatarPickerOpen = !avatarPickerOpen;
    renderProfile();
  });
  document.getElementById("profile-favorites").addEventListener("click", () => {
    switchView("favorites");
    renderFavorites();
  });
  el.querySelectorAll(".avatar-tile").forEach((tile) => {
    tile.addEventListener("click", () => {
      const id = tile.dataset.avatar;
      const option = AVATAR_OPTIONS.find((a) => a.id === id);
      if (stats.unlocked.includes(id)) {
        stats.avatar = id;
      } else if (stats.coins >= option.cost) {
        stats.coins -= option.cost;
        stats.unlocked.push(id);
        stats.avatar = id;
      } else {
        return;
      }
      saveStats();
      updateCoinDisplays();
      renderProfile();
    });
  });
}

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  saveFavorites(favorites);
}

let irregularPraesens = {};

async function loadData() {
  const [verben, nomen, adjektive, praesens] = await Promise.all(
    ["data/verben.json", "data/nomen.json", "data/adjektive.json", "data/verben_praesens_irregular.json"].map((url) =>
      fetch(url).then((r) => r.json()).catch(() => (url.includes("irregular") ? {} : []))
    )
  );
  irregularPraesens = praesens;
  state.entries = [...verben, ...nomen, ...adjektive].sort((a, b) =>
    displayWord(a).localeCompare(displayWord(b), "de")
  );
}

// ---------- Präsens conjugation ----------

function weakEndings(stem) {
  const endsTD = /[td]$/.test(stem);
  const endsSibilant = /[sßzx]$/.test(stem);
  return {
    ich: stem + "e",
    du: endsTD ? stem + "est" : endsSibilant ? stem + "t" : stem + "st",
    er: endsTD ? stem + "et" : stem + "t",
    wir: stem + "en",
    ihr: endsTD ? stem + "et" : stem + "t",
    sie: stem + "en",
  };
}

function conjugatePraesens(entry) {
  const inf = entry.verb.infinitiv;
  const irregular = irregularPraesens[inf];
  if (irregular && Object.keys(irregular).length === 6) return irregular;

  const parts = entry.verb.praeteritum.trim().split(/\s+/);
  const prefix = parts.length === 2 && inf.startsWith(parts[1]) ? parts[1] : null;
  const baseInf = prefix ? inf.slice(prefix.length) : inf;
  const baseStem = baseInf.endsWith("en") ? baseInf.slice(0, -2) : baseInf.slice(0, -1);

  const forms = weakEndings(baseStem);
  if (prefix) {
    for (const k of Object.keys(forms)) forms[k] += ` ${prefix}`;
  }
  if (irregular) {
    if (irregular.ich) forms.ich = irregular.ich;
    forms.du = irregular.du;
    forms.er = irregular.er;
  }
  return forms;
}

function speak(text, lang) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  window.speechSynthesis.speak(utter);
}

// ---------- Views ----------

function switchView(name, restoreScroll = false) {
  const activeView = document.querySelector(".view.active");
  if (activeView) {
    const viewId = activeView.id.replace("view-", "");
    state.scrollPositions[viewId] = window.scrollY;
  }
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${name}`).classList.add("active");
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  const tabBtn = document.querySelector(`.tab-btn[data-view="${name}"]`);
  if (tabBtn) tabBtn.classList.add("active");
  // Header-Suchzeile: eine einzige Suchleiste fuer Woerterbuch/Definitionen/Synonyme,
  // Placeholder + Wert wechseln je nach aktiver View.
  const dictRow = document.getElementById("search-row-dictionary");
  const searchInput = document.getElementById("search");
  const showSearch = name === "dictionary" || name === "definitions" || name === "synonyms";
  if (dictRow) dictRow.style.display = showSearch ? "" : "none";
  if (searchInput && showSearch) {
    searchInput.placeholder = name === "synonyms" ? "Synonym suchen (Deutsch) …" : "Wort suchen (Deutsch oder Farsi) …";
    searchInput.value = name === "synonyms" ? state.synonymFilter : state.searchFilter;
  }
  document.getElementById("bottom-nav").style.display = name === "quiz" ? "none" : "";
  if (name !== "dictionary" && name !== "favorites" && name !== "definitions" && name !== "synonyms") hideSpine();
  positionSpine();

  if (restoreScroll && state.scrollPositions[name] !== undefined) {
    // Erst nach dem Render scrollen, damit die Liste im DOM steht (rAF + Timeout-Fallback).
    const y = state.scrollPositions[name];
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      setTimeout(() => window.scrollTo(0, y), 80);
    });
  } else {
    window.scrollTo(0, 0);
  }
}

function renderEntryRow(entry) {
  const row = document.createElement("div");
  row.className = "entry-row";
  row.innerHTML = `
    <span>
      <span class="word">${displayWord(entry)}</span><br>
      <span class="secondary-form">${secondaryForm(entry)}</span><br>
      <span class="persian">${entry.persian || ""}</span>
    </span>
    <span class="row-actions">
      <button class="listen-toggle" aria-label="Anhören" data-id="${entry.id}">${ICONS.volume2}</button>
      <button class="fav-toggle" aria-label="Favorit" data-id="${entry.id}">
        ${heartIcon(favorites.has(entry.id))}
      </button>
    </span>
  `;
  row.addEventListener("click", () => openDetail(entry.id));
  row.querySelector(".listen-toggle").addEventListener("click", (e) => {
    e.stopPropagation();
    speak(displayWord(entry), "de-DE");
  });
  row.querySelector(".fav-toggle").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFavorite(entry.id);
    e.currentTarget.innerHTML = heartIcon(favorites.has(entry.id));
  });
  return row;
}

function renderGroupedList(container, entries, rowRenderer = renderEntryRow) {
  container.innerHTML = "";
  if (!entries.length) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "Keine Treffer.";
    container.appendChild(p);
    return;
  }
  let lastLetter = null;
  for (const entry of entries) {
    const letter = displayWord(entry)[0].toUpperCase();
    if (letter !== lastLetter) {
      const h = document.createElement("div");
      h.className = "letter-header";
      h.textContent = letter;
      container.appendChild(h);
      lastLetter = letter;
    }
    container.appendChild(rowRenderer(entry));
  }
}

let artikelFilter = "";

function matchesArtikelFilter(e) {
  if (!artikelFilter) return true;
  return e.wordType === "noun" && e.noun.artikel === artikelFilter;
}

function renderDictionary(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const filtered = state.entries.filter((e) => {
    if (!matchesArtikelFilter(e)) return false;
    if (!q) return true;
    const fa = e.persian || "";
    return displayWord(e).toLowerCase().includes(q) || fa.toLowerCase().includes(filterText.trim().toLowerCase());
  });
  if (q) sortExactFirst(filtered, q);
  const container = document.getElementById("dictionary-list");
  renderGroupedList(container, filtered);
  renderSpine(container);
}

// Exakter Treffer (exakt == Suchbegriff) steht an Position 1,
// alle weiteren Treffer danach alphabetisch (de-LOCALE).
function sortExactFirst(arr, q) {
  arr.sort((a, b) => {
    const aw = displayWord(a).toLowerCase();
    const bw = displayWord(b).toLowerCase();
    const ae = aw === q ? 0 : 1;
    const be = bw === q ? 0 : 1;
    if (ae !== be) return ae - be;
    return aw.localeCompare(bw, "de");
  });
}

function renderDefinitionCard(entry) {
  const word = displayWord(entry);
  const card = document.createElement("div");
  card.className = "definition-card";
  card.innerHTML = `
    <div class="definition-card-word">${word}</div>
    <div class="definition-card-text">${entry.definition}</div>
    <div class="definition-card-example">„${entry.example}"</div>
    <div class="definition-card-footer">
      <span class="row-actions">
        <button class="listen-toggle" aria-label="Anhören" data-id="${entry.id}">${ICONS.volume2}</button>
        <button class="fav-toggle" aria-label="Favorit" data-id="${entry.id}">${heartIcon(favorites.has(entry.id))}</button>
      </span>
    </div>
  `;
  card.querySelector(".listen-toggle").addEventListener("click", () => {
    speak(`${word}. ${entry.definition} ${entry.example}`, "de-DE");
  });
  card.querySelector(".fav-toggle").addEventListener("click", (e) => {
    toggleFavorite(entry.id);
    e.currentTarget.innerHTML = heartIcon(favorites.has(entry.id));
  });
  return card;
}

function renderDefinitionsList(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const withDef = state.entries.filter((e) => e.definition);
  const filtered = withDef.filter((e) => {
    if (!matchesArtikelFilter(e)) return false;
    if (!q) return true;
    return displayWord(e).toLowerCase().includes(q);
  });
  if (q) sortExactFirst(filtered, q);
  const container = document.getElementById("definitions-list");
  renderGroupedList(container, filtered, renderDefinitionCard);
  renderSpine(container);
}

function renderFavorites() {
  const entries = state.entries.filter((e) => favorites.has(e.id));
  const list = document.getElementById("favorites-list");
  const empty = document.getElementById("favorites-empty");
  renderGroupedList(list, entries);
  empty.hidden = entries.length > 0;
  list.hidden = entries.length === 0;
  renderSpine(list);
}

// ---------- A-Z spine ----------

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
let spineContainer = null;
let letterObserver = null;

function setCurrentLetter(letter) {
  document.querySelectorAll("#az-spine .az-letter").forEach((btn) => {
    btn.classList.toggle("current", btn.dataset.letter === letter);
  });
}

function renderSpine(container) {
  spineContainer = container;
  const available = new Set([...container.querySelectorAll(".letter-header")].map((h) => h.textContent));
  const spine = document.getElementById("az-spine");
  spine.innerHTML = ALPHABET.map((letter) => {
    const active = available.has(letter);
    return `<button class="az-letter${active ? "" : " disabled"}" data-letter="${letter}" ${active ? "" : "disabled"} tabindex="${active ? "0" : "-1"}">${letter}</button>`;
  }).join("");
  spine.hidden = false;
  setupLetterObserver(container);
  updateCurrentLetter();
}

function hideSpine() {
  document.getElementById("az-spine").hidden = true;
  spineContainer = null;
  if (letterObserver) {
    letterObserver.disconnect();
    letterObserver = null;
  }
}

function jumpToLetter(letter, smooth = true) {
  if (!spineContainer) return;
  const target = [...spineContainer.querySelectorAll(".letter-header")].find((h) => h.textContent === letter);
  if (!target) return;
  // scrollIntoView({block:"start"}) richtet sich nach dem Scroll-Container, nicht
  // nach dem fixen App-Header — der Letter-Header landet hinter dem Header, und
  // der naechste Eintrag erscheint faelschlich als erster sichtbarer Treffer.
  // Deshalb hier die Ziel-Position manuell um die Headerhoehe versetzen (gleicher
  // Offset wie updateCurrentLetter() fuer die "aktive Linie" verwendet).
  const headerH = document.querySelector(".app-header").getBoundingClientRect().height;
  const targetTop = target.getBoundingClientRect().top + window.scrollY - headerH - 4;
  window.scrollTo({ top: Math.max(0, targetTop), behavior: smooth ? "smooth" : "auto" });
}

// Setzt den aktiven Buchstaben in der A-Z-Leiste auf den, der gerade
// unter dem fixen App-Header im Sichtfeld steht.
function updateCurrentLetter() {
  if (!spineContainer || document.getElementById("az-spine").hidden) return;
  const headerH = document.querySelector(".app-header").getBoundingClientRect().height;
  let current = null;
  for (const h of spineContainer.querySelectorAll(".letter-header")) {
    if (h.getBoundingClientRect().top <= headerH + 4) current = h.textContent;
    else break;
  }
  if (current) setCurrentLetter(current);
}

// IntersectionObserver: erkennt flackerfrei, welcher Letter-Header die
// "aktive Linie" direkt unter dem fixen Header kreuzt - auch waehrend
// und nach einem Smooth-Scroll.
function setupLetterObserver(container) {
  if (letterObserver) letterObserver.disconnect();
  const headerH = document.querySelector(".app-header").getBoundingClientRect().height;
  // Aktiver Streifen: direkt unter dem Header bis 70% der Viewport-Hoehe.
  letterObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .map((e) => e.target)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      if (visible.length) setCurrentLetter(visible[0].textContent);
      else updateCurrentLetter();
    },
    { rootMargin: `-${headerH + 4}px 0px -70% 0px`, threshold: 0 }
  );
  container.querySelectorAll(".letter-header").forEach((h) => letterObserver.observe(h));
}

function showBubble(letter, y) {
  const bubble = document.getElementById("az-bubble");
  bubble.textContent = letter;
  bubble.style.top = `${y}px`;
  bubble.hidden = false;
}
function hideBubble() {
  document.getElementById("az-bubble").hidden = true;
}

function positionSpine() {
  const header = document.querySelector(".app-header");
  document.documentElement.style.setProperty("--header-h", `${header.getBoundingClientRect().height}px`);
  const bottomNav = document.getElementById("bottom-nav");
  if (bottomNav) {
    document.documentElement.style.setProperty("--bottomnav-h", `${bottomNav.getBoundingClientRect().height}px`);
  }
}

function buttonFromPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const btn = el && el.closest(".az-letter");
  return btn && !btn.disabled ? btn : null;
}

function initSpine() {
  const spine = document.getElementById("az-spine");
  let dragging = false;
  let raf = null;
  let lastLetter = null;
  let touchingBtn = null;

  const setTouching = (btn) => {
    if (btn === touchingBtn) return;
    if (touchingBtn) touchingBtn.classList.remove("touching");
    touchingBtn = btn;
    if (touchingBtn) touchingBtn.classList.add("touching");
  };

  // Sofort ausgefuehrt (kein rAF) fuer den ersten Touch/Klick: ein rAF-verzoegerter
  // Sprung kann von stop()'s cancelAnimationFrame() gekillt werden, wenn mouseup vor
  // dem naechsten Frame kommt (bei einem normalen schnellen Klick der Normalfall) -
  // dann passiert scheinbar gar nichts.
  const jumpNow = (x, y) => {
    const btn = buttonFromPoint(x, y);
    setTouching(btn);
    if (!btn) return;
    const letter = btn.dataset.letter;
    showBubble(letter, y);
    lastLetter = letter;
    setCurrentLetter(letter);
    jumpToLetter(letter);
  };

  // rAF-gedrosselt fuers fortlaufende Drag-Scrubbing (viele Events pro Sekunde).
  const move = (x, y) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      const btn = buttonFromPoint(x, y);
      setTouching(btn);
      if (!btn) return;
      const letter = btn.dataset.letter;
      showBubble(letter, y);
      if (letter !== lastLetter) {
        lastLetter = letter;
        jumpToLetter(letter);
      }
    });
  };

  const stop = () => {
    dragging = false;
    lastLetter = null;
    setTouching(null);
    if (raf) {
      cancelAnimationFrame(raf);
      raf = null;
    }
    hideBubble();
  };

  spine.addEventListener("touchstart", (e) => {
    dragging = true;
    const t = e.touches[0];
    jumpNow(t.clientX, t.clientY);
  }, { passive: true });
  spine.addEventListener("touchmove", (e) => {
    if (!dragging) return;
    const t = e.touches[0];
    move(t.clientX, t.clientY);
  }, { passive: true });
  spine.addEventListener("touchend", stop);

  spine.addEventListener("mousedown", (e) => {
    dragging = true;
    jumpNow(e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    move(e.clientX, e.clientY);
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    stop();
  });

  spine.addEventListener("click", (e) => {
    const btn = e.target.closest(".az-letter");
    if (btn && !btn.disabled) {
      // Der vorausgehende mousedown hat bereits ueber move()/jumpToLetter
      // gescrollt (fuer Drag-Scrubbing gebraucht). Hier nur noch die
      // Markierung nachziehen, sonst startet ein zweiter jumpToLetter()
      // mitten in der laufenden Smooth-Scroll-Animation des ersten und
      // die Zielposition wird verfaelscht.
      setCurrentLetter(btn.dataset.letter);
    }
  });

  window.addEventListener("resize", positionSpine);

  let scrollRaf = null;
  window.addEventListener("scroll", () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = null;
      updateCurrentLetter();
    });
  }, { passive: true });
}

function formLabel(entry) {
  if (entry.wordType === "verb") {
    return [
      ["Präteritum", entry.verb.praeteritum],
      ["Partizip II", entry.verb.partizip2],
    ];
  }
  if (entry.wordType === "noun") {
    const cls = ARTIKEL_CLASS[entry.noun.artikel] || "";
    return [
      ["Artikel", `<span class="${cls}">${entry.noun.artikel}</span>`],
      ["Plural", entry.noun.plural || "—"],
    ];
  }
  if (entry.wordType === "adjective") {
    return [
      ["Komparativ", entry.adjective.komparativ],
      ["Superlativ", entry.adjective.superlativ],
    ];
  }
  return [];
}

function conjugationCardHtml(entry) {
  if (entry.wordType !== "verb") return "";
  const p = conjugatePraesens(entry);
  const rows = [
    ["ich", p.ich], ["du", p.du], ["er/sie/es", p.er],
    ["wir", p.wir], ["ihr", p.ihr], ["sie", p.sie],
  ];
  return `
    <div class="detail-card conjugation-card">
      <div class="conjugation-title">Präsens</div>
      <div class="conjugation-grid">
        ${rows.map(([pronoun, form]) => `<div class="conjugation-pronoun">${pronoun}</div><div class="conjugation-form">${form}</div>`).join("")}
      </div>
    </div>`;
}

function openDetail(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  state.currentDetailId = id;
  // Merken, von welcher Liste aus geöffnet wurde, samt aktuellem Filter + Scroll.
  const active = document.querySelector(".view.active");
  state.returnView = active ? active.id.replace("view-", "") : "dictionary";
  if (state.returnView === "dictionary") state.searchFilter = document.getElementById("search").value;
  else if (state.returnView === "definitions") state.searchFilter = document.getElementById("search").value;
  else if (state.returnView === "synonyms") state.synonymFilter = document.getElementById("search").value;
  const word = displayWord(entry);
  const forms = formLabel(entry)
    .map(([label, value]) => `<div><span class="label">${label}:</span> ${value}</div>`)
    .join("");
  const definitionHtml = entry.definition
    ? `<div class="detail-definition"><span class="label">Definition</span>${entry.definition}</div>`
    : "";

  document.getElementById("detail-content").innerHTML = `
    <div class="detail-card">
      <div class="detail-word">${word}</div>
      <div class="detail-persian">${entry.persian || ""}</div>
      <div class="detail-forms">${forms}</div>
      ${definitionHtml}
      <div class="detail-example">„${entry.example}"</div>
      <div class="detail-actions no-print">
        <button class="listen-btn" id="listen-de"><span class="btn-icon">${ICONS.volume2}</span>Aussprache</button>
        <button class="fav-toggle-detail" id="fav-detail"><span class="btn-icon">${heartIcon(favorites.has(id))}</span>${favorites.has(id) ? "Favorit" : "Merken"}</button>
        <button class="print-btn" id="print-detail"><span class="btn-icon">${ICONS.printer}</span>Drucken</button>
      </div>
    </div>
    ${conjugationCardHtml(entry)}
  `;
  document.getElementById("listen-de").addEventListener("click", () => speak(word, "de-DE"));
  document.getElementById("print-detail").addEventListener("click", () => window.print());
  document.getElementById("fav-detail").addEventListener("click", (e) => {
    toggleFavorite(id);
    e.currentTarget.innerHTML = `<span class="btn-icon">${heartIcon(favorites.has(id))}</span>${favorites.has(id) ? "Favorit" : "Merken"}`;
  });
  switchView("detail");
}

// Zurück-Pfeil: kehrt zur ursprünglichen Liste (Wörterbuch/Suche/Definitionen/Favoriten/Synonyme)
// zurück und stellt deren Inhalt + Scroll-Position exakt wieder her.
function goBack() {
  const view = state.returnView || "dictionary";
  switchView(view, true);
  if (view === "dictionary") renderDictionary(state.searchFilter);
  else if (view === "favorites") renderFavorites();
  else if (view === "definitions") renderDefinitionsList(state.searchFilter);
  else if (view === "synonyms") renderSynonyms(state.synonymFilter);
  else if (view === "lessons") renderLessons();
}

// ---------- Synonyms ----------

function renderSynonyms(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const list = document.getElementById("synonym-list");
  list.innerHTML = "";

  // Ohne Suchbegriff: alle Woerter mit hinterlegten Synonymen, A-Z sortiert.
  // Mit Suchbegriff: strikt Woerterbuch-Treffer (Wort enthaelt die Eingabe).
  const source = (q
    ? state.entries.filter((e) => displayWord(e).toLowerCase().includes(q))
    : state.entries.filter((e) => Array.isArray(e.synonyms) && e.synonyms.length > 0)
  ).filter(matchesArtikelFilter);

  if (q) sortExactFirst(source, q);
  else source.sort((a, b) => displayWord(a).localeCompare(displayWord(b), "de"));

  if (!source.length) {
    list.innerHTML = q
      ? '<p class="hint">Kein Wort im Wörterbuch gefunden, das auf „' + filterText.trim() + '” passt.</p>'
      : '<p class="hint">Keine Synonyme hinterlegt.</p>';
    hideSpine();
    return;
  }

  let lastLetter = null;
  source.forEach((entry) => {
    const letter = displayWord(entry)[0].toUpperCase();
    if (letter !== lastLetter) {
      const h = document.createElement("div");
      h.className = "letter-header";
      h.textContent = letter;
      list.appendChild(h);
      lastLetter = letter;
    }
    list.appendChild(renderEntryRow(entry));

    // Echte Synonyme aus dem Wörterbuch-Datensatz (keine externen/KI-Daten)
    const syns = entry.synonyms || [];
    if (syns.length > 0) {
      const note = document.createElement("p");
      note.className = "hint";
      note.style.marginTop = "2px";
      note.textContent = "Synonyme: " + syns.join(", ");
      list.appendChild(note);
      syns.forEach((syn) => {
        const synEntries = state.entries.filter((e) => displayWord(e).toLowerCase() === syn.toLowerCase());
        synEntries.forEach((se) => list.appendChild(renderEntryRow(se)));
      });
    } else if (q) {
      const note = document.createElement("p");
      note.className = "hint";
      note.style.marginTop = "2px";
      note.textContent = "Keine Synonyme im Wörterbuch hinterlegt.";
      list.appendChild(note);
    }
  });
  renderSpine(list);
}

const ICONS = {
  leaf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`,
  cap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>`,
  plane: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/></svg>`,
  briefcase: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>`,
  chart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21v-6"/><path d="M12 21V3"/><path d="M19 21V9"/></svg>`,
  house: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>`,
  people: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/></svg>`,
  stack: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/></svg>`,
  bookOpen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v16"/><path d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"/></svg>`,
  crosshair: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
  volume2: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/></svg>`,
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/></svg>`,
  printer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  bookMarked: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v8l3-3 3 3V2"/><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/></svg>`,
  lightbulb: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`,
  arrowRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  skipForward: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/></svg>`,
  checkCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  xCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`,
  x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  filter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.744 17.736a6 6 0 1 1-7.48-7.48"/><path d="M15 6h1v4"/><path d="m6.134 14.768.866-.5 2 3.464"/><circle cx="16" cy="8" r="6"/></svg>`,
};

function heartIcon(filled) {
  return `<svg viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS.heart.replace(/<svg[^>]*>|<\/svg>/g, "")}</svg>`;
}

const AVATAR_OPTIONS = [
  { id: "user", icon: ICONS.user, color: "#1C8C93", cost: 0 },
  { id: "leaf", icon: ICONS.leaf, color: "#6B9B6E", cost: 0 },
  { id: "star", icon: ICONS.star, color: "#E2A63B", cost: 10 },
  { id: "flame", icon: ICONS.flame, color: "#C05B41", cost: 15 },
  { id: "award", icon: ICONS.award, color: "#8B6BA8", cost: 20 },
  { id: "plane", icon: ICONS.plane, color: "#3D7FB0", cost: 20 },
  { id: "gear", icon: ICONS.gear, color: "#5B6B73", cost: 25 },
  { id: "house", icon: ICONS.house, color: "#D16B7A", cost: 25 },
];

function currentAvatar() {
  return AVATAR_OPTIONS.find((a) => a.id === stats.avatar) || AVATAR_OPTIONS[0];
}

const TOPIC_META = {
  umwelt: { label: "Umwelt", color: "#6B9B6E", icon: ICONS.leaf },
  bildung: { label: "Bildung", color: "#1C8C93", icon: ICONS.cap },
  reisen: { label: "Reisen", color: "#3D7FB0", icon: ICONS.plane },
  technik: { label: "Technik", color: "#5B6B73", icon: ICONS.gear },
  arbeit: { label: "Arbeit", color: "#E2A63B", icon: ICONS.briefcase },
  wirtschaft: { label: "Wirtschaft", color: "#B8862E", icon: ICONS.chart },
  wohnen: { label: "Wohnen", color: "#C05B41", icon: ICONS.house },
  gesundheit: { label: "Gesundheit", color: "#D16B7A", icon: ICONS.heart },
  gesellschaft: { label: "Gesellschaft", color: "#8B6BA8", icon: ICONS.people },
};
const GRUNDWORTSCHATZ_META = { label: "Grundwortschatz", color: "#7A7066", icon: ICONS.stack };

function topicCounts() {
  const counts = {};
  let untagged = 0;
  for (const e of state.entries) {
    if (e.topic) counts[e.topic] = (counts[e.topic] || 0) + 1;
    else untagged++;
  }
  return { counts, untagged };
}

function entriesInScope(key) {
  return key === "__grundwortschatz"
    ? state.entries.filter((e) => !e.topic)
    : state.entries.filter((e) => e.topic === key);
}

function masteredInScope(key) {
  const entries = entriesInScope(key);
  return entries.filter((e) => (stats.mastery[e.id] || 0) >= 2).length;
}

function tileHtml(key, meta, count) {
  const mastered = masteredInScope(key);
  const pct = count ? Math.round((mastered / count) * 100) : 0;
  const entries = entriesInScope(key);
  const hasDefQuiz = definitionCount(entries) >= 4;
  const actions = key === "__grundwortschatz"
    ? `<button class="topic-quiz-action topic-open-action" data-topic="${key}" data-mode="open">Lektionen öffnen</button>`
    : `<button class="topic-quiz-action" data-topic="${key}" data-mode="translate">Wörter-Quiz</button>
       ${hasDefQuiz ? `<button class="topic-quiz-action topic-quiz-action-alt" data-topic="${key}" data-mode="definition">Definitions-Quiz</button>` : ""}`;
  return `
    <article class="topic-tile" data-topic="${key}" style="--tile-color:${meta.color}">
      <span class="topic-icon">${meta.icon}</span>
      <span class="topic-label">${meta.label}</span>
      <span class="topic-count">${mastered}/${count} Wörter</span>
      <span class="topic-progress-track"><span class="topic-progress-fill" style="width:${pct}%"></span></span>
      <span class="topic-quiz-actions">${actions}</span>
    </article>`;
}

function renderLessons() {
  const { counts, untagged } = topicCounts();
  const container = document.getElementById("lessons-overview");
  const tiles = Object.entries(TOPIC_META)
    .map(([key, meta]) => tileHtml(key, meta, counts[key] || 0))
    .join("");
  container.innerHTML = `<div class="topics-grid">${tiles}${tileHtml("__grundwortschatz", GRUNDWORTSCHATZ_META, untagged)}</div>`;
  container.querySelectorAll(".topic-quiz-action").forEach((btn) => {
    btn.addEventListener("click", () => {
      const topic = btn.dataset.topic;
      if (btn.dataset.mode === "open") {
        renderGrundwortschatzList();
        return;
      }
      const meta = TOPIC_META[topic];
      startQuiz({ title: meta.label, entries: entriesInScope(topic) }, btn.dataset.mode);
    });
  });
}

function renderTopicPreview(topicKey) {
  const meta = TOPIC_META[topicKey];
  const entries = state.entries.filter((e) => e.topic === topicKey);
  const hasDefQuiz = definitionCount(entries) >= 4;
  const sc = lessonScore(meta.label);
  const isPerfect = entries.length > 0 && sc.correct === entries.length && sc.wrong === 0;
  const container = document.getElementById("lessons-overview");
  container.innerHTML = `
    <button class="lessons-back no-print" id="lessons-back">← Themen</button>
    <div class="topic-preview">
      <span class="topic-icon topic-icon-lg" style="--tile-color:${meta.color}">${meta.icon}</span>
      <div class="topic-preview-label">${meta.label}</div>
      <div class="topic-preview-count">${entries.length} Wörter</div>
      <div class="lesson-stat-row">
        ${sc.correct > 0 || sc.wrong > 0 ? `
          <span class="stat-correct">✓ ${sc.correct} richtig</span>
          <span class="stat-wrong">✗ ${sc.wrong} falsch</span>
        ` : `<span class="stat-pending">Noch nicht geübt</span>`}
      </div>
      ${isPerfect ? `<div class="perfect-badge">✅ 100% Perfekt</div>` : ""}
      <button class="quiz-start-btn" id="topic-quiz-start">Quiz starten</button>
      ${hasDefQuiz ? `<button class="quiz-start-btn quiz-start-btn-alt" id="topic-def-quiz-start"><span class="btn-icon">${ICONS.bookOpen}</span>Definitions-Quiz</button>` : ""}
    </div>`;
  document.getElementById("lessons-back").addEventListener("click", renderLessons);
  document.getElementById("topic-quiz-start").addEventListener("click", () => {
    startQuiz({ title: meta.label, entries });
  });
  if (hasDefQuiz) {
    document.getElementById("topic-def-quiz-start").addEventListener("click", () => {
      startQuiz({ title: meta.label, entries }, "definition");
    });
  }
}

function renderGrundwortschatzList() {
  const untagged = state.entries.filter((e) => !e.topic);
  // Dynamisch ALLE Wörter (kein starres LIMIT) — eine Lektion pro vollem Durchlauf.
  const lessons = [];
  for (let i = 0; i < untagged.length; i += 100) {
    lessons.push({
      title: `Grundwortschatz ${Math.floor(i / 100) + 1}`,
      entries: untagged.slice(i, i + 100),
    });
  }
  const container = document.getElementById("lessons-overview");
  container.innerHTML = `<button class="lessons-back no-print" id="lessons-back">← Themen</button><div id="grundwortschatz-list"></div>`;
  document.getElementById("lessons-back").addEventListener("click", renderLessons);
  const list = document.getElementById("grundwortschatz-list");
  lessons.forEach((lesson) => {
    const sc = lessonScore(lesson.title);
    const isPerfect = lesson.entries.length > 0 && sc.correct === lesson.entries.length && sc.wrong === 0;
    const card = document.createElement("div");
    card.className = "lesson-card";
    card.innerHTML = `<span>${lesson.title} — ${lesson.entries.length} Wörter</span>
      <div class="lesson-stat-row">
        ${sc.correct > 0 || sc.wrong > 0 ? `<span class="stat-correct">✓ ${sc.correct} richtig</span><span class="stat-wrong">✗ ${sc.wrong} falsch</span>` : `<span class="stat-pending">Noch nicht geübt</span>`}
      </div>
      ${isPerfect ? `<div class="perfect-badge">✅ 100% Perfekt</div>` : ""}`;
    const btnGroup = document.createElement("span");
    btnGroup.className = "lesson-card-actions";
    const btn = document.createElement("button");
    btn.textContent = "Quiz starten";
    btn.addEventListener("click", () => startQuiz(lesson));
    btnGroup.appendChild(btn);
    if (definitionCount(lesson.entries) >= 4) {
      const defBtn = document.createElement("button");
      defBtn.className = "quiz-start-btn-alt";
      defBtn.innerHTML = `<span class="btn-icon">${ICONS.bookOpen}</span>Definitionen`;
      defBtn.addEventListener("click", () => startQuiz(lesson, "definition"));
      btnGroup.appendChild(defBtn);
    }
    card.appendChild(btnGroup);
    list.appendChild(card);
  });
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function definitionCount(entries) {
  return entries.filter((e) => e.definition).length;
}

function startQuiz(lesson, mode = "translate") {
  const pool = mode === "definition" ? lesson.entries.filter((e) => e.definition) : lesson.entries;
  state.currentLesson = {
    questions: shuffle(pool),
    index: 0,
    correct: 0,
    mode,
    unlockedExplanations: new Set(),
  };
  switchView("quiz");
  renderQuizQuestion();
}

function resultMessage(ratio) {
  if (ratio === 1) return "Perfekt getroffen.";
  if (ratio >= 0.7) return "Stark — die sitzen bald alle.";
  if (ratio >= 0.4) return "Guter Start, ein zweiter Durchlauf festigt's.";
  return "Erste Runde zählt auch — nochmal drüber hilft.";
}

function renderQuizQuestion() {
  const q = state.currentLesson;
  const content = document.getElementById("quiz-content");
  if (q.index >= q.questions.length) {
    const ratio = q.correct / q.questions.length;
    content.innerHTML = `
      <div class="quiz-bg"></div>
      <button class="quiz-close-btn no-print" id="quiz-close" aria-label="Quiz verlassen">${ICONS.x}</button>
      <div class="quiz-result">
        <div class="score">${q.correct} / ${q.questions.length}</div>
        <p class="score-label">${resultMessage(ratio)}</p>
        <button id="quiz-back">Zurück zu den Lektionen</button>
      </div>
    `;
    const backToLessons = () => {
      switchView("lessons");
      renderLessons();
    };
    document.getElementById("quiz-back").addEventListener("click", backToLessons);
    document.getElementById("quiz-close").addEventListener("click", backToLessons);
    return;
  }

  const entry = q.questions[q.index];
  const distractors = shuffle(state.entries.filter((e) => e.id !== entry.id)).slice(0, 3);
  const options = shuffle([entry, ...distractors]);
  const progressPct = Math.round((q.index / q.questions.length) * 100);
  const isDefMode = q.mode === "definition";
  const promptWord = entry.wordType === "noun" ? `${entry.noun.artikel} ${entry.noun.singular}` : displayWord(entry);
  const questionHtml = isDefMode
    ? `<div class="quiz-question quiz-def-question">„${entry.definition}"</div><div class="quiz-question-sub">Welche Bedeutung passt zu dieser Definition?</div>`
    : `<div class="quiz-question">${promptWord}</div>`;
  const explanation = entry.definition || entry.example || "";
  const explanationUnlocked = q.unlockedExplanations.has(entry.id);

  content.innerHTML = `
    <div class="quiz-bg"></div>
    <button class="quiz-close-btn no-print" id="quiz-close" aria-label="Quiz verlassen">${ICONS.x}</button>
    <div class="quiz-card">
      <div class="quiz-progress-track"><div class="quiz-progress-fill" style="width:${progressPct}%"></div></div>
      <div class="quiz-progress-label">Frage ${q.index + 1} von ${q.questions.length}</div>
      <div class="quiz-icon-badge">${ICONS.bookOpen}</div>
      ${questionHtml}
      <div class="quiz-options"></div>
      <div class="quiz-feedback" id="quiz-feedback" hidden></div>
    </div>
    <aside class="quiz-explain-drawer${explanationUnlocked ? " open" : ""}" id="quiz-explain-drawer" aria-live="polite">
      <div class="quiz-explain-drawer-head">
        <span>${ICONS.lightbulb}<strong>Erklärung</strong></span>
        <button id="quiz-explain-close" aria-label="Erklärung schließen">${ICONS.x}</button>
      </div>
      <p>${explanation}</p>
    </aside>
    <div class="quiz-cost-modal" id="quiz-cost-modal" aria-hidden="true">
      <div class="quiz-cost-backdrop"></div>
      <div class="quiz-cost-card" role="dialog" aria-modal="true" aria-labelledby="quiz-cost-title">
        <div class="quiz-cost-icon">${ICONS.lightbulb}</div>
        <h3 id="quiz-cost-title">Erklärung freischalten?</h3>
        <p>Ein kleiner Hinweis für diese Frage kostet <strong>5 Münzen</strong>.</p>
        <div class="quiz-cost-balance">${ICONS.coin}<span>Dein Guthaben: <strong id="quiz-cost-balance-value">${stats.coins}</strong></span></div>
        <p class="quiz-cost-short" id="quiz-cost-short" ${stats.coins >= 5 ? "hidden" : ""}>Dir fehlen noch ${Math.max(0, 5 - stats.coins)} Münzen.</p>
        <div class="quiz-cost-actions">
          <button class="quiz-cost-cancel" id="quiz-cost-cancel">Nicht jetzt</button>
          <button class="quiz-cost-confirm" id="quiz-cost-confirm" ${stats.coins < 5 ? "disabled" : ""}>${ICONS.coin}5 ausgeben</button>
        </div>
      </div>
    </div>
    <div class="quiz-actionbar">
      <button id="quiz-explain" class="quiz-action-btn quiz-action-ghost" ${explanation ? "" : "disabled"}>${ICONS.lightbulb}<span>Erklärung</span></button>
      <button id="quiz-next" class="quiz-action-btn quiz-action-primary" disabled><span>Weiter</span>${ICONS.arrowRight}</button>
      <button id="quiz-skip" class="quiz-action-btn quiz-action-ghost">${ICONS.skipForward}<span>Überspringen</span></button>
    </div>
  `;

  const optionsEl = content.querySelector(".quiz-options");
  const nextBtn = document.getElementById("quiz-next");
  let answered = false;
  let advanced = false;

  function goNext() {
    if (advanced) return;
    advanced = true;
    q.index++;
    renderQuizQuestion();
  }

  function showFeedback(isCorrect) {
    const fb = document.getElementById("quiz-feedback");
    fb.hidden = false;
    fb.className = `quiz-feedback ${isCorrect ? "quiz-feedback-correct" : "quiz-feedback-wrong"}`;
    fb.innerHTML = isCorrect
      ? `<span class="quiz-feedback-icon">${ICONS.checkCircle}</span><span class="quiz-feedback-text"><span class="quiz-feedback-title">Richtig!</span><span class="quiz-feedback-sub">Weiter so.</span></span><span class="quiz-feedback-points">${ICONS.star}+10</span>`
      : `<span class="quiz-feedback-icon">${ICONS.xCircle}</span><span class="quiz-feedback-text"><span class="quiz-feedback-title">Nicht ganz.</span><span class="quiz-feedback-sub">Die richtige Antwort ist markiert.</span></span>`;
  }

  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.className = "quiz-option-row";
    btn.innerHTML = `<span class="quiz-radio-dot"></span><span class="quiz-option-text">${opt.persian}</span>`;
    btn.addEventListener("click", () => {
      if (answered) return;
      answered = true;
      const isCorrect = opt.id === entry.id;
      btn.classList.add(isCorrect ? "correct" : "wrong");
      recordAnswer(entry.id, isCorrect);
      if (isCorrect) q.correct++;
      else optionsEl.querySelectorAll(".quiz-option-row")[options.indexOf(entry)]?.classList.add("correct");
      optionsEl.querySelectorAll(".quiz-option-row").forEach((b) => (b.disabled = true));
      showFeedback(isCorrect);
      nextBtn.disabled = false;
      // Bei richtiger Antwort automatisch weiter — bei falscher Antwort bleibt es
      // manuell, damit Zeit bleibt, die markierte richtige Antwort zu sehen.
      if (isCorrect) setTimeout(goNext, 900);
    });
    optionsEl.appendChild(btn);
  });

  nextBtn.addEventListener("click", goNext);
  document.getElementById("quiz-skip").addEventListener("click", goNext);
  document.getElementById("quiz-close").addEventListener("click", () => {
    switchView("lessons");
    renderLessons();
  });
  const drawer = document.getElementById("quiz-explain-drawer");
  const modal = document.getElementById("quiz-cost-modal");
  const confirmCost = document.getElementById("quiz-cost-confirm");
  const updateCostModal = () => {
    document.getElementById("quiz-cost-balance-value").textContent = stats.coins;
    const short = document.getElementById("quiz-cost-short");
    short.hidden = stats.coins >= 5;
    short.textContent = `Dir fehlen noch ${Math.max(0, 5 - stats.coins)} Münzen.`;
    confirmCost.disabled = stats.coins < 5;
  };
  const openDrawer = () => drawer.classList.add("open");
  const closeModal = () => {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  };
  document.getElementById("quiz-explain").addEventListener("click", () => {
    if (q.unlockedExplanations.has(entry.id)) {
      drawer.classList.toggle("open");
      return;
    }
    updateCostModal();
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  });
  document.getElementById("quiz-explain-close").addEventListener("click", () => drawer.classList.remove("open"));
  document.getElementById("quiz-cost-cancel").addEventListener("click", closeModal);
  modal.querySelector(".quiz-cost-backdrop").addEventListener("click", closeModal);
  confirmCost.addEventListener("click", () => {
    if (stats.coins < 5 || q.unlockedExplanations.has(entry.id)) return;
    stats.coins -= 5;
    q.unlockedExplanations.add(entry.id);
    saveStats();
    updateCoinDisplays();
    document.querySelector("#quiz-explain span").textContent = "Erklärung";
    closeModal();
    openDrawer();
  });
}

// ---------- Init ----------

function initNav() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      switchView(view);
      if (view === "dictionary") renderDictionary(document.getElementById("search").value);
      if (view === "favorites") renderFavorites();
      if (view === "lessons") renderLessons();
      if (view === "profile") renderProfile();
      if (view === "definitions") renderDefinitionsList(document.getElementById("search").value);
      if (view === "synonyms") renderSynonyms(document.getElementById("search").value);
    });
  });
  document.getElementById("back-btn").addEventListener("click", () => goBack());
  document.getElementById("favorites-back").addEventListener("click", () => {
    switchView("profile");
    renderProfile();
  });
  document.getElementById("search").addEventListener("input", (e) => {
    const active = document.querySelector(".view.active")?.id;
    if (active === "view-definitions") renderDefinitionsList(e.target.value);
    else if (active === "view-synonyms") {
      state.synonymFilter = e.target.value;
      renderSynonyms(e.target.value);
    } else renderDictionary(e.target.value);
  });

  const iconFor = { dictionary: ICONS.bookOpen, lessons: ICONS.crosshair, favorites: ICONS.heart, profile: ICONS.user, definitions: ICONS.bookMarked, synonyms: ICONS.stack };
  document.querySelectorAll(".bottom-nav .tab-icon").forEach((span) => {
    const view = span.closest(".tab-btn").dataset.view;
    span.innerHTML = iconFor[view] || "";
  });

  const filterBtn = document.getElementById("artikel-filter-btn");
  const filterMenu = document.getElementById("artikel-filter-menu");
  filterBtn.innerHTML = ICONS.filter;
  filterBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    filterMenu.hidden = !filterMenu.hidden;
  });
  filterMenu.querySelectorAll("button").forEach((opt) => {
    opt.addEventListener("click", () => {
      artikelFilter = opt.dataset.artikel;
      filterMenu.hidden = true;
      filterBtn.classList.toggle("active", !!artikelFilter);
      const active = document.querySelector(".view.active")?.id;
      if (active === "view-definitions") renderDefinitionsList(document.getElementById("search").value);
      else if (active === "view-synonyms") renderSynonyms(document.getElementById("search").value);
      else renderDictionary(document.getElementById("search").value);
    });
  });
  document.addEventListener("click", () => {
    filterMenu.hidden = true;
  });
}

async function init() {
  await loadData();
  updateCoinDisplays();
  initNav();
  initSpine();
  positionSpine();
  renderProfile();
  renderDictionary();

  const isLocalDev = ["localhost", "127.0.0.1"].includes(location.hostname);
  if ("serviceWorker" in navigator && !isLocalDev) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();
