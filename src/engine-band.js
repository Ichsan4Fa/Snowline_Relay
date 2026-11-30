/* ================= The tuning dial: scanning the band ================= */

const fmtF = (khz) => (khz / 1000).toFixed(3);
const pctF = (khz) => ((khz - BAND.min) / (BAND.max - BAND.min)) * 100;

/* What can be heard right now: the faint call a "tune" card asks for,
   or tonight's hidden signal while scanning. */
function bandTargets() {
  if (S.phase === "radio") {
    const m = S.queue[S.idx];
    return m && m.kind === "tune" ? [{ freq: m.target }] : [];
  }
  if (S.phase === "band" && S.scanning && SECRETS[S.night]) {
    const m = SECRETS[S.night](S);
    return S.found.some((x) => x.id === m.id) ? [] : [{ freq: m.freq, id: m.id }];
  }
  return [];
}

function tunerStrength() {
  let s = 0, lock = null;
  bandTargets().forEach((t) => {
    const d = Math.abs(S.dial - t.freq);
    s = Math.max(s, Math.max(0, 1 - d / 12));
    if (d <= 1) lock = t;
  });
  return { s, lock };
}

function tunerHtml(listenAct) {
  let scale = "";
  for (let f = BAND.min; f <= BAND.max; f += 5) {
    const major = f % 25 === 0;
    scale += `<span class="tk ${major ? "major" : ""}" style="left:${pctF(f)}%"></span>`;
    if (major && f > BAND.min && f < BAND.max) scale += `<span class="lb" style="left:${pctF(f)}%">${fmtF(f)}</span>`;
  }
  const marks = S.found.map((x) => `<span class="mark" style="left:${pctF(x.freq)}%" title="${esc(x.label)}"></span>`).join("");
  return `<div class="tuner">
    <div class="readout"><span class="freq" id="tune-freq">${fmtF(S.dial)}</span><span class="unit">MHz</span><span class="sig" id="tune-sig">Static</span></div>
    <canvas class="scope" id="scope" aria-hidden="true"></canvas>
    <div class="scale" id="scale" role="slider" tabindex="0" aria-label="Tuning dial. Arrow keys move 1 kilohertz, Page Up and Page Down move 10."
      aria-valuemin="${BAND.min}" aria-valuemax="${BAND.max}" aria-valuenow="${S.dial}" aria-valuetext="${fmtF(S.dial)} megahertz">
      ${scale}<span class="net" style="left:${pctF(BAND.net)}%">NET</span>${marks}<span class="needle" id="needle" style="left:${pctF(S.dial)}%"></span>
    </div>
    <div class="steps">
      ${[-10, -1, 1, 10].map((d) => `<button type="button" class="btn quiet" data-act="tune" data-step="${d}">${d > 0 ? "+" : "−"}${Math.abs(d)} kHz</button>`).join("")}
      <button type="button" class="btn" data-act="${listenAct}" id="tune-listen" disabled>Listen here</button>
    </div>
  </div>`;
}

function tuneTo(khz) {
  S.dial = Math.round(Math.max(BAND.min, Math.min(BAND.max, khz)));
  updateTuner();
}

function updateTuner() {
  const scale = $("#scale");
  if (!scale) return;
  const { s, lock } = tunerStrength();
  $("#needle").style.left = pctF(S.dial) + "%";
  $("#tune-freq").textContent = fmtF(S.dial);
  scale.setAttribute("aria-valuenow", S.dial);
  scale.setAttribute("aria-valuetext", `${fmtF(S.dial)} megahertz`);
  const sig = $("#tune-sig");
  const onNet = Math.abs(S.dial - BAND.net) <= 1;
  sig.textContent = lock ? "Locked on" : s >= 0.6 ? "A carrier. Closer…" : s >= 0.15 ? "Something there…" : onNet ? "Network channel · quiet" : "Static";
  sig.classList.toggle("lock", !!lock);
  $("#tune-listen").disabled = !lock;
  setCarrier(s);
  if (reduceMotion) { const cv = $("#scope"); if (cv) drawScope(cv, 0); }
}

/* ---------- Scope: noise fades and a carrier rises as you close in ---------- */
let scopeRunning = false;
function startScope() {
  if (scopeRunning) return;
  scopeRunning = true;
  const frame = (t) => {
    const cv = $("#scope");
    if (!cv) { scopeRunning = false; stopCarrier(); return; }
    drawScope(cv, t / 1000);
    if (reduceMotion) { scopeRunning = false; return; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function drawScope(cv, t) {
  const r = cv.getBoundingClientRect();
  if (!r.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = r.width, h = r.height, mid = h / 2;
  const css = getComputedStyle(document.documentElement);
  const { s, lock } = tunerStrength();
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = css.getPropertyValue("--rule").trim();
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
  ctx.strokeStyle = css.getPropertyValue(lock ? "--good" : "--lamp").trim();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 2) {
    const noise = (Math.random() * 2 - 1) * (1 - s) * mid * 0.8;
    const wave = Math.sin(x * 0.09 + t * 7) * Math.sin(x * 0.013 + t * 1.3) * s * mid * 0.8;
    const y = mid + noise + wave;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/* ---------- Sound: hiss gives way to a wavering carrier ---------- */
const carrier = { osc: null, gain: null };
function setCarrier(s) {
  if (!audio.on || !audio.ctx) return;
  const ctx = audio.ctx;
  if (!carrier.osc) {
    carrier.osc = ctx.createOscillator(); carrier.osc.type = "triangle"; carrier.osc.frequency.value = 420;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
    const depth = ctx.createGain(); depth.gain.value = 9;
    lfo.connect(depth).connect(carrier.osc.frequency);
    carrier.gain = ctx.createGain(); carrier.gain.gain.value = 0;
    carrier.osc.connect(carrier.gain).connect(ctx.destination);
    carrier.osc.start(); lfo.start();
  }
  carrier.gain.gain.setTargetAtTime(0.035 * s * s, ctx.currentTime, 0.08);
  audio.gain.gain.setTargetAtTime(0.03 * (1 - 0.8 * s), ctx.currentTime, 0.08);
}
function stopCarrier() {
  if (carrier.gain && audio.ctx) carrier.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.1);
  setHiss();
}

/* ---------- Dial input: drag, arrow keys, step buttons ---------- */
let dragging = null;
function wireDial() {
  const fromPointer = (e) => {
    const r = dragging.getBoundingClientRect();
    tuneTo(BAND.min + ((e.clientX - r.left) / r.width) * (BAND.max - BAND.min));
  };
  document.addEventListener("pointerdown", (e) => {
    const sc = e.target.closest(".scale");
    if (!sc) return;
    dragging = sc;
    try { sc.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already-released pointer */ }
    sc.focus({ preventScroll: true });
    fromPointer(e);
  });
  document.addEventListener("pointermove", (e) => { if (dragging) fromPointer(e); });
  const stop = () => { dragging = null; };
  document.addEventListener("pointerup", stop);
  document.addEventListener("pointercancel", stop);
  document.addEventListener("keydown", (e) => {
    if (!e.target.classList || !e.target.classList.contains("scale")) return;
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (step) { e.preventDefault(); tuneTo(S.dial + step); }
    else if (e.key === "Home") { e.preventDefault(); tuneTo(BAND.min); }
    else if (e.key === "End") { e.preventDefault(); tuneTo(BAND.max); }
  });
}

/* ---------- After the last call: the band step ---------- */
function startBand() {
  S.phase = "band";
  S.scanning = !!S.scanPaid[S.night];
  renderBand(true);
}

function renderBand(scroll) {
  const last = S.night === 5;
  const storm = NIGHTS[S.night - 1].storm;
  const turnIn = `<button class="btn ${S.scanning ? "" : "quiet"}" type="button" data-act="turnin">${last ? "Finish the shift" : "Turn in for the night"}</button>`;
  if (!S.scanning) {
    setStage(`<article class="event"><span class="label">After the last call</span><h3>The network goes quiet</h3>
      <p>${storm ? "The storm fills every frequency with its roar." : "Nothing more on the network channel tonight."} You could sit up in the cold and sweep the rest of the band, or bank the stove and sleep.</p>
      <div class="row"><button class="btn" type="button" data-act="scan">Scan the band</button><span class="fx">${fxChips({ warmth: -SCAN_COST })}</span>${turnIn}</div></article>`, scroll);
    focusFirst("[data-act='scan']");
    return;
  }
  const sec = SECRETS[S.night] ? SECRETS[S.night](S) : null;
  const heard = sec && S.found.some((x) => x.id === sec.id);
  setStage(`<article class="event"><span class="label">Scanning ${fmtF(BAND.min)} to ${fmtF(BAND.max)} MHz</span><h3>Sweep the dial</h3>
    <p class="tip">${heard ? "You’ve heard what was out there tonight." : "Most nights the band is empty. Sometimes it isn’t. Drag the dial and watch the scope."}</p>
    ${tunerHtml("listenhere")}
    <div class="row">${turnIn}</div></article>`, scroll);
  startScope();
  updateTuner();
  focusFirst(".scale");
}

function scanBand() {
  if (!S.scanPaid[S.night]) {
    S.warmth -= SCAN_COST;
    clampAll();
    S.scanPaid[S.night] = true;
    if (S.warmth <= 0) return fail();
  }
  S.scanning = true;
  renderBand(false);
}

function listenHere() {
  const { lock } = tunerStrength();
  if (!lock || !lock.id) return;
  const msg = SECRETS[S.night](S);
  S.found.push({ id: msg.id, freq: msg.freq, label: `${msg.from}, ${fmtF(msg.freq)} MHz` });
  S.phase = "radio";
  S.extra = [...(S.extra || []), msg.id];
  S.queue.push(msg);
  S.idx = S.queue.length - 1;
  openMessage();
}

function tuneListen() {
  const msg = S.queue[S.idx];
  if (!tunerStrength().lock) return;
  addLog(msg, { stamp: "Tuned in", log: `Found a weak handheld on ${fmtF(msg.target)} MHz.` });
  next();
}

function renderTune(msg) {
  const c = S.cur;
  setStage(`<article class="event"><span class="label">${msg.time} · off the network channel</span><h3>${esc(msg.title)}</h3><p>${esc(msg.text)}</p>
    ${tunerHtml("tunelisten")}</article>`, c.fresh);
  c.fresh = false;
  startScope();
  updateTuner();
}

function turnIn() {
  stopCarrier();
  endNight();
}
