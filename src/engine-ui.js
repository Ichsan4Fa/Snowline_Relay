/* ================= Flow and stage renderers ================= */

function refresh() {
  renderStatus(); renderNightline(); renderWindowCap(); setHiss();
  if (currentTab === "log") renderLog();
  saveGame();
}

function setStage(html, scroll = true) {
  const st = $("#stage");
  st.innerHTML = html;
  refresh();
  if (scroll && st.getBoundingClientRect().top < 0) st.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function focusFirst(sel) {
  const el = document.querySelector(`#stage ${sel}`);
  if (el) el.focus({ preventScroll: true });
}

/* ---------- Intro ---------- */
function renderIntro() {
  setStage(`<section class="hero">
    <span class="label">A radio survival game · the first five nights</span>
    <h2>Every call between the valley and the lake passes through you</h2>
    <p class="lede">You’re the winter operator at Snowline, a relay station on the Halvard ridge. The ridge blocks Kessel from Kettle Lake, so their calls come to your set and you pass them on. The static eats words. The cold eats everything else.</p>
    <ul class="rules">
      <li><b>Read the static</b>Fill each gap from the letters you catch and what makes sense. Fix the antenna, or ask them to say again, and more letters come through.</li>
      <li><b>Say how sure you are</b>Confirmed and wrong does real harm. “Please verify” is safe, but slow.</li>
      <li><b>Stay alive</b>Every night burns fuel and body heat. The same fuel runs the generator that charges your radio. Each day you get one job.</li>
    </ul>
    ${resumeHtml()}
  </section>`, false);
}

function resumeHtml() {
  const saved = loadSave();
  if (!saved) return '<div class="row"><button class="btn" type="button" data-act="start">Start the shift</button><span class="hint">About 15 minutes. Listen between the calls. Your progress saves as you play.</span></div>';
  return `<div class="resume">
    <span class="label">Your saved shift</span>
    <p>${esc(saveSummary(saved.S))}</p>
    <div class="row" id="resume-row"><button class="btn" type="button" data-act="resume">Continue the shift</button><button class="btn quiet" type="button" data-act="newshift">Start a new shift</button></div>
    <div class="row" id="confirm-row" hidden><span class="hint">A new shift replaces the saved one.</span><button class="btn" type="button" data-act="confirmnew">Start over</button><button class="btn quiet" type="button" data-act="keepshift">Keep my shift</button></div>
  </div>`;
}

/* ---------- Night: the stove ---------- */
const STOVE_FLAVOR = [
  "Your first night on the set. Aune, last winter’s operator, left the stove banked, a map on the wall and a few words in the codebook.",
  "The wind has found every gap in the walls.",
  "The storm hits the ridge at dusk. The whole cabin hums.",
  "The storm has passed. The cold that follows is the still, deep kind.",
  "Last night of the shift. The sky is full of stars.",
];
const STOVE = [
  { id: "out", title: "Let it go out", desc: "Save every scrap of fuel.", cost: 0, heat: 0 },
  { id: "low", title: "Bank it low", desc: "Enough to keep the ink from freezing.", cost: 1, heat: 10 },
  { id: "warm", title: "Keep it warm", desc: "Warm hands, steady pencil.", cost: 2, heat: 20 },
];

function startNight() {
  S.night++; S.phase = "stove"; S.day = null; S.report = [];
  S.sel = { stove: S.fuel >= 1 ? "low" : "out", gen: false };
  renderNightStart(true);
  focusFirst(".choice[aria-pressed='true']");
}

function renderNightStart(scroll) {
  const N = NIGHTS[S.night - 1];
  const stove = STOVE.find((o) => o.id === S.sel.stove);
  const card = (act, id, title, desc, fx, on, dis) => `<button class="choice" type="button" data-act="${act}" data-id="${id}" aria-pressed="${on}" ${dis ? "disabled" : ""}>
      <span class="ct">${title}</span><span class="cd">${desc}</span><span class="fx">${fxChips(fx)}</span></button>`;
  const stoves = STOVE.map((o) => {
    const dis = S.fuel < o.cost;
    return card("stove", o.id, o.title, dis ? "Not enough fuel." : o.desc, { fuel: -o.cost, warmth: o.heat - N.cold }, S.sel.stove === o.id, dis);
  }).join("");
  const full = S.battery >= BATTERY_MAX;
  const genDis = full || S.fuel - stove.cost < GEN.cost;
  const gens = card("gen", "off", "Leave it off", "The battery keeps what it has.", {}, !S.sel.gen, false)
    + card("gen", "on", "Run it for an hour", full ? "The battery is already full." : genDis ? "Not enough fuel left after the stove." : "Charges the battery your transmitter needs to ask for a repeat.", { fuel: -GEN.cost, battery: Math.min(GEN.charge, BATTERY_MAX - S.battery) }, S.sel.gen, genDis);
  const total = { fuel: -(stove.cost + (S.sel.gen ? GEN.cost : 0)), warmth: stove.heat - N.cold, battery: S.sel.gen ? Math.min(GEN.charge, BATTERY_MAX - S.battery) : 0 };
  setStage(`<div class="sectionhead"><h2>Night ${S.night}</h2><p>${N.sky} · ${minus(N.temp)} °C</p></div>
    <p class="tip">${STOVE_FLAVOR[S.night - 1]} Before the first call comes in, see to the stove and the generator.</p>
    <span class="label">The stove</span>
    <div class="choices">${stoves}</div>
    <span class="label">The generator</span>
    <div class="choices">${gens}</div>
    <div class="row"><button class="btn" type="button" data-act="listen">Start listening</button><span class="hint">Tonight:</span><span class="fx">${fxChips(total)}</span></div>`, scroll);
}

function selectStove(id) {
  S.sel.stove = id;
  const cost = STOVE.find((o) => o.id === id).cost;
  if (S.fuel - cost < GEN.cost) S.sel.gen = false;
  renderNightStart(false);
  focusFirst(`[data-act='stove'][data-id='${id}']`);
}

function selectGen(id) {
  S.sel.gen = id === "on";
  renderNightStart(false);
  focusFirst(`[data-act='gen'][data-id='${id}']`);
}

function listen() {
  const o = STOVE.find((x) => x.id === S.sel.stove);
  S.fuel -= o.cost + (S.sel.gen ? GEN.cost : 0);
  if (S.sel.gen) S.battery += GEN.charge;
  S.warmth += o.heat - NIGHTS[S.night - 1].cold;
  clampAll();
  if (S.warmth <= 0) return fail();
  S.phase = "radio";
  S.queue = SCRIPT[S.night - 1](S);
  S.extra = [];
  S.idx = 0;
  openMessage();
}

/* ---------- Transmissions ---------- */
const nextGap = (msg) => (msg.gaps ? Object.keys(msg.gaps).find((k) => !S.cur.fills[k]) || null : null);

function openMessage() {
  const msg = S.queue[S.idx];
  const level = {};
  const fills = {};
  if (msg.gaps) Object.entries(msg.gaps).forEach(([k, g]) => { level[k] = S.signal; if (S.signal >= 3) fills[k] = g.answer; });
  S.cur = { fills, level, clear: !!msg.gaps && S.signal >= 3, active: null, done: null, fresh: true, repeats: 0, asked: [] };
  S.cur.active = nextGap(msg);
  addTerms(msg.terms);
  chirp();
  renderMessage();
  focusFirst(".gap:not(.clear), .scale, [data-act='log'], [data-act='conf'], [data-act='reply'], [data-act='news'], [data-act='event']");
}

function renderMessage() {
  const msg = S.queue[S.idx];
  if (msg.kind === "event") return renderEvent(msg);
  if (msg.kind === "tune") return renderTune(msg);
  renderTx(msg);
}

function gapHtml(msg, k) {
  const g = msg.gaps[k];
  const c = S.cur;
  if (c.level[k] >= 3) return `<span class="gap clear">${esc(g.answer)}</span>`;
  const val = c.fills[k];
  const active = c.active === k && !c.done;
  if (val) {
    return `<button type="button" class="gap filled ${active ? "active" : ""}" data-act="gap" data-gap="${k}" ${c.done ? "disabled" : ""} aria-label="Your reading: ${esc(val)}. Change it.">${esc(val)}</button>`;
  }
  const heard = g.heard[c.level[k] - 1];
  const parts = heard.split("~");
  const inner = parts.map((p, i) => `${p ? `<span class="frag">${esc(p)}</span>` : ""}${i < parts.length - 1 ? `<span class="noise" aria-hidden="true">${noiseRun()}</span>` : ""}`).join("");
  return `<button type="button" class="gap ${active ? "active" : ""}" data-act="gap" data-gap="${k}" aria-label="Static. Heard ${esc(heard.replace(/~/g, "…"))}. Choose a word.">${inner}</button>`;
}

function renderTx(msg) {
  const c = S.cur;
  const fresh = c.fresh;
  let wi = 0;
  const words = (seg) => seg.split(/(\s+)/).map((p) => {
    if (!p.trim()) return p;
    if (!fresh || reduceMotion) return esc(p);
    return `<span class="w" style="animation-delay:${Math.min(wi++ * 22, 1400)}ms">${esc(p)}</span>`;
  }).join("");
  const body = msg.text.split(/(\{[a-z]\})/).map((seg) => {
    const m = seg.match(/^\{([a-z])\}$/);
    return m ? gapHtml(msg, m[1]) : words(seg);
  }).join("");
  c.fresh = false;

  const head = `<div class="tx-head">
    <span>RX ${fmtF(msg.freq || BAND.net)} MHz · ${msg.time}</span>
    <span class="route"><span class="call">${esc(msg.from)}</span><span aria-label="to">→</span><span class="call">${esc(msg.to)}</span></span>
    ${msg.fromNote ? `<span>${esc(msg.fromNote)}</span>` : ""}
    <span class="count">${msg.secret ? "Off the network" : `${S.idx + 1} of ${S.queue.length} tonight`}</span></div>`;

  let work;
  if (c.done) {
    work = `<div class="stamp">${esc(c.done.stamp)}</div>${doneHtml(c.done)}`;
  } else {
    const left = msg.gaps ? Object.keys(msg.gaps).filter((k) => !c.fills[k]).length : 0;
    const ready = left === 0;
    const wait = ready ? "" : `<span class="hint">${left === 1 ? "One gap" : left + " gaps"} of static left to fill.</span>`;
    const parts = [];
    if (c.clear) parts.push('<p class="tip">Your signal is clear tonight. Every word came through.</p>');
    else if (msg.tutorial) parts.push('<p class="tip"><b>Static ate part of this call.</b> The bold letters are what you caught. Pick the word that fits them and makes sense with the rest. Not sure? Ask them to say again. It costs one charge of battery.</p>');
    if (msg.faint && !c.clear) parts.push('<p class="tip">A weak handheld, far off. Use everything you know: the map, the codebook, tonight’s other calls.</p>');
    c.asked.forEach((a) => parts.push(`<p class="said">You: “Say again, word after ‘${esc(a.word)}’.” ${a.reply ? `${esc(a.who)}: “${esc(a.reply)}”` : `${esc(a.who)} repeats. More letters come through.`}</p>`));
    if (c.active) {
      const g = msg.gaps[c.active];
      parts.push(`<div><span class="label">What came through here?</span>
        <div class="opts" style="margin-top:6px">${shuffled(S, msg.id + c.active, g.options).map((o) => `<button type="button" class="opt" data-act="pick" data-word="${esc(o)}" aria-pressed="${c.fills[c.active] === o}">${esc(o)}</button>`).join("")}</div>
        ${sayAgainHtml(msg)}</div>`);
    } else if (msg.gaps && Object.keys(msg.gaps).some((k) => c.level[k] < 3)) {
      parts.push('<p class="tip">Tap a word you wrote in to change it, or to ask for a repeat.</p>');
    }
    if (msg.kind === "log") parts.push(`<div class="row"><button class="btn" type="button" data-act="log" ${ready ? "" : "disabled"}>Log it</button>${wait}</div>`);
    if (msg.kind === "relay") {
      parts.push(`<div><span class="label">Relay to ${esc(msg.to)}. How sure are you?</span>
        <div class="confs" style="margin-top:6px">${Object.entries(CONF).map(([k, v]) => `<button type="button" class="conf" data-act="conf" data-id="${k}" ${ready ? "" : "disabled"}><b>${esc(v.label)}</b><span>${esc(v.hint)}</span></button>`).join("")}</div>
        ${wait ? `<div style="margin-top:6px">${wait}</div>` : ""}</div>`);
    }
    if (msg.kind === "reply") {
      parts.push(`<div><span class="label">Your reply</span>
        <div class="replies" style="margin-top:6px">${shuffled(S, msg.id, msg.replies, (r) => r.id).map((r) => `<button type="button" class="reply" data-act="reply" data-id="${r.id}" ${ready ? "" : "disabled"}>${esc(r.text)}</button>`).join("")}</div>
        ${wait ? `<div style="margin-top:6px">${wait}</div>` : ""}</div>`);
    }
    if (msg.kind === "news") parts.push(`<div class="row"><button class="btn" type="button" data-act="news">${esc(msg.button)}</button></div>`);
    work = parts.join("");
  }

  setStage(`<article class="tx ${msg.faint ? "faint" : ""}">${head}
    <div class="tx-body"><p>${body}</p></div>
    <div class="tx-work">${work}</div></article>`, fresh);
}

function doneHtml(d) {
  const msg = S.queue[S.idx];
  const last = S.idx === S.queue.length - 1;
  const act = msg.secret ? "band" : "next";
  const label = msg.secret ? "Back to the dial" : last ? "Finish tonight’s calls" : "Next transmission";
  return `${d.answer ? `<p class="answer">You: “${esc(d.answer)}”</p>` : ""}
    ${(d.reveals || []).map((r) => `<p class="outcome tone-${r.tone}"><span class="label">What came of your call on night ${r.night}</span>${esc(r.outcome)}</p>`).join("")}
    ${d.note ? `<p class="tip">${esc(d.note)}</p>` : ""}
    <div class="row"><button class="btn" type="button" data-act="${act}">${label}</button></div>`;
}

function renderEvent(msg) {
  const c = S.cur;
  setStage(`<article class="event"><span class="label">${msg.time}</span><h3>${esc(msg.title)}</h3><p>${esc(msg.text)}</p>
    ${c.done ? `<div class="stamp">${esc(c.done.stamp)}</div>${doneHtml(c.done)}` : '<div class="row"><button class="btn" type="button" data-act="event">Let her in</button></div>'}
  </article>`, c.fresh);
  c.fresh = false;
}

/* ---------- Say again: spend a charge to hear a word more clearly ---------- */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function wordBefore(msg, k) {
  const last = msg.text.split(`{${k}}`)[0].replace(/\{[a-z]\}/g, " ").trim().split(/\s+/).pop() || "";
  return last.replace(/[^\p{L}\p{N}’']/gu, "") || "the break";
}

function sayAgainHtml(msg) {
  const c = S.cur;
  const usedUp = msg.repeatLimit !== undefined && c.repeats >= msg.repeatLimit;
  const flat = S.battery < 1;
  const note = usedUp ? msg.repeatDone || "They can’t repeat it again."
    : flat ? "Battery flat. Run the generator tomorrow night to recharge."
    : `Costs 1 charge. You have ${S.battery}.${msg.repeatNote ? " " + msg.repeatNote : ""}`;
  return `<div class="row" style="margin-top:10px"><button type="button" class="btn quiet" data-act="sayagain" ${usedUp || flat ? "disabled" : ""}>Say again, word after “${esc(wordBefore(msg, c.active))}”</button><span class="hint">${esc(note)}</span></div>`;
}

function sayAgain() {
  const msg = S.queue[S.idx];
  const c = S.cur;
  const k = c.active;
  if (!k || S.battery < 1 || (msg.repeatLimit !== undefined && c.repeats >= msg.repeatLimit)) return;
  S.battery -= 1;
  c.repeats += 1;
  c.level[k] = Math.min(3, c.level[k] + 1);
  const g = msg.gaps[k];
  const cleared = c.level[k] >= 3;
  const reply = !cleared ? "" : g.answer.includes(" ") ? `${cap(g.answer)}. I say again, ${g.answer}.` : `I spell: ${g.answer.toUpperCase().split("").join("-")}.`;
  c.asked.push({ word: wordBefore(msg, k), who: msg.voice || msg.from, reply });
  delete c.fills[k];
  if (cleared) { c.fills[k] = g.answer; c.active = nextGap(msg); }
  chirp();
  renderMessage();
  focusFirst(c.active ? ".opt" : "[data-act='log'], [data-act='conf'], [data-act='reply']");
}

function pick(word) {
  const msg = S.queue[S.idx];
  S.cur.fills[S.cur.active] = word;
  S.cur.active = nextGap(msg);
  renderMessage();
  focusFirst(S.cur.active ? ".opt" : "[data-act='log'], [data-act='conf'], [data-act='reply']");
}

function submit(kind, id) {
  const msg = S.queue[S.idx];
  const c = S.cur;
  let res;
  if (kind === "news") {
    const reveals = (msg.reveals || []).map((r) => {
      const entry = S.log.find((x) => x.id === r.ref);
      resolveLog(r.ref, r.outcome, r.tone);
      addTrust(r.delta, r.delta > 0 ? "People heard you right." : "Your words went wrong out there.");
      return { ...r, night: entry ? entry.night : S.night - 1 };
    });
    res = {
      stamp: msg.answer ? "Answered" : msg.secret ? "Heard" : "Passed on",
      log: msg.answer ? `Told Teo: “${msg.answer}”` : msg.secret ? `Heard ${msg.from} on ${fmtF(msg.freq)} MHz.` : "",
    };
    const extra = msg.onDone ? msg.onDone(S) : null;
    if (extra && extra.toast) toast(extra.toast);
    c.done = { stamp: res.stamp, reveals, answer: msg.answer };
  } else if (kind === "event") {
    res = msg.resolve(S);
    if (res.toast) toast(res.toast);
    c.done = { stamp: res.stamp };
  } else {
    res = msg.resolve(S, c.fills, id);
    if (res.toast) toast(res.toast);
    const note = kind === "relay" ? `Sent to ${msg.to}. You won’t know how it went until someone tells you.`
      : kind === "reply" ? "Her carrier drops out mid-word. Nothing more tonight." : "";
    c.done = { stamp: res.stamp, note };
  }
  addLog(msg, res);
  renderMessage();
  focusFirst("[data-act='next'], [data-act='band']");
}

function next() {
  S.idx++;
  if (S.idx < S.queue.length) return openMessage();
  startBand();
}

/* ---------- Morning and the day's one job ---------- */
function endNight() {
  S.report = [];
  if (NIGHTS[S.night - 1].storm && S.signal > 1) {
    S.signal -= 1;
    S.report.push({ tone: "bad", text: "Ice on the mast. The storm knocked your signal down a step." });
  }
  if (S.night === 5) return finish();
  S.phase = "morning";
  const need = S.wrenHere ? 2 : 1;
  if (S.food >= need) {
    S.food -= need; S.warmth += 4;
    S.report.push({ tone: "good", text: S.wrenHere ? "You and Wren share hot oats. +4 body heat." : "Hot oats on the stove. +4 body heat." });
  } else {
    S.food = 0; S.warmth -= 10;
    S.report.push({ tone: "bad", text: "Nothing left to eat. You go hungry. −10 body heat." });
  }
  clampAll();
  if (S.warmth <= 0) return fail();
  S.day = null;
  renderMorning();
}

function dayActions() {
  const list = DAY_ACTIONS.map((a) => ({ id: a.id, title: a.title, desc: a.desc(S), fx: a.effect(S), dis: a.disabled ? a.disabled(S) : "" }));
  if (S.night === 2 && S.flags.drop) {
    list.unshift({ id: "drop", title: `Go out to the ${S.flags.drop.site} for MAPLE’s crate`, desc: "MAPLE drops at first light. The wind takes anything left lying.", fx: { warmth: -8 }, extra: "Fuel and food, if it’s there", dis: "" });
  }
  if (S.flags.cache && !S.flags.cacheDug) {
    list.push({ id: "cache", title: `Dig at the ${S.flags.cache.stake} stake in the Hollow`, desc: "Aune’s old cache, if the trappers had it right.", fx: { warmth: -6 }, extra: "Fuel and food, if it’s there", dis: "" });
  }
  return list;
}

function renderMorning() {
  const N = NIGHTS[S.night - 1];
  const head = `<div class="sectionhead"><h2>Day ${S.night}</h2><p>Morning · ${minus(N.temp + 6)} °C</p></div>
    <ul class="report">${S.report.map((r) => `<li class="tone-${r.tone}">${esc(r.text)}</li>`).join("")}</ul>`;
  if (S.day) {
    setStage(`${head}<article class="event"><h3>${esc(S.day.title)}</h3><p>${esc(S.day.text)}</p><span class="fx">${fxChips(S.day.fx)}</span>
      <div class="row"><button class="btn" type="button" data-act="night">Start night ${S.night + 1}</button></div></article>`, false);
    focusFirst("[data-act='night']");
    return;
  }
  const T = NIGHTS[S.night];
  const cards = dayActions().map((a) => `<button class="choice" type="button" data-act="day" data-id="${a.id}" ${a.dis ? "disabled" : ""}>
    <span class="ct">${esc(a.title)}</span><span class="cd">${esc(a.dis || a.desc)}</span>
    <span class="fx">${a.extra ? `<span class="up">${esc(a.extra)}</span>` : ""}${fxChips(a.fx)}</span></button>`).join("");
  setStage(`${head}<p class="tip">One job before dark. The sky says tonight: ${esc(T.sky.toLowerCase())}, ${minus(T.temp)} °C.</p><div class="choices">${cards}</div>`);
  focusFirst(".choice:not([disabled])");
}

function doDay(id) {
  let title, text, fx;
  if (id === "drop") {
    const site = S.flags.drop.site;
    title = `Out to the ${site}`;
    if (S.flags.drop.ok) {
      fx = { fuel: 4, food: 3, battery: 2, warmth: -8 };
      text = `The crate is half buried ${V(S, "drop").on}, its orange flag snapping in the wind. Coal, oats, tinned fish, candles, and a charged battery pack.`;
      if (S.trust >= 2) { fx.warmth += 10; text += " Taped to the lid: “Heard you’ve been reliable. Coffee’s on me. M.”"; }
      S.flags.crate = "got";
    } else {
      fx = { warmth: -10 };
      text = `You search the ${site} until your hands go numb. Only drifts. Somewhere the wind is taking your crate apart.`;
      S.flags.crate = "missed";
    }
  } else if (id === "cache") {
    const { stake, ok } = S.flags.cache;
    S.flags.cacheDug = true;
    title = `The ${stake} stake`;
    fx = ok ? { fuel: 3, food: 1, warmth: -6 } : { warmth: -6 };
    text = ok ? `Under the ${stake} stake, a tarp. Under the tarp, two cans of kerosene and a tin of biscuits, and a note in Aune’s hand: “For whoever’s next. Keep the set warm.”`
      : `Nothing under the ${stake} stake but frozen moss. Somewhere in the Hollow, Aune’s cache keeps its secret.`;
  } else {
    const a = DAY_ACTIONS.find((x) => x.id === id);
    fx = a.effect(S); title = a.title;
    text = {
      wood: S.wrenHere ? "Wren works the other end of the saw. The stack by the stove is taller than either of you." : "You dig the pile out and stack it by the stove.",
      mast: "Forty rungs up in the wind. You re-seat the coax and knock the rime off the dipole.",
      rest: "You sleep, eat, and let the stove do its work.",
    }[id];
  }
  applyFx(fx);
  if (S.warmth <= 0) return fail();
  S.day = { title, text, fx };
  renderMorning();
}

/* ---------- Endings ---------- */
function finish() { S.phase = "end"; renderEnding(); }
function fail() { S.failed = true; S.phase = "end"; renderEnding(); }

function renderEnding() {
  if (S.failed) {
    setStage(`<section class="ending"><div class="sectionhead"><h2>Snowline goes quiet</h2><p>Night ${S.night}</p></div>
      <p class="lede">You couldn’t hold the cold off. On the last of the battery you call MAPLE, and at first light the plane takes you off the ridge. The set stays silent for the rest of the winter.</p>
      <p class="tip">Body heat runs down every night. The stove, breakfast and MAPLE’s crate are what hold it up.</p>
      <div class="row"><button class="btn" type="button" data-act="restart">Try the shift again</button><span class="hint">Your codebook notes stay.</span></div></section>`);
    focusFirst("[data-act='restart']");
    return;
  }
  const rep = shiftReport(S);
  const notes = S.terms.filter((id) => (S.notes[id] || "").trim());
  setStage(`<section class="ending">
    <div class="sectionhead"><h2>Shift report</h2><p>Snowline Relay · nights 1–5</p></div>
    <p class="lede">At first light, MAPLE’s engine comes up the valley. ${esc(rep.closing)}</p>
    <ul class="lines">${rep.lines.map((l) => `<li><span class="who">${esc(l.who)}</span><span class="tone-${l.tone}">${esc(l.text)}</span></li>`).join("")}
      <li><span class="who">You</span><span>Body heat ${S.warmth}, ${warmthLabel(S.warmth).toLowerCase()}. ${S.fuel} fuel and ${S.food} food left, battery at ${S.battery} of ${BATTERY_MAX}. The network calls you: ${trustLabel(S.trust).toLowerCase()}.</span></li>
      <li><span class="who">The band</span><span>You found ${S.found.length} of ${Object.keys(SECRETS).length} hidden signals.${S.found.length < Object.keys(SECRETS).length ? " The rest are still out there." : " Nothing on the band got past you."}</span></li></ul>
    ${notes.length ? `<div><span class="label">Your codebook</span><ul class="report" style="margin-top:6px">${notes.map((id) => `<li><b>${esc(TERMS[id].term)}</b>: <span class="notes-recap">${esc(S.notes[id])}</span></li>`).join("")}</ul></div>` : ""}
    <div class="row"><button class="btn" type="button" data-act="restart">Play the shift again</button><span class="hint">Try a different call and see what changes.</span></div>
  </section>`);
  focusFirst("[data-act='restart']");
}

/* ---------- Wiring and boot ---------- */
function startGame() {
  S = newState(S ? S.notes : undefined);
  prevGauge = {};
  showTab(currentTab);
  startNight();
}

function wire() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === "start" || act === "restart" || act === "confirmnew") startGame();
    else if (act === "resume") resumeShift();
    else if (act === "newshift") { $("#resume-row").hidden = true; $("#confirm-row").hidden = false; focusFirst("[data-act='confirmnew']"); }
    else if (act === "keepshift") { $("#confirm-row").hidden = true; $("#resume-row").hidden = false; focusFirst("[data-act='resume']"); }
    else if (act === "stove") selectStove(b.dataset.id);
    else if (act === "gen") selectGen(b.dataset.id);
    else if (act === "listen") listen();
    else if (act === "sayagain") sayAgain();
    else if (act === "tune") tuneTo(S.dial + Number(b.dataset.step));
    else if (act === "scan") scanBand();
    else if (act === "listenhere") listenHere();
    else if (act === "tunelisten") tuneListen();
    else if (act === "band") { S.phase = "band"; renderBand(true); }
    else if (act === "turnin") turnIn();
    else if (act === "gap") { S.cur.active = b.dataset.gap; renderMessage(); focusFirst(".opt"); }
    else if (act === "pick") pick(b.dataset.word);
    else if (act === "log") submit("log");
    else if (act === "conf") submit("relay", b.dataset.id);
    else if (act === "reply") submit("reply", b.dataset.id);
    else if (act === "news") submit("news");
    else if (act === "event") submit("event");
    else if (act === "next") next();
    else if (act === "day") doDay(b.dataset.id);
    else if (act === "night") startNight();
  });
  document.addEventListener("input", (e) => {
    const id = e.target.dataset && e.target.dataset.note;
    if (id) { S.notes[id] = e.target.value; saveNotes(); }
  });
  ["map", "codebook", "log"].forEach((t) => $("#tab-" + t).addEventListener("click", () => showTab(t)));
  $("#sound").addEventListener("click", toggleSound);
}

/* When the artifact is republished while open, the viewer hands the old page's
   snapshot to the new one, so a shift in progress carries straight over. */
function start(data) {
  wire();
  wireDial();
  let restored = false;
  if (data && data.save) { try { restore(data.save); restored = true; } catch (e) { restored = false; } }
  if (!restored) { S = newState(); renderIntro(); }
  setupSnow();
  startFlicker();
}

const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ save: S && S.phase !== "intro" ? serialize() : null }));
if (hot && hot.ready) hot.ready(start);
else start((hot && hot.data) || {});
