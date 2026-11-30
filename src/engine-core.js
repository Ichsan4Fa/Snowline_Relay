/* ================= Engine: state, flow, side panels ================= */

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const minus = (n) => (n < 0 ? "−" + Math.abs(n) : String(n));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
let prevGauge = {};

function loadNotes() {
  try { return JSON.parse(localStorage.getItem("snowline-notes") || "{}") || {}; } catch (e) { return {}; }
}
function saveNotes() {
  try { localStorage.setItem("snowline-notes", JSON.stringify(S.notes)); } catch (e) { /* storage unavailable */ }
}

function newState(notes) {
  const seed = (Math.random() * 4294967296) >>> 0;
  return {
    ...START, night: 0, phase: "intro", flags: {}, queue: [], idx: 0, log: [], seed, v: rollVariant(seed),
    terms: ["spine", "cairns", "sayagain"], newTerms: [], notes: notes || loadNotes(),
    wrenHere: false, cur: null, day: null, failed: false, report: [],
    dial: BAND.net, found: [], scanPaid: {}, scanning: false, extra: [],
  };
}

/* ---------- Labels ---------- */
const warmthLabel = (w) => (w >= 60 ? "Comfortable" : w >= 35 ? "Chilled" : w >= 15 ? "Shivering" : "Freezing");
const SIGNAL = { 1: "R2 · barely readable", 2: "R3 · readable with effort", 3: "R4 · clear" };
const trustLabel = (t) => (t >= 6 ? "Relied on" : t >= 3 ? "Trusted" : t >= 1 ? "Reliable so far" : t === 0 ? "New voice" : "Doubted");

/* ---------- Toasts ---------- */
function toast(text) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function addTrust(d, why) {
  if (!d) return;
  S.trust += d;
  toast(`Network trust ${d > 0 ? "+" + d : minus(d)}. ${why}`);
}

function clampAll() {
  S.warmth = Math.max(0, Math.min(100, S.warmth));
  S.signal = Math.max(1, Math.min(3, S.signal));
  S.fuel = Math.max(0, S.fuel);
  S.food = Math.max(0, S.food);
  S.battery = Math.max(0, Math.min(BATTERY_MAX, S.battery));
}

function applyFx(fx) {
  if (fx.fuel) S.fuel += fx.fuel;
  if (fx.food) S.food += fx.food;
  if (fx.warmth) S.warmth += fx.warmth;
  if (fx.signal) S.signal += fx.signal;
  if (fx.battery) S.battery += fx.battery;
  clampAll();
}

function fxChips(fx) {
  const names = { fuel: "fuel", food: "food", warmth: "body heat", signal: "signal", battery: "charge" };
  return Object.entries(fx).filter(([, v]) => v)
    .map(([k, v]) => `<span class="${v > 0 ? "up" : "down"}">${v > 0 ? "+" + v : minus(v)} ${names[k]}</span>`).join("");
}

/* ---------- Status gauges ---------- */
function renderStatus() {
  const ticks = (n, cls) => `<span class="ticks ${cls}">${Array.from({ length: Math.min(12, Math.max(6, n)) },(_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
  const bars = [1, 2, 3, 4].map((i) => `<i class="${i <= S.signal + 1 ? "on" : ""}"></i>`).join("");
  const rows = {
    fuel: `<span class="label">Fuel</span>${ticks(S.fuel, "fuel")}<span class="val">${S.fuel} ${S.fuel === 1 ? "load" : "loads"}</span>`,
    food: `<span class="label">Food</span>${ticks(S.food, "food")}<span class="val">${S.food} ${S.food === 1 ? "ration" : "rations"}</span>`,
    warmth: `<span class="label">Body heat</span><span class="bar ${S.warmth < 25 ? "low" : ""}"><span style="width:${S.warmth}%"></span></span><span class="val">${S.warmth} · ${warmthLabel(S.warmth)}</span>`,
    battery: `<span class="label">Battery</span>${ticks(S.battery, "battery")}<span class="val">${S.battery} of ${BATTERY_MAX}</span>`,
    signal: `<span class="label">Signal</span><span class="smeter" aria-hidden="true">${bars}</span><span class="val">${SIGNAL[S.signal]}</span>`,
    trust: `<span class="label">Trust</span><span class="ticks trust" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="${S.trust > 0 && i < S.trust ? "on" : S.trust < 0 && i < -S.trust ? "neg" : ""}"></i>`).join("")}</span><span class="val">${trustLabel(S.trust)}</span>`,
  };
  const now = { fuel: S.fuel, food: S.food, warmth: S.warmth, battery: S.battery, signal: S.signal, trust: S.trust };
  $("#status").innerHTML = Object.entries(rows)
    .map(([k, html]) => `<div class="gauge ${prevGauge[k] !== undefined && prevGauge[k] !== now[k] ? "pulse" : ""}">${html}</div>`).join("");
  prevGauge = now;
}

function renderNightline() {
  const el = $("#nightline");
  if (S.phase === "intro") { el.innerHTML = "Winter shift · five nights"; return; }
  if (S.phase === "end") { el.innerHTML = "<b>Shift over</b>"; return; }
  const N = NIGHTS[S.night - 1];
  if (S.phase === "morning") { el.innerHTML = `<b>Day ${S.night}</b> · morning · ${minus(N.temp + 6)} °C`; return; }
  el.innerHTML = `<b>Night ${S.night} of 5</b> · ${N.sky} · ${minus(N.temp)} °C`;
}

/* ---------- Codebook and log ---------- */
function addTerms(ids) {
  (ids || []).forEach((id) => {
    if (!S.terms.includes(id)) { S.terms.push(id); S.newTerms.push(id); }
  });
  if (S.newTerms.length) markTab("codebook");
}

function renderCodebook() {
  const items = S.terms.map((id) => {
    const t = TERMS[id];
    const isNew = S.newTerms.includes(id);
    return `<div class="cb-item">
      <div class="cb-term">${esc(t.term)}${isNew ? '<span class="new">new</span>' : ""}</div>
      <div class="cb-heard">${esc(t.who)}: “${esc(t.line)}”</div>
      <label class="sr" for="note-${id}">Your note on ${esc(t.term)}</label>
      <textarea id="note-${id}" data-note="${id}" rows="1" placeholder="What do you think it means?">${esc(S.notes[id] || "")}</textarea>
    </div>`;
  }).join("");
  $("#panel-codebook").innerHTML = `<p class="empty" style="margin-bottom:12px">Words the network uses. Aune, last winter’s operator, left the first few. The notes are yours.</p><div class="cb">${items}</div>`;
}

function addLog(msg, res, extra) {
  S.log.unshift({
    id: msg.id, night: S.night, route: msg.from ? `${msg.from} → ${msg.to}` : msg.title,
    text: res.log || "", status: res.stamp, pending: !!res.pending, outcome: null, tone: null, ...(extra || {}),
  });
}

function resolveLog(ref, outcome, tone) {
  const e = S.log.find((x) => x.id === ref);
  if (e) { e.pending = false; e.outcome = outcome; e.tone = tone; }
  markTab("log");
}

function renderLog() {
  const p = $("#panel-log");
  if (!S.log.length) { p.innerHTML = '<p class="empty">Nothing logged yet. Each message you handle lands here, with what came of it.</p>'; return; }
  p.innerHTML = `<ul class="log">${S.log.map((e) => `<li>
    <span class="meta">Night ${e.night} · ${esc(e.route)} · ${esc(e.status || "")}</span>
    ${e.text ? `<span>${esc(e.text)}</span>` : ""}
    ${e.pending ? '<span class="out tone-wait">Outcome not known yet</span>' : e.outcome ? `<span class="out tone-${e.tone}">${esc(e.outcome)}</span>` : ""}
  </li>`).join("")}</ul>`;
}

/* ---------- Tabs ---------- */
let currentTab = "map";
function showTab(name) {
  currentTab = name;
  ["map", "codebook", "log"].forEach((t) => {
    const tab = $("#tab-" + t);
    tab.setAttribute("aria-selected", String(t === name));
    $("#panel-" + t).hidden = t !== name;
    if (t === name) { const d = tab.querySelector(".dot"); if (d) d.remove(); }
  });
  if (name === "codebook") { renderCodebook(); S.newTerms = []; }
  if (name === "log") renderLog();
}
function markTab(name) {
  if (currentTab === name) { if (name === "log") renderLog(); return; }
  const tab = $("#tab-" + name);
  if (!tab.querySelector(".dot")) tab.insertAdjacentHTML("beforeend", '<span class="dot" aria-label="(new)"></span>');
}

/* ---------- Window: snow outside ---------- */
const snow = { flakes: [], w: 0, h: 0, ctx: null };
function setupSnow() {
  const c = $("#snow");
  snow.ctx = c.getContext("2d");
  const size = () => {
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    snow.w = r.width; snow.h = r.height;
    c.width = r.width * dpr; c.height = r.height * dpr;
    snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  window.addEventListener("resize", size);
  for (let i = 0; i < 180; i++) snow.flakes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, s: 0.4 + Math.random() });
  const frame = () => { drawSnow(); if (!reduceMotion) requestAnimationFrame(frame); };
  frame();
}
function drawSnow() {
  const { ctx, w, h } = snow;
  if (!ctx || !w) return;
  const N = S && S.night ? NIGHTS[S.night - 1] : NIGHTS[0];
  const storm = N.storm && S.phase !== "morning";
  const count = storm ? 180 : S && S.night === 2 ? 90 : 45;
  const wind = storm ? 2.6 : S && S.night === 2 ? 0.9 : 0.25;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  const day = S && S.phase === "morning";
  g.addColorStop(0, day ? "#8fa6b8" : "#0b1622");
  g.addColorStop(1, day ? "#c9d6df" : "#1c2d3d");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = day ? "#e9eff3" : "#2a3a49";
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.72); ctx.lineTo(w * 0.3, h * 0.6); ctx.lineTo(w * 0.55, h * 0.7); ctx.lineTo(w * 0.8, h * 0.55); ctx.lineTo(w, h * 0.66); ctx.lineTo(w, h); ctx.fill();
  ctx.strokeStyle = day ? "#3b4b58" : "#5b6d7c"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(w * 0.78, h * 0.56); ctx.lineTo(w * 0.78, h * 0.12); ctx.moveTo(w * 0.72, h * 0.22); ctx.lineTo(w * 0.84, h * 0.22); ctx.stroke();
  ctx.fillStyle = "#f2b54a"; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.12, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(240,246,250,0.9)";
  for (let i = 0; i < count; i++) {
    const f = snow.flakes[i];
    if (!reduceMotion) {
      f.y += (f.s * (storm ? 2.2 : 0.7)) / h;
      f.x += (wind * f.s) / w;
      if (f.y > 1) { f.y = 0; f.x = Math.random(); }
      if (f.x > 1) f.x -= 1;
    }
    ctx.beginPath(); ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2); ctx.fill();
  }
}
function renderWindowCap() {
  if (!S.night) { $("#wcap").textContent = "Outside · the ridge at night"; return; }
  const N = NIGHTS[S.night - 1];
  $("#wcap").textContent = `Outside · ${minus(S.phase === "morning" ? N.temp + 6 : N.temp)} °C${N.storm && S.phase !== "morning" ? " · storm" : ""}`;
}

/* ---------- Sound: static hiss and a two-tone call ---------- */
const audio = { ctx: null, gain: null, on: false };
function toggleSound() {
  audio.on = !audio.on;
  const b = $("#sound");
  b.textContent = audio.on ? "Sound on" : "Sound off";
  b.setAttribute("aria-pressed", String(audio.on));
  try {
    if (audio.on && !audio.ctx) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1700; bp.Q.value = 0.6;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(bp).connect(gain).connect(ctx.destination); src.start();
      audio.ctx = ctx; audio.gain = gain;
    }
    if (audio.ctx) {
      if (audio.on) audio.ctx.resume();
      setHiss();
    }
  } catch (e) { b.textContent = "Sound unavailable"; }
}
function setHiss() {
  if (!audio.ctx) return;
  const listening = S && (S.phase === "radio" || S.phase === "band");
  const storm = listening && S.night && NIGHTS[S.night - 1].storm;
  const level = !audio.on ? 0 : listening ? (storm ? 0.05 : 0.022 + (3 - S.signal) * 0.008) : 0.01;
  audio.gain.gain.setTargetAtTime(level, audio.ctx.currentTime, 0.3);
}
function chirp() {
  if (!audio.on || !audio.ctx) return;
  const ctx = audio.ctx;
  [0, 0.12].forEach((t, i) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = i ? 880 : 1046; o.type = "sine";
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.09);
    o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.1);
  });
}

/* ---------- Static flicker ---------- */
const NOISE = "▒░▓▚▞▒░";
const noiseRun = () => Array.from({ length: 3 }, () => NOISE[(Math.random() * NOISE.length) | 0]).join("");
function startFlicker() {
  if (reduceMotion) return;
  setInterval(() => {
    document.querySelectorAll(".noise").forEach((n) => { if (Math.random() < 0.45) n.textContent = noiseRun(); });
  }, 140);
}
