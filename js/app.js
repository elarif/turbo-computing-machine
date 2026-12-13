'use strict';

/* Kakooma façon jeu original : quatre mini-grilles autour d'un symbole
 * d'opération. Dans chaque grille, tape le nombre qui est la somme (ou le
 * produit) de deux autres ; les quatre résultats forment le puzzle final. */

import { COMMIT } from './version.js';

const SUM = 0, PROD = 1;

const VARIANTS = {
  add10: { label: 'Add < 10', op: SUM, cap: 10 },
  add20: { label: 'Add < 20', op: SUM, cap: 20 },
  add100: { label: 'Add < 100', op: SUM, cap: 100 },
  multA: { label: 'Mult A', op: PROD, tables: [2, 3, 4, 5] },
  multB: { label: 'Mult B', op: PROD, tables: [2, 3, 4, 5, 6, 7, 8, 9, 10] },
};

const $ = (id) => document.getElementById(id);

const hasDOM = typeof document !== 'undefined';
const els = hasDOM ? {
  menu: $('menu'), game: $('game'), over: $('over'),
  grid: $('grid'), score: $('score'), streak: $('streak'),
  clock: $('clock'), bar: $('bar'), lives: $('lives'), level: $('level'), dots: $('dots'),
  finalScore: $('final-score'), finalBest: $('final-best'), overTitle: $('over-title'),
  best: $('best'), play: $('play'), variant: $('variant'),
} : {};

const S = {
  variant: 'add10', level: 1, progress: 0, solves: 0, score: 0, streak: 0, strikes: 0,
  boards: [], answers: [], finalVals: [], finalAnswer: null, results: [], phase: 'boards',
  total: 10, left: 10, tick: null,
  busy: false, over: false, leveled: false, pending: null,
};

const rnd = (n) => Math.floor(Math.random() * n);

function bestKey(v) { return `kakooma-best-${v}`; }
function bestOf(v) { try { return +localStorage.getItem(bestKey(v)) || 0; } catch { return 0; } }

/* ---------- formes : carré, pentagone après 50 réussites, hexagone après 100 ---------- */

const shapeTiles = (solves) => (solves < 50 ? 4 : solves < 100 ? 5 : 6);

/* ---------- génération ---------- */

/* Décompte par VALEURS (pas par positions) : deux tuiles de même valeur
 * jouent le même rôle, et un double u,u n'est valable que si u apparaît
 * au moins deux fois. */
function countSolutions(vals, op) {
  const set = new Set(vals);
  const mult = new Map();
  for (const v of vals) mult.set(v, (mult.get(v) ?? 0) + 1);
  const uniq = [...mult.keys()];
  let n = 0;
  for (let i = 0; i < uniq.length; i++)
    for (let j = i; j < uniq.length; j++) {
      if (i === j && mult.get(uniq[i]) < 2) continue;
      const t = op === SUM ? uniq[i] + uniq[j] : uniq[i] * uniq[j];
      if (set.has(t)) n++;
    }
  return n;
}

/* le nombre à trouver : la seule valeur de la grille égale à une somme/produit
 * de deux autres (solution unique garantie par countSolutions) */
function answerOf(vals, op) {
  const set = new Set(vals);
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = op === SUM ? vals[i] + vals[j] : vals[i] * vals[j];
      if (set.has(t)) return t;
    }
  return null;
}

/* indice de la paire qui donne la réponse (pour révéler les facteurs) */
function pairFor(vals, op, T) {
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = op === SUM ? vals[i] + vals[j] : vals[i] * vals[j];
      if (t === T) return [i, j];
    }
  return null;
}

function shuffle(vals) {
  for (let i = vals.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [vals[i], vals[j]] = [vals[j], vals[i]];
  }
  return vals;
}

/* ajoute des distracteurs distincts sans créer de seconde solution */
function build(op, seed) {
  const s = seed();
  if (!s) return null;
  const { vals, cap, tiles } = s;
  const lo = op === SUM ? 1 : 2;
  const target = vals[2];
  for (let i = 3; i < tiles; i++) {
    let placed = false;
    for (let t = 0; t < 120 && !placed; t++) {
      const v = lo + rnd(cap - lo + 1);
      if (v === target || vals.includes(v)) continue;
      if (countSolutions([...vals, v], op) !== 1) continue;
      vals.push(v);
      placed = true;
    }
    if (!placed) return null;
  }
  return vals;
}

/* paires de facteurs possibles dans les tables pour une cible T */
function prodPairs(T, tables) {
  const pairs = [];
  for (const a of tables) for (let b = 2; b <= 10; b++) if (a * b === T) pairs.push([a, b]);
  return pairs;
}

/* une planche dont la réponse vaut exactement T */
function boardFor(op, T, tables, cap, tiles) {
  for (let tries = 0; tries < 120; tries++) {
    let vals;
    if (op === SUM) {
      const a = 1 + rnd(T - 1);
      vals = [a, T - a, T];
    } else {
      const pairs = prodPairs(T, tables);
      if (!pairs.length) return null;
      const [a, b] = pairs[rnd(pairs.length)];
      vals = [a, b, T];
    }
    const res = build(op, () => ({ vals, cap, tiles }));
    if (res) return shuffle(res);
  }
  return null;
}

/* les 4 résultats du puzzle final : une seule paire y donne un 3e résultat */
function tryFinal(op, cap, tables) {
  const combine = (x, y) => (op === SUM ? x + y : x * y);
  const pool = [];
  if (op === SUM) {
    for (let v = 2; v <= cap; v++) pool.push(v);
  } else {
    for (const a of tables) for (let b = 2; b <= 10; b++) {
      if (!pool.includes(a * b)) pool.push(a * b);
    }
  }
  const targetable = (v) => (op === SUM ? v >= 2 && v <= cap : prodPairs(v, tables).length > 0);
  for (let tries = 0; tries < 400; tries++) {
    const r1 = pool[rnd(pool.length)];
    const r2 = pool[rnd(pool.length)];
    const r3 = combine(r1, r2);
    if (!targetable(r3) || r3 === r1 || r3 === r2) continue;
    const r4 = pool[rnd(pool.length)];
    if (r4 === r1 || r4 === r3) continue;
    const vals = [r1, r2, r3, r4];
    const set = new Set(vals);
    let relations = 0;
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++)
        if (set.has(combine(vals[i], vals[j]))) relations++;
    if (relations !== 1) continue;
    return shuffle(vals);
  }
  return null;
}

/* une manche : 4 planches dont les réponses forment le puzzle final */
function genRound(variant, level, solves) {
  const v = VARIANTS[variant];
  const tables = v.tables ?? [];
  const cap = v.cap ?? Math.max(...tables) * 10;
  for (let tries = 0; tries < 3000; tries++) {
    const finalVals = tryFinal(v.op, cap, tables);
    if (!finalVals) continue;
    const tiles = shapeTiles(solves);
    const pairs = [];
    let ok = true;
    for (const T of finalVals) {
      const b = boardFor(v.op, T, tables, cap, tiles);
      if (!b) { ok = false; break; }
      pairs.push([b, T]);
    }
    if (ok) {
      shuffle(pairs);
      return {
        boards: pairs.map((p) => p[0]),
        answers: pairs.map((p) => p[1]),
        finalVals,
      };
    }
  }
  return null;
}

/* ---------- audio / haptique ---------- */

let sound = true;
try { sound = localStorage.getItem('kakooma-sound') !== '0'; } catch { /* no-op */ }

let AC = null;
function beep(freq, dur = 0.08, when = 0, type = 'sine', gain = 0.06) {
  if (!sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, AC.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + when + dur);
    o.connect(g).connect(AC.destination);
    o.start(AC.currentTime + when); o.stop(AC.currentTime + when + dur);
  } catch { /* audio indisponible */ }
}
function sfx(kind) {
  if (kind === 'pick') beep(520, 0.06, 0, 'triangle', 0.05);
  else if (kind === 'good') { beep(660, 0.09); beep(880, 0.14, 0.09); }
  else if (kind === 'bad') beep(150, 0.22, 0, 'sawtooth', 0.07);
  else if (kind === 'over') { beep(400, 0.15); beep(300, 0.15, 0.16); beep(200, 0.3, 0.32); }
}
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* no-op */ } };

/* ---------- UI ---------- */

function show(id) {
  for (const s of [els.menu, els.game, els.over]) s.classList.toggle('visible', s.id === id);
}

function hud() {
  els.score.textContent = S.score;
  els.streak.textContent = S.streak >= 3 ? `${S.streak} ×${mult()}` : S.streak;
  els.streak.classList.toggle('burn', S.streak >= 3);
  els.level.textContent = levelLabel();
  for (const [i, d] of [...els.dots.children].entries()) {
    d.classList.toggle('on', i < S.progress);
  }
}

const mult = () => Math.min(5, 1 + Math.floor(S.streak / 3));

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3.9 15.8 1.9 10.5C.6 7.1 2.7 3.8 6 3.8c1.9 0 3.7 1 4.8 2.6L12 8l1.2-1.6c1.1-1.6 2.9-2.6 4.8-2.6 3.3 0 5.4 3.3 4.1 6.7C20.1 15.8 12 21 12 21z"/></svg>';

function renderLives() {
  els.lives.innerHTML = HEART + HEART + HEART;
  for (const [i, s] of [...els.lives.children].entries()) {
    if (i < S.strikes) s.classList.add('lost');
  }
  els.lives.setAttribute('aria-label', `${3 - S.strikes} vies restantes`);
}

const tileBoardEl = (b) => els.grid.querySelector(`.mini[data-b="${b}"]`);

function renderTiles(mini, vals, b) {
  vals.forEach((v, i) => {
    const t = document.createElement('button');
    t.className = 'tile';
    t.style.setProperty('--d', `${i * 30}ms`);
    t.textContent = v;
    t.dataset.i = i;
    t.dataset.b = b;
    mini.appendChild(t);
  });
}

function renderRound() {
  const sign = VARIANTS[S.variant].op === SUM ? '+' : '×';
  els.grid.className = 'grid round';
  els.grid.innerHTML = `<span class="op" aria-hidden="true">${sign}</span>`;
  S.boards.forEach((vals, b) => {
    const m = document.createElement('div');
    m.className = `mini g${vals.length}`;
    m.dataset.b = b;
    renderTiles(m, vals, b);
    els.grid.appendChild(m);
  });
}

function renderFinal() {
  els.grid.className = 'grid final';
  els.grid.innerHTML = '';
  const m = document.createElement('div');
  m.className = 'mini g4';
  m.dataset.b = 0;
  renderTiles(m, S.finalVals, 0);
  els.grid.appendChild(m);
}

function paintClock() {
  els.clock.textContent = Math.ceil(S.left);
  els.bar.style.width = `${(S.left / S.total) * 100}%`;
  const low = S.left / S.total < 0.3;
  els.bar.classList.toggle('low', low);
  els.clock.classList.toggle('low', low && S.left <= 4);
}

/* ---------- minuteur ---------- */

function stopTimer() { if (S.tick) { clearInterval(S.tick); S.tick = null; } }

function startTimer() {
  stopTimer();
  paintClock();
  if (document.hidden) return; // on reprendra au retour (visibilitychange)
  S.tick = setInterval(() => {
    S.left = Math.max(0, S.left - 0.1);
    paintClock();
    if (S.left === 0) { stopTimer(); timeUp(); }
  }, 100);
}

/* ---------- mise à jour ---------- */

let updating = false;
let updateTimer = null;

function setUpdateStatus(msg) { $('update-status').textContent = msg ?? ''; }

async function downloadLatestVersion() {
  if (updating) return;
  updating = true;
  setUpdateStatus('Mise à jour…');
  clearTimeout(updateTimer);
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
        await registration.update();
        if (!registration.installing && !registration.waiting) { reload(); return; }
        updateTimer = setTimeout(reload, 10000);
        return;
      }
    }
    reload();
  } catch {
    updating = false;
    setUpdateStatus('Mise à jour impossible');
    updateTimer = setTimeout(() => setUpdateStatus(null), 4000);
  }
}

/* ---------- déroulé ---------- */

function startGame(variant) {
  clearTimeout(S.pending);
  S.pending = null;
  if (els.menu.classList.contains('visible')) history.pushState({ screen: 'game' }, '');
  S.variant = variant;
  S.level = 1; S.progress = 0; S.solves = 0;
  S.score = 0; S.streak = 0; S.strikes = 0;
  S.over = false; S.busy = false; S.leveled = false;
  show('game');
  if (AC && AC.state === 'suspended') AC.resume();
  hud(); renderLives();
  newRound();
  els.grid.querySelector('.tile')?.focus({ preventScroll: true });
}

function pageFlash() {
  S.busy = false;
  S.left = S.total;
  els.bar.style.boxShadow = '';
  els.level.textContent = levelLabel();
  if (S.leveled) {
    S.leveled = false;
    els.level.classList.remove('flash');
    void els.level.offsetWidth;
    els.level.classList.add('flash');
    beep(523, 0.1); beep(659, 0.14, 0.1);
  }
  startTimer();
}

function newRound() {
  let round = null;
  for (let i = 0; i < 5 && !round; i++) round = genRound(S.variant, S.level, S.solves);
  if (!round) return; // ne devrait jamais arriver (variantes toutes générables)
  S.boards = round.boards;
  S.answers = round.answers;
  S.finalVals = round.finalVals;
  S.finalAnswer = null;
  S.results = [];
  S.phase = 'boards';
  renderRound();
  pageFlash();
}

function newFinal() {
  S.phase = 'final';
  S.finalAnswer = answerOf(S.finalVals, VARIANTS[S.variant].op);
  renderFinal();
  pageFlash();
}

function levelLabel() {
  const name = VARIANTS[S.variant].label;
  if (S.solves < 50) return `${name} · ${S.solves}/50`;
  if (S.solves < 100) return `${name} · penta ${S.solves - 50}/50`;
  return `${name} · hexa`;
}

function onTap(b, i) {
  if (S.busy || S.over) return;
  const vals = S.phase === 'final' ? S.finalVals : S.boards[b];
  const answer = S.phase === 'final' ? S.finalAnswer : S.answers[b];
  const mini = tileBoardEl(b);
  if (!vals || !mini || !mini.children[i]) return;
  sfx('pick');
  if (vals[i] === answer) success(b, i);
  else fail(false, b, i);
}

function success(b, targetIdx) {
  S.busy = true;
  stopTimer();
  const op = VARIANTS[S.variant].op;
  const vals = S.phase === 'final' ? S.finalVals : S.boards[b];
  const t = vals[targetIdx];
  const pts = (12 + S.level * 3) * mult();
  S.score += pts;
  S.streak++;
  S.solves++;
  S.progress++;
  if (S.progress >= 10) { S.progress = 0; S.level++; S.leveled = true; }
  const mini = tileBoardEl(b);
  if (mini) {
    const pair = pairFor(vals, op, t);
    if (pair) for (const k of pair) mini.children[k].classList.add('solved');
    mini.children[targetIdx].classList.add('result');
    mini.classList.add('done');
  }
  if (S.phase === 'boards') S.results.push(t);
  const floater = document.createElement('span');
  floater.className = 'points';
  floater.textContent = `+${pts}`;
  els.score.appendChild(floater);
  setTimeout(() => floater.remove(), 850);
  els.score.classList.remove('bump');
  void els.score.offsetWidth;
  els.score.classList.add('bump');
  sfx('good'); buzz(35);
  hud();
  S.pending = setTimeout(() => {
    if (S.phase === 'final') { newRound(); return; }
    if (S.results.length === 4) { newFinal(); return; }
    pageFlash(); // chrono neuf pour la grille suivante
  }, 700);
}

function fail(timeOut, b = 0, i = -1) {
  S.busy = true;
  stopTimer();
  S.streak = 0;
  S.strikes++;
  renderLives();
  if (!timeOut) {
    const mini = tileBoardEl(b);
    if (mini && i >= 0) mini.children[i]?.classList.add('wrong');
  } else {
    els.bar.style.boxShadow = '0 0 14px var(--red)';
  }
  sfx('bad'); buzz([60, 50, 60]);
  hud();
  if (S.strikes >= 3) { S.pending = setTimeout(gameOver, 600); return; }
  S.pending = setTimeout(() => {
    S.busy = false;
    els.bar.style.boxShadow = '';
    for (const t of els.grid.querySelectorAll('.tile.wrong')) t.classList.remove('wrong');
    S.left = S.total; // nouvel essai, chrono neuf : la grille reste la même
    startTimer();
  }, 550);
}

function timeUp() { fail(true); }

function skipRound() {
  if (S.busy || S.over) return;
  S.busy = true;
  stopTimer();
  S.streak = 0;
  S.strikes++;
  renderLives();
  sfx('bad'); hud();
  if (S.strikes >= 3) { S.pending = setTimeout(gameOver, 600); return; }
  S.pending = setTimeout(newRound, 550);
}

function gameOver() {
  stopTimer();
  S.over = true;
  const best = bestOf(S.variant);
  const record = S.score > best;
  if (record) {
    try { localStorage.setItem(bestKey(S.variant), String(S.score)); } catch { /* no-op */ }
  }
  els.overTitle.textContent = record ? 'Nouveau record !' : 'Partie terminée';
  els.finalScore.textContent = S.score;
  const base = record
    ? `Tu dépasses ton meilleur score (${best}).`
    : `Meilleur score : ${best}`;
  els.finalBest.textContent = `${base} · niveau ${S.level} · ${VARIANTS[S.variant].label}`;
  sfx('over'); buzz([30, 60, 30, 60, 120]);
  show('over');
  $('again').focus({ preventScroll: true });
}

function toMenu(fromPop = false) {
  clearTimeout(S.pending);
  S.pending = null;
  stopTimer();
  S.over = false;
  updateBest();
  show('menu');
  if (!fromPop && history.state?.screen) history.back();
}

function updateBest() {
  els.best.textContent = bestOf(els.variant.value);
}

/* ---------- init ---------- */

function init() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  $('build').textContent = `build ${COMMIT}`;
  $('build').title = `Mise à jour : appui ou double-clic`;
  $('build').setAttribute('aria-label', `build ${COMMIT} — appuyer deux fois pour mettre à jour`);
  const coarse = matchMedia('(pointer: coarse)').matches;
  $('build').addEventListener('click', (e) => {
    if (e.detail === 0 || coarse) downloadLatestVersion();
  });
  $('build').addEventListener('dblclick', downloadLatestVersion);
  els.variant.innerHTML = Object.entries(VARIANTS)
    .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
    .join('');
  els.variant.addEventListener('change', updateBest);
  updateBest();
  els.play.addEventListener('click', () => startGame(els.variant.value));
  els.grid.addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (t) onTap(+t.dataset.b, +t.dataset.i);
  });
  $('skip').addEventListener('click', skipRound);
  $('quit').addEventListener('click', () => toMenu());
  $('again').addEventListener('click', () => startGame(S.variant));
  $('tomenu').addEventListener('click', () => toMenu());
  els.dots.innerHTML = '<i></i>'.repeat(10);
  const paintSound = () => { $('sound').textContent = sound ? 'Couper le son' : 'Activer le son'; };
  paintSound();
  $('sound').addEventListener('click', () => {
    sound = !sound;
    try { localStorage.setItem('kakooma-sound', sound ? '1' : '0'); } catch { /* no-op */ }
    paintSound();
    if (sound) beep(660, 0.08);
  });
  window.addEventListener('popstate', () => {
    if (!els.menu.classList.contains('visible')) toMenu(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTimer();
    else if (!S.busy && !S.over && els.game.classList.contains('visible')) startTimer();
  });
  const urlVariant = new URLSearchParams(location.search).get('v');
  if (urlVariant && VARIANTS[urlVariant]) startGame(urlVariant);
  else show('menu');
}

if (typeof window !== 'undefined') init();

export { SUM, PROD, VARIANTS, shapeTiles, genRound, countSolutions, answerOf };
