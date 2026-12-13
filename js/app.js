'use strict';

/* Kakooma : deux nombres (addition ou produit) dont le résultat figure
 * ailleurs dans la grille. Chaque page générée a une solution unique. */

import { COMMIT } from './version.js';

const SUM = 0, PROD = 1, TABLES = 2;
const MODE_NAME = ['Addition', 'Multiplication', 'Apprentissage'];

const $ = (id) => document.getElementById(id);

const hasDOM = typeof document !== 'undefined';
const els = hasDOM ? {
  menu: $('menu'), game: $('game'), over: $('over'),
  grid: $('grid'), score: $('score'), streak: $('streak'),
  clock: $('clock'), bar: $('bar'), lives: $('lives'), level: $('level'), dots: $('dots'),
  finalScore: $('final-score'), finalBest: $('final-best'), overTitle: $('over-title'),
  bestSum: $('best-sum'), bestProd: $('best-prod'), bestTables: $('best-tables'),
} : {};

const S = {
  mode: SUM, level: 1, progress: 0, solves: 0, score: 0, streak: 0, strikes: 0,
  values: [], picked: new Set(),
  total: 0, left: 0, tick: null,
  busy: false, over: false, leveled: false, pending: null,
};

const rnd = (n) => Math.floor(Math.random() * n);

function bestKey(m) { return ['kakooma-best-sum', 'kakooma-best-prod', 'kakooma-best-tables'][m]; }
function bestOf(m) { try { return +localStorage.getItem(bestKey(m)) || 0; } catch { return 0; } }

/* ---------- niveaux : 10 réussites par niveau ----------
 * addition : carré (4 tuiles), pentagone (5), hexagone (6) en 3 niveaux
 * multiplication (révision) : table et facteur k aléatoires à chaque page,
 *   la forme grandit après 50 puis 100 réussites : carré → pentagone → hexagone
 * apprentissage : 50 niveaux de tables en carré, puis révision —
 *   50 niveaux en pentagone, puis hexagone indéfiniment ---------- */

function levelConfig(mode, level, solves = 0) {
  if (mode === SUM) {
    const tiles = Math.min(3 + level, 6);
    const caps = [8, 10, 12, 15, 18, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200];
    return { tiles, time: 10, cap: caps[Math.min(level - 1, caps.length - 1)] };
  }
  if (mode === PROD) {
    const tiles = solves < 50 ? 4 : solves < 100 ? 5 : 6;
    return { tiles, time: 10, table: 0 };
  }
  if (level <= 50) {
    // la table avance d'un cran à chaque niveau : 2…10, puis on repart à 2
    return { tiles: 4, time: 10, table: 2 + (level - 1) % 9 };
  }
  if (level <= 100) return { tiles: 5, time: 10, table: 0 };
  return { tiles: 6, time: 10, table: 0 };
}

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

/* Construction incrémentale : chaque distracteur est accepté seulement s'il
 * ne crée pas de seconde solution. Un doublon n'est toléré que sous la cible
 * (bruit bas), et le premier distracteur est forcé sous les facteurs pour que
 * « les 2 tuiles les plus basses » ne gagnent jamais sans réfléchir. */
function build(op, seed) {
  const s = seed();
  if (!s) return null;
  const { vals, cap, tiles } = s;
  const lo = op === SUM ? 1 : 2;
  const target = vals[2];
  for (let i = 3; i < tiles; i++) {
    let placed = false;
    for (let t = 0; t < 80 && !placed; t++) {
      let v = lo + rnd(cap - lo + 1);
      if (i === 3) {
        const m = Math.min(vals[0], vals[1]);
        const hi = (m > lo ? m : Math.max(vals[0], vals[1])) - 1;
        if (hi >= lo) v = lo + rnd(hi - lo + 1);
      }
      if (vals.includes(v) && v >= target) continue;
      if (countSolutions([...vals, v], op) !== 1) continue;
      vals.push(v);
      placed = true;
    }
    if (!placed) return null;
  }
  // sécurité : les 2 valeurs les plus basses ne doivent pas former la solution
  const sorted = [...vals].sort((x, y) => x - y);
  const low = op === SUM ? sorted[0] + sorted[1] : sorted[0] * sorted[1];
  return vals.includes(low) ? null : vals;
}

function genSum(cfg, scale = 1) {
  const cap = Math.min(cfg.cap * scale, cfg.cap * 4);
  return build(SUM, () => {
    const c = 2 + rnd(cap - 1);
    const a = 1 + rnd(c - 1);
    const b = c - a;
    return { vals: [a, b, c], cap, tiles: cfg.tiles };
  });
}

/* table de n : facteurs n × k, k de 2 à 10. ×1 exclu : 1×k=k crée une
 * deuxième solution inévitable (1×d=d pour tout distracteur). */
function genProd(mode, cfg, scale = 1) {
  return build(mode, () => {
    const table = cfg.table || 2 + rnd(9);
    const k = 2 + rnd(9);
    const vals = [table, k, table * k];
    const cap = cfg.table ? cfg.table * 10 : 100;
    return { vals, cap, tiles: cfg.tiles };
  });
}

function shuffle(vals) {
  for (let i = vals.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [vals[i], vals[j]] = [vals[j], vals[i]];
  }
  return vals;
}

function genPage(mode, level, solves = 0) {
  let last = null;
  for (let tries = 0; tries < 20000; tries++) {
    const cfg = levelConfig(mode, level, solves);
    const scale = 1 + Math.floor(tries / 500);
    const vals = mode === SUM ? genSum(cfg, scale) : genProd(mode, cfg, scale);
    if (vals && countSolutions(vals, mode) === 1) return shuffle(vals);
    if (vals) last = vals;
  }
  return shuffle(last ?? [1, 2, 3, 5]);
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

function renderGrid() {
  els.grid.className = `grid g${S.values.length}`;
  els.grid.innerHTML = '';
  S.values.forEach((v, i) => {
    const t = document.createElement('button');
    t.className = 'tile';
    t.style.setProperty('--d', `${i * 30}ms`);
    t.textContent = v;
    t.dataset.i = i;
    els.grid.appendChild(t);
  });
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

function startGame(mode) {
  clearTimeout(S.pending);
  if (els.menu.classList.contains('visible')) history.pushState({ screen: 'game' }, '');
  S.mode = mode; S.level = 1; S.progress = 0; S.solves = 0;
  S.score = 0; S.streak = 0; S.strikes = 0;
  S.over = false; S.busy = false; S.leveled = false;
  show('game');
  if (AC && AC.state === 'suspended') AC.resume();
  hud(); renderLives();
  nextPage();
  els.grid.firstElementChild?.focus({ preventScroll: true });
}

function nextPage() {
  const cfg = levelConfig(S.mode, S.level, S.solves);
  S.values = genPage(S.mode, S.level, S.solves);
  S.picked.clear();
  S.busy = false;
  S.total = cfg.time;
  S.left = S.total;
  els.bar.style.boxShadow = '';
  renderGrid();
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

function levelLabel() {
  const cfg = levelConfig(S.mode, S.level, S.solves);
  if (S.mode === SUM) return `Niveau ${S.level}`;
  if (S.mode === TABLES) {
    if (S.level <= 50) return `Table de ${cfg.table} · ${cfg.table - 1}/9`;
    if (S.level <= 100) return `Révision · ${S.level - 50}/50`;
    return 'Révision · hexagone';
  }
  if (S.solves < 50) return `Révision · ${S.solves}/50`;
  if (S.solves < 100) return `Pentagone · ${S.solves - 50}/50`;
  return 'Révision · hexagone';
}

function onTap(i) {
  if (S.busy || S.over) return;
  const tile = els.grid.children[i];
  if (S.picked.has(i)) { S.picked.delete(i); tile.classList.remove('picked'); return; }
  if (S.picked.size >= 2) return;
  S.picked.add(i);
  tile.classList.add('picked');
  sfx('pick');
  if (S.picked.size < 2) return;

  const [x, y] = [...S.picked].map((k) => S.values[k]);
  const rest = S.values.filter((_, k) => !S.picked.has(k));
  const t = S.mode === SUM ? x + y : x * y;
  const ti = S.values.indexOf(t);
  if (ti >= 0 && S.picked.has(ti)) return fail(); // ne devrait jamais arriver (solution unique)
  if (ti >= 0 && rest.includes(t)) success(ti);
  else fail();
}

function success(targetIdx) {
  S.busy = true;
  stopTimer();
  const pts = (12 + S.level * 3) * mult();
  S.score += pts;
  S.streak++;
  S.solves++;
  S.progress++;
  if (S.progress >= 10) { S.progress = 0; S.level++; S.leveled = true; }
  const [a, b] = [...S.picked];
  els.grid.children[a].classList.add('solved');
  els.grid.children[b].classList.add('solved');
  els.grid.children[targetIdx].classList.add('result');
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
  S.pending = setTimeout(nextPage, 700);
}

function fail(timeOut) {
  S.busy = true;
  stopTimer();
  S.streak = 0;
  S.strikes++;
  renderLives();
  if (!timeOut) {
    for (const i of S.picked) els.grid.children[i].classList.add('wrong');
  } else {
    els.bar.style.boxShadow = '0 0 14px var(--red)';
  }
  sfx('bad'); buzz([60, 50, 60]);
  hud();
  if (S.strikes >= 3) { S.pending = setTimeout(gameOver, 600); return; }
  S.pending = setTimeout(() => {
    S.busy = false;
    if (timeOut) { nextPage(); return; } // chrono écoulé : page suivante, temps neuf
    S.picked.clear();
    for (const t of els.grid.children) t.classList.remove('wrong', 'picked');
    startTimer();
  }, 550);
}

function timeUp() { fail(true); }

function gameOver() {
  stopTimer();
  S.over = true;
  const best = bestOf(S.mode);
  const record = S.score > best;
  if (record) {
    try { localStorage.setItem(bestKey(S.mode), String(S.score)); } catch { /* no-op */ }
  }
  els.overTitle.textContent = record ? 'Nouveau record !' : 'Partie terminée';
  els.finalScore.textContent = S.score;
  const base = record
    ? `Tu dépasses ton meilleur score (${best}).`
    : `Meilleur score : ${best}`;
  els.finalBest.textContent = `${base} · niveau ${S.level} · ${MODE_NAME[S.mode]}`;
  sfx('over'); buzz([30, 60, 30, 60, 120]);
  show('over');
  $('again').focus({ preventScroll: true });
}

function toMenu(fromPop = false) {
  clearTimeout(S.pending);
  S.pending = null;
  stopTimer();
  S.over = false;
  updateBests();
  show('menu');
  if (!fromPop && history.state?.screen) history.back();
}

function updateBests() {
  els.bestSum.textContent = bestOf(SUM);
  els.bestProd.textContent = bestOf(PROD);
  els.bestTables.textContent = bestOf(TABLES);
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
  for (const b of document.querySelectorAll('[data-mode]')) {
    b.addEventListener('click', () => startGame(+b.dataset.mode));
  }
  els.grid.addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (t) onTap(+t.dataset.i);
  });
  $('skip').addEventListener('click', () => { if (!S.busy && !S.over) fail(true); });
  $('quit').addEventListener('click', () => toMenu());
  $('again').addEventListener('click', () => startGame(S.mode));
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
  updateBests();
  const urlMode = new URLSearchParams(location.search).get('mode');
  if (urlMode === '0' || urlMode === '1' || urlMode === '2') startGame(+urlMode);
  else show('menu');
}

if (typeof window !== 'undefined') init();

export { SUM, PROD, TABLES, levelConfig, genSum, genProd, genPage, countSolutions };
