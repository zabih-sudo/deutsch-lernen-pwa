"use strict";

// LESSON_SIZE entfernt: Lektionen laden dynamisch ALLE passenden Wörter pro Kategorie.
const SCORE_KEY = "deutsch-lernen:scores";

const state = {
  entries: [],
  synonymGroups: [], // Kuratierte deutsche Synonymgruppen
  currentDetailId: null,
  currentLesson: null,
  returnView: "dictionary", // View, zu der der Zurück-Pfeil zurückkehrt
  searchFilter: "", // Aktueller Wörterbuch-Filter (für Scroll-Wiederherstellung)
  synonymFilter: "", // Aktueller Synonym-Filter
  scrollPositions: {}, // Store scroll position per view
};

function loadScores() {
  try {
    const data = JSON.parse(localStorage.getItem(SCORE_KEY) || "{}");
    // Altes Format {correct, total} -> neues Format {correctIds, wrongIds}
    for (const k of Object.keys(data)) {
      const v = data[k];
      if (v && typeof v.correct === "number" && !Array.isArray(v.correctIds)) {
        data[k] = { correctIds: [], wrongIds: [] };
      }
    }
    return data;
  } catch {
    return {};
  }
}
// Speichert pro Lektion die MENGEN der jemals richtig bzw. falsch beantworteten Wörter (distinkte IDs).
function recordAnswer(lessonTitle, wordId, isCorrect) {
  const scores = loadScores();
  const s = scores[lessonTitle] || { correctIds: [], wrongIds: [] };
  if (isCorrect) {
    if (!s.correctIds.includes(wordId)) s.correctIds.push(wordId);
  } else {
    if (!s.wrongIds.includes(wordId)) s.wrongIds.push(wordId);
  }
  scores[lessonTitle] = s;
  localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
}
// Liefert die ausgewerteten Zähler einer Lektion.
function lessonScore(title) {
  const s = loadScores()[title] || { correctIds: [], wrongIds: [] };
  return { correct: s.correctIds.length, wrong: s.wrongIds.length };
}
let scores = loadScores();

function displayWord(entry) {
  if (entry.wordType === "verb") return entry.verb.infinitiv;
  if (entry.wordType === "noun") return entry.noun.singular;
  if (entry.wordType === "adjective") return entry.adjective.grundform;
  return entry.id;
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

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  saveFavorites(favorites);
}

async function loadData() {
  const [verben, nomen, adjektive, synonyme] = await Promise.all(
    ["data/verben.json", "data/nomen.json", "data/adjektive.json", "data/synonyme.json"].map((url) =>
      fetch(url).then((r) => r.json()).catch(() => [])
    )
  );
  state.entries = [...verben, ...nomen, ...adjektive].sort((a, b) =>
    displayWord(a).localeCompare(displayWord(b), "de")
  );
  // Deutsche Synonymgruppen (kuratiert). Jede Gruppe: { thema, woerter: [...] }
  state.synonymGroups = Array.isArray(synonyme) ? synonyme : [];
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

  if (restoreScroll && state.scrollPositions[name] !== undefined) {
    // Warten, bis die View im DOM steht, dann exakt an die gespeicherte Position scrollen.
    // rAF + kleiner Timeout-Fallback fuer langsame Layouts (z. B. lange Buchstabenlisten).
    const y = state.scrollPositions[name];
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      setTimeout(() => window.scrollTo(0, y), 60);
    });
  } else {
    window.scrollTo(0, 0);
  }
}

function secondaryForm(entry) {
  if (entry.wordType === "verb" && entry.verb) {
    return { label: "Prät.", value: entry.verb.praeteritum };
  }
  if (entry.wordType === "noun" && entry.noun) {
    return { label: "Pl.", value: entry.noun.plural || "—" };
  }
  if (entry.wordType === "adjective" && entry.adjective) {
    return { label: "Komp.", value: entry.adjective.komparativ };
  }
  return null;
}

function renderEntryRow(entry) {
  const row = document.createElement("div");
  row.className = "entry-row";
  const form = secondaryForm(entry);
  const formHtml = form && form.value
    ? `<br><span class="entry-form"><span class="form-label">${form.label}</span> ${form.value}</span>`
    : "";
  row.innerHTML = `
    <span>
      <span class="word">${displayWord(entry)}</span>${formHtml}<br>
      <span class="persian">${entry.persian}</span>
    </span>
    <button class="fav-toggle" aria-label="Favorit" data-id="${entry.id}">
      ${favorites.has(entry.id) ? "♥" : "♡"}
    </button>
  `;
  row.querySelector(".word").parentElement.addEventListener("click", () => openDetail(entry.id));
  row.querySelector(".fav-toggle").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFavorite(entry.id);
    e.target.textContent = favorites.has(entry.id) ? "♥" : "♡";
  });
  return row;
}

function renderGroupedList(container, entries) {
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
    container.appendChild(renderEntryRow(entry));
  }
}

function renderDictionary(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const filtered = state.entries.filter((e) => {
    if (!q) return true;
    return displayWord(e).toLowerCase().includes(q) || e.persian.includes(filterText.trim());
  });
  renderGroupedList(document.getElementById("dictionary-list"), filtered);
}

function renderFavorites() {
  const entries = state.entries.filter((e) => favorites.has(e.id));
  const list = document.getElementById("favorites-list");
  const empty = document.getElementById("favorites-empty");
  renderGroupedList(list, entries);
  empty.hidden = entries.length > 0;
  list.hidden = entries.length === 0;
}

function formLabel(entry) {
  if (entry.wordType === "verb") {
    return [
      ["Präteritum", entry.verb.praeteritum],
      ["Partizip II", entry.verb.partizip2],
    ];
  }
  if (entry.wordType === "noun") {
    return [
      ["Artikel", entry.noun.artikel],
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

function openDetail(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  state.currentDetailId = id;
  // Merken, von welcher Liste aus geöffnet wurde, samt aktuellem Filter + Scroll.
  const active = document.querySelector(".view.active");
  state.returnView = active ? active.id.replace("view-", "") : "dictionary";
  if (state.returnView === "dictionary") state.searchFilter = document.getElementById("search").value;
  else if (state.returnView === "synonyms") state.synonymFilter = document.getElementById("synonym-search").value;
  const word = displayWord(entry);
  const forms = formLabel(entry)
    .map(([label, value]) => `<div><span class="label">${label}:</span> ${value}</div>`)
    .join("");

  document.getElementById("detail-content").innerHTML = `
    <div class="detail-card">
      <div class="detail-word">${word}</div>
      <div class="detail-persian">${entry.persian}</div>
      <div class="detail-forms">${forms}</div>
      <div class="detail-example">„${entry.example}"</div>
      <div class="detail-actions no-print">
        <button class="listen-btn" id="listen-de">🔊 Aussprache (Deutsch)</button>
        <button class="fav-toggle-detail" id="fav-detail">${favorites.has(id) ? "♥ Favorit" : "♡ Merken"}</button>
        <button class="print-btn" id="print-detail">🖨 Drucken / PDF</button>
      </div>
    </div>
  `;
  document.getElementById("listen-de").addEventListener("click", () => speak(word, "de-DE"));
  document.getElementById("print-detail").addEventListener("click", () => window.print());
  document.getElementById("fav-detail").addEventListener("click", (e) => {
    toggleFavorite(id);
    e.target.textContent = favorites.has(id) ? "♥ Favorit" : "♡ Merken";
  });
  switchView("detail");
}

// Zurück-Pfeil: kehrt zur ursprünglichen Liste (Wörterbuch/Suche/Favoriten/Synonyme) zurück
// und stellt deren Inhalt + Scroll-Position exakt wieder her.
function goBack() {
  const view = state.returnView || "dictionary";
  switchView(view, true);
  if (view === "dictionary") renderDictionary(state.searchFilter);
  else if (view === "favorites") renderFavorites();
  else if (view === "synonyms") renderSynonyms(state.synonymFilter);
  else if (view === "lessons") renderLessons();
}

// ---------- Lessons & Quiz ----------

function buildLessons() {
  const byTopic = {};
  const untagged = [];
  for (const e of state.entries) {
    if (e.topic) {
      (byTopic[e.topic] ||= []).push(e);
    } else {
      untagged.push(e);
    }
  }
  const lessons = [];
  // For each topic, create one lesson with ALL words (no starres Limit von 10)
  for (const [topic, entries] of Object.entries(byTopic)) {
    lessons.push({
      title: topic,
      entries: entries,
    });
  }
  // For untagged words, we still split them to keep quiz length manageable (e.g., 50 words)
  for (let i = 0; i < untagged.length; i += 50) {
    lessons.push({
      title: `Allgemein ${Math.floor(i / 50) + 1}`,
      entries: untagged.slice(i, i + 50),
    });
  }
  return lessons;
}

function renderLessons() {
  scores = loadScores(); // Refresh scores
  const lessons = buildLessons();
  const container = document.getElementById("lessons-overview");
  container.innerHTML = "";
  lessons.forEach((lesson) => {
    const total = lesson.entries.length;
    const { correct, wrong } = lessonScore(lesson.title);
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const isPerfect = total > 0 && wrong === 0 && correct === total;

    const card = document.createElement("div");
    card.className = "lesson-card";
    card.innerHTML = `
      <div class="lesson-header">
        <strong>${lesson.title}</strong>
        <button class="quiz-start-btn">Quiz starten</button>
      </div>
      <div class="lesson-stats">
        <span class="stat-total">${total} Wörter</span>
        ${correct > 0 || wrong > 0 ? `
          <span class="stat-correct">✓ ${correct} richtig</span>
          <span class="stat-wrong">✗ ${wrong} falsch</span>
        ` : `<span class="stat-pending">Noch nicht geübt</span>`}
        ${isPerfect ? `<span class="perfect-badge">✅ 100% Perfekt</span>` : ""}
      </div>
      <div class="lesson-progress" title="${correct} von ${total} richtig">
        <div class="lesson-progress-bar" style="width:${pct}%"></div>
      </div>
    `;
    card.querySelector(".quiz-start-btn").addEventListener("click", () => startQuiz(lesson));
    container.appendChild(card);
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

function startQuiz(lesson) {
  state.currentLesson = {
    title: lesson.title,
    questions: shuffle(lesson.entries),
    index: 0,
    correct: 0,
  };
  switchView("quiz");
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const q = state.currentLesson;
  const content = document.getElementById("quiz-content");
  if (q.index >= q.questions.length) {
    // Alle Antworten sind bereits pro Wort in recordAnswer() gespeichert.
    content.innerHTML = `
      <div class="quiz-result">
        <div class="score">${q.correct} / ${q.questions.length}</div>
        <p>richtig beantwortet 🎉</p>
        <button id="quiz-back">Zurück zu den Lektionen</button>
      </div>
    `;
    document.getElementById("quiz-back").addEventListener("click", () => {
      switchView("lessons");
      renderLessons();
    });
    return;
  }

  const entry = q.questions[q.index];
  const distractors = shuffle(state.entries.filter((e) => e.id !== entry.id)).slice(0, 3);
  const options = shuffle([entry, ...distractors]);

  content.innerHTML = `
    <div class="quiz-progress">Frage ${q.index + 1} / ${q.questions.length}</div>
    <div class="quiz-question">Was bedeutet <strong>${displayWord(entry)}</strong>?</div>
    <div class="quiz-options"></div>
  `;
  const optionsEl = content.querySelector(".quiz-options");
  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.textContent = opt.persian;
    btn.addEventListener("click", () => {
      const isCorrect = opt.id === entry.id;
      btn.classList.add(isCorrect ? "correct" : "wrong");
      if (isCorrect) q.correct++;
      // Pro Wort genau einmal zählen (richtig ODER falsch), über alle Durchläufe hinweg.
      recordAnswer(state.currentLesson.title, entry.id, isCorrect);
      optionsEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
      setTimeout(() => {
        q.index++;
        renderQuizQuestion();
      }, 700);
    });
    optionsEl.appendChild(btn);
  });
}

// ---------- Synonyms & Profile ----------

function findSynonymGroups(word) {
  const w = word.trim().toLowerCase();
  if (!w) return [];
  return state.synonymGroups.filter(g =>
    Array.isArray(g.woerter) && g.woerter.some(s => s.toLowerCase() === w)
  );
}

function entriesForWords(wordList) {
  const set = new Set(wordList.map(w => w.toLowerCase()));
  return state.entries.filter(e => set.has(displayWord(e).toLowerCase()));
}

function renderSynonyms(filterText = "") {
  const q = filterText.trim();
  const list = document.getElementById("synonym-list");
  list.innerHTML = "";

  if (!q) {
    list.innerHTML = '<p class="hint">Gib ein deutsches Wort ein, um Synonyme zu finden (z. B. „Auto", „schön", „gehen").</p>';
    return;
  }

  const groups = findSynonymGroups(q);

  const matches = state.entries.filter(e => displayWord(e).toLowerCase().includes(q.toLowerCase()));
  const persianMeanings = new Set(matches.map(m => m.persian).filter(p => p && p.trim() !== ""));
  const persianSynonyms = state.entries.filter(e =>
    persianMeanings.has(e.persian) &&
    e.persian.trim() !== "" &&
    !matches.some(m => m.id === e.id)
  );

  if (groups.length === 0 && persianSynonyms.length === 0) {
    list.innerHTML = '<p class="hint">Keine Synonyme gefunden. Das Wort ist (noch) in keiner Synonymgruppe und hat keine weitere persische Bedeutung.</p>';
    return;
  }

  groups.forEach(group => {
    const header = document.createElement("div");
    header.className = "letter-header";
    header.textContent = `Synonymgruppe „${group.thema}"`;
    list.appendChild(header);

    const groupEntries = entriesForWords(group.woerter);
    if (groupEntries.length === 0) {
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = `(Gruppe kuratiert, aber keine dieser Wortformen ist im Wörterbuch: ${group.woerter.join(", ")})`;
      list.appendChild(note);
    } else {
      groupEntries.forEach(e => list.appendChild(renderEntryRow(e)));
    }
  });

  if (persianSynonyms.length > 0) {
    const header = document.createElement("div");
    header.className = "letter-header";
    header.textContent = "Gleiche persische Bedeutung";
    list.appendChild(header);
    persianSynonyms.forEach(s => list.appendChild(renderEntryRow(s)));
  }
}

function renderProfile() {
  scores = loadScores();
  const stats = document.getElementById("profile-stats");
  const totalLessons = buildLessons().length;
  const completedLessons = Object.keys(scores).filter(k => {
    const s = scores[k];
    return s && (s.correctIds.length > 0 || s.wrongIds.length > 0);
  }).length;
  const perfectLessons = Object.entries(scores).filter(([_, s]) =>
    s && s.correctIds.length > 0 && s.wrongIds.length === 0
  ).length;

  let totalCorrect = 0, totalWrong = 0;
  Object.values(scores).forEach(s => {
    if (!s) return;
    totalCorrect += s.correctIds.length;
    totalWrong += s.wrongIds.length;
  });

  stats.innerHTML = `
    <div><strong>Lektionen begonnen:</strong> ${completedLessons} von ${totalLessons}</div>
    <div><strong>Perfekte Lektionen (100%):</strong> ${perfectLessons}</div>
    <div><strong>Gesamt richtig beantwortet:</strong> ${totalCorrect}</div>
    <div><strong>Gesamt falsch beantwortet:</strong> ${totalWrong}</div>
    <div style="margin-top: 15px; font-size: 13px; color: var(--text-muted);">
      Deine Daten werden lokal auf diesem Gerät gespeichert.
    </div>
  `;
}

// ---------- Init ----------

function initNav() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      switchView(view, true); // Restore scroll when switching via tabs
      if (view === "dictionary") renderDictionary(document.getElementById("search").value);
      if (view === "favorites") renderFavorites();
      if (view === "lessons") renderLessons();
      if (view === "synonyms") renderSynonyms(document.getElementById("synonym-search").value);
      if (view === "profile") renderProfile();
    });
  });
  document.getElementById("back-btn").addEventListener("click", () => goBack());
  document.getElementById("search").addEventListener("input", (e) => { state.searchFilter = e.target.value; renderDictionary(e.target.value); });
  document.getElementById("synonym-search").addEventListener("input", (e) => { state.synonymFilter = e.target.value; renderSynonyms(e.target.value); });
}

async function init() {
  await loadData();
  initNav();
  renderDictionary();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();
