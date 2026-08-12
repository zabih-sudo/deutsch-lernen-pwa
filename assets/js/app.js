"use strict";

const FAV_KEY = "deutsch-lernen:favorites";
const LESSON_SIZE = 12;

const state = {
  entries: [],
  currentDetailId: null,
  currentLesson: null,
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
function secondaryForm(entry) {
  if (entry.wordType === "verb") return entry.verb.praeteritum;
  if (entry.wordType === "noun") return `${entry.noun.artikel} · ${entry.noun.plural || "–"}`;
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

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  saveFavorites(favorites);
}

async function loadData() {
  const [verben, nomen, adjektive] = await Promise.all(
    ["data/verben.json", "data/nomen.json", "data/adjektive.json"].map((url) =>
      fetch(url).then((r) => r.json()).catch(() => [])
    )
  );
  state.entries = [...verben, ...nomen, ...adjektive].sort((a, b) =>
    displayWord(a).localeCompare(displayWord(b), "de")
  );
}

function speak(text, lang) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  window.speechSynthesis.speak(utter);
}

// ---------- Views ----------

function switchView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${name}`).classList.add("active");
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  const tabBtn = document.querySelector(`.tab-btn[data-view="${name}"]`);
  if (tabBtn) tabBtn.classList.add("active");
  document.getElementById("search").style.display = name === "dictionary" ? "" : "none";
  closeDrawer();
}

function renderEntryRow(entry) {
  const row = document.createElement("div");
  row.className = "entry-row";
  row.innerHTML = `
    <span>
      <span class="word">${displayWord(entry)}</span><br>
      <span class="secondary-form">${secondaryForm(entry)}</span><br>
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
  for (const [topic, entries] of Object.entries(byTopic)) {
    for (let i = 0; i < entries.length; i += LESSON_SIZE) {
      lessons.push({
        title: `${topic} (${Math.floor(i / LESSON_SIZE) + 1})`,
        entries: entries.slice(i, i + LESSON_SIZE),
      });
    }
  }
  for (let i = 0; i < untagged.length; i += LESSON_SIZE) {
    lessons.push({
      title: `Allgemein ${Math.floor(i / LESSON_SIZE) + 1}`,
      entries: untagged.slice(i, i + LESSON_SIZE),
    });
  }
  return lessons;
}

function renderLessons() {
  const lessons = buildLessons();
  const container = document.getElementById("lessons-overview");
  container.innerHTML = "";
  lessons.forEach((lesson, idx) => {
    const card = document.createElement("div");
    card.className = "lesson-card";
    card.innerHTML = `<span>${lesson.title} — ${lesson.entries.length} Wörter</span>`;
    const btn = document.createElement("button");
    btn.textContent = "Quiz starten";
    btn.addEventListener("click", () => startQuiz(lesson));
    card.appendChild(btn);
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
    questions: shuffle(lesson.entries),
    index: 0,
    correct: 0,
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
      <div class="quiz-result">
        <div class="score">${q.correct} / ${q.questions.length}</div>
        <p class="score-label">${resultMessage(ratio)}</p>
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
  const progressPct = Math.round((q.index / q.questions.length) * 100);

  content.innerHTML = `
    <div class="quiz-progress-track"><div class="quiz-progress-fill" style="width:${progressPct}%"></div></div>
    <div class="quiz-progress-label">Frage ${q.index + 1} von ${q.questions.length}</div>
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
      else optionsEl.querySelector(`button:nth-child(${options.indexOf(entry) + 1})`)?.classList.add("correct");
      optionsEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
      setTimeout(() => {
        q.index++;
        renderQuizQuestion();
      }, 800);
    });
    optionsEl.appendChild(btn);
  });
}

// ---------- Nav drawer (hamburger) ----------

function openDrawer() {
  document.getElementById("nav-drawer").classList.add("open");
  document.getElementById("nav-scrim").hidden = false;
  document.getElementById("menu-toggle").setAttribute("aria-expanded", "true");
}
function closeDrawer() {
  document.getElementById("nav-drawer").classList.remove("open");
  document.getElementById("nav-scrim").hidden = true;
  document.getElementById("menu-toggle").setAttribute("aria-expanded", "false");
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
    });
  });
  document.getElementById("back-btn").addEventListener("click", () => switchView("dictionary"));
  document.getElementById("search").addEventListener("input", (e) => renderDictionary(e.target.value));

  const menuToggle = document.getElementById("menu-toggle");
  menuToggle.addEventListener("click", () => {
    const isOpen = document.getElementById("nav-drawer").classList.contains("open");
    if (isOpen) closeDrawer();
    else openDrawer();
  });
  document.getElementById("nav-scrim").addEventListener("click", closeDrawer);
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
