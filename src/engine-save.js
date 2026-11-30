/* ================= Saving: the shift survives a closed tab ================= */

const SAVE_KEY = "snowline-save";
const SAVE_VERSION = 1;

/* Everything in S is plain data except the night's queue of messages, which holds
   functions. The queue is rebuilt from SCRIPT (and any hidden signal heard tonight)
   when a save is restored. */
function serialize() {
  const { queue, ...rest } = S;
  return { v: SAVE_VERSION, S: JSON.parse(JSON.stringify(rest)) };
}

function saveGame() {
  if (!S || S.phase === "intro") return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); } catch (e) { /* storage unavailable: play on without saving */ }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== SAVE_VERSION || !data.S || data.S.phase === "end") return null;
    return data;
  } catch (e) { return null; }
}

function saveSummary(s) {
  const where = s.phase === "morning" ? `Day ${s.night}, morning`
    : s.phase === "stove" ? `Night ${s.night} of 5, before the first call`
    : s.phase === "band" ? `Night ${s.night} of 5, after the last call`
    : `Night ${s.night} of 5, during the calls`;
  return `${where} · body heat ${s.warmth} · ${s.fuel} fuel · ${s.food} food`;
}

function restore(data) {
  S = data.S;
  S.notes = { ...(S.notes || {}), ...loadNotes() };
  S.extra = S.extra || [];
  S.queue = [];
  if (S.phase === "radio" || S.phase === "band") {
    S.queue = SCRIPT[S.night - 1](S);
    S.extra.forEach((id) => {
      const m = SECRETS[S.night] && SECRETS[S.night](S);
      if (m && m.id === id) S.queue.push(m);
    });
  }
  prevGauge = {};
  showTab(currentTab);
  if (S.phase === "stove") return renderNightStart(true);
  if (S.phase === "radio") {
    if (!S.cur || S.idx >= S.queue.length) return startBand();
    S.cur.fresh = true;
    return renderMessage();
  }
  if (S.phase === "band") return renderBand(true);
  if (S.phase === "morning") return renderMorning();
  return renderEnding();
}

function resumeShift() {
  const data = loadSave();
  if (!data) return startGame();
  try { restore(data); } catch (e) {
    try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
    S = newState(S ? S.notes : undefined);
    renderIntro();
    toast("That save couldn’t be read, so it was cleared. Start a new shift.");
  }
}
