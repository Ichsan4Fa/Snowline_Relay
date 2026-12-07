/* ================= Story content: five nights at Snowline ================= */

const NIGHTS = [
  { sky: "Clear and still", temp: -18, cold: 17 },
  { sky: "Wind rising from the north", temp: -21, cold: 20 },
  { sky: "Storm over Halvard", temp: -29, cold: 32, storm: true },
  { sky: "Storm passed, bitter calm", temp: -24, cold: 22 },
  { sky: "Clear as glass", temp: -15, cold: 15 },
];

const START = { fuel: 5, food: 2, warmth: 64, signal: 1, trust: 0, battery: 3 };
const BATTERY_MAX = 6;
const GEN = { cost: 1, charge: 3 }; // an hour of generator: 1 fuel for 3 charges
const BAND = { min: 4150, max: 4300, net: 4215 }; // the dial, in kHz; the network channel is 4.215 MHz
const SCAN_COST = 4; // body heat lost sitting up to sweep the band

const CONF = {
  confirmed: { label: "Send as confirmed", short: "Confirmed", hint: "They act on it at once." },
  probable: { label: "Send as probable", short: "Probable", hint: "They act, knowing it could be wrong." },
  verify: { label: "Send with “please verify”", short: "Please verify", hint: "They wait for a repeat. Safe, but slow." },
};

const trustDelta = (conf, ok) =>
  conf === "confirmed" ? (ok ? 2 : -2) : conf === "probable" ? (ok ? 1 : -1) : 0;

const TERMS = {
  spine: { term: "the spine", who: "Aune’s note", line: "Ridge trail from Snowline down to Kessel. Passes the old fire tower. Stays off the lake the whole way.", seeded: true },
  cairns: { term: "the cairns", who: "Aune’s note", line: "Stone piles every hundred paces along the spine. Follow them uphill and you reach the station door.", seeded: true },
  sayagain: { term: "say again", who: "Aune’s note", line: "Ask for a repeat. Name the word before the part you lost: “say again, word after ‘the’.” Every repeat costs a charge of battery.", seeded: true },
  strip: { term: "the strip", who: "MAPLE", line: "Wind kept me on the strip again." },
  firstlight: { term: "first light", who: "MAPLE", line: "I only fly at first light. By noon the gusts off Halvard would flip me." },
  kettle: { term: "the kettle’s singing", who: "OTTER", line: "The kettle’s been singing since dark, loudest by the inlet." },
  shanty: { term: "the shanty", who: "OTTER", line: "I’ll be out at the shanty tomorrow, pulling the last nets before the ice goes." },
  glass: { term: "the glass is falling", who: "HEARTH", line: "The glass is falling fast: 971 tonight and still dropping." },
  digin: { term: "dig in", who: "MAPLE", line: "Get out of the wind, dig in, and walk at first light, not before." },
};

/* ---------------- Per-run variation ----------------
   Each shift rolls a seed. The seed picks where MAPLE drops the crate, what Bo leaves on
   the ice, the colour of Aune's cache stake, and where the hidden signals sit on the dial.
   Index 0 of every list is the original story, so saves from before variation still load. */
const VARIANTS = {
  drop: [
    { site: "saddle", on: "on the saddle", text: "I’ll drop it on the {a}, the flat ground {b} of your mast.",
      a: { answer: "saddle", options: ["hollow", "shelf", "saddle"], heard: ["~l~", "sa~le"] },
      b: { answer: "north", options: ["south", "north", "east"], heard: ["~th", "no~h"] } },
    { site: "hollow", on: "in the hollow", text: "I’ll drop it in the {a}, the dip {b} of your mast where the wind can’t get at it.",
      a: { answer: "hollow", options: ["hollow", "shelf", "saddle"], heard: ["~l~", "ho~ow"] },
      b: { answer: "west", options: ["east", "west", "north"], heard: ["~st", "we~"] } },
    { site: "shelf", on: "on the shelf", text: "I’ll drop it on the {a}, the ledge {b} of your mast, above the lake.",
      a: { answer: "shelf", options: ["hollow", "shelf", "saddle"], heard: ["~l~", "sh~f"] },
      b: { answer: "east", options: ["west", "east", "south"], heard: ["~st", "ea~"] } },
  ],
  item: [
    { word: "shanty", bo: "I’ll be out at the shanty tomorrow, pulling the last nets before the ice goes.",
      gap: { answer: "shanty", options: ["snares", "sledge", "shanty"], heard: ["s~a~", "sha~"] } },
    { word: "sledge", bo: "I’ll be out on the ice with the sledge tomorrow, hauling in the last nets before it goes.",
      gap: { answer: "sledge", options: ["snares", "shanty", "sledge"], heard: ["s~e~", "sle~"] } },
    { word: "tent", bo: "I’ll be out in the fishing tent on the ice tomorrow, pulling the last nets before it goes.",
      gap: { answer: "tent", options: ["traps", "tarp", "tent"], heard: ["t~", "te~"] } },
  ],
  stake: [
    { color: "red", gap: { answer: "red", options: ["bent", "red", "last"], heard: ["~e~", "re~"] } },
    { color: "yellow", gap: { answer: "yellow", options: ["bent", "yellow", "last"], heard: ["~e~", "ye~"] } },
    { color: "orange", gap: { answer: "orange", options: ["bent", "orange", "last"], heard: ["~n~", "or~"] } },
  ],
  wren: [4262, 4248, 4284], // all above the network channel: "somewhere higher up the band"
  s1: [4172, 4163, 4191],
  s2: [4158, 4236, 4274],
  s4: [4290, 4181, 4252],
  s5: [4236, 4269, 4166],
};

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rollVariant(seed) {
  const r = mulberry32(seed);
  const v = {};
  Object.keys(VARIANTS).forEach((key) => { v[key] = Math.floor(r() * VARIANTS[key].length); });
  return v;
}

const V = (S, key) => VARIANTS[key][(S.v && S.v[key]) || 0];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* A stable per-run order, so options never sit in the same place two shifts running. */
const shuffled = (S, key, list, idOf = (x) => x) =>
  [...list].sort((x, y) => hashStr(`${S.seed}|${key}|${idOf(x)}`) - hashStr(`${S.seed}|${key}|${idOf(y)}`));

/* heard[0] is what comes through at signal R2, heard[1] at R3. At R4 the word is clear.
   "~" marks a burst of static. */

const SCRIPT = [
  /* ---------------- Night 1 ---------------- */
  (S) => [
    {
      id: "n1-maple", from: "MAPLE", to: "SNOWLINE", time: "21:10", kind: "log", tutorial: true,
      text: "MAPLE to Snowline. Wind kept me on the strip again. I only fly at first light. By noon the gusts off Halvard would flip me. Your crate goes up {a}. I’ll call the drop site tomorrow night. MAPLE out.",
      gaps: { a: { answer: "day after tomorrow", options: ["tomorrow at dusk", "day after tomorrow", "late tomorrow night"], heard: ["~ ~mor~", "da~ after tom~"] } },
      terms: ["strip", "firstlight"],
      resolve: (S, f) => {
        S.flags.crateDay = f.a;
        return { stamp: "Logged", log: `Crate goes up ${f.a}.` };
      },
    },
    {
      id: "n1-otter", from: "OTTER", to: "HEARTH", time: "22:35", kind: "relay",
      text: "Otter for Hearth. Tell Odile not to cross tomorrow. The kettle’s been singing since dark, loudest by the inlet. She should come round by the {a}, even if it takes her till noon. Gran can wait that long for her pills. Otter out.",
      gaps: { a: { answer: "spine", options: ["shore", "spine", "slope"], heard: ["s~e", "sp~"] } },
      terms: ["kettle"],
      resolve: (S, f, conf) => {
        S.flags.odile = { ok: f.a === "spine", conf, word: f.a };
        return { stamp: `Relayed · ${CONF[conf].short}`, log: `Odile should come round by the ${f.a}.`, pending: true };
      },
    },
  ],

  /* ---------------- Night 2 ---------------- */
  (S) => {
    const o = S.flags.odile;
    const res = o.conf === "verify" ? "late" : o.ok ? "safe" : "soaked";
    S.flags.odileResult = res;
    const IT = V(S, "item");
    const D = V(S, "drop");
    const news = {
      safe: `Otter for Hearth. Odile walked in at noon by the spine, cold and grinning. Gran’s had her pills and is giving orders again. Odile stays with us tonight. ${IT.bo} Otter out.`,
      late: `Otter for Hearth. Odile never came. Did my message get through? Plainly, then: the ice is bad, come by the spine. Gran had a rough night. ${IT.bo} Otter out.`,
      soaked: `Otter for Hearth. Odile took the ${o.word} like you said. It brought her down by the inlet, and the ice gave way. She went in to the waist. Pip and I got her out and dry by the stove, but the pills went down with the sled. Ask Teo to send more on the plane. ${IT.bo} Otter out.`,
    };
    return [
      {
        id: "n2-otter", from: "OTTER", to: "HEARTH", time: "20:40", kind: "news", button: "Pass it on to Hearth",
        text: news[res], terms: IT.word === "shanty" ? ["shanty"] : [],
        reveals: [{
          ref: "n1-otter", delta: trustDelta(o.conf, o.ok), tone: res === "safe" ? "good" : res === "late" ? "mid" : "bad",
          outcome: { safe: "Odile came by the spine and reached Gran safely.", late: "Odile waited for a repeat. Gran’s pills are a day late.", soaked: "Odile went through the ice by the inlet. The pills were lost." }[res],
        }],
      },
      {
        id: "n2-maple", from: "MAPLE", to: "SNOWLINE", time: "21:50", kind: "log",
        text: `MAPLE to Snowline. Crate goes up at first light tomorrow. ${D.text} Be out there quick. The wind takes anything left lying. MAPLE out.`,
        gaps: { a: D.a, b: D.b },
        resolve: (S, f) => {
          S.flags.drop = { site: f.a, ok: f.a === D.site };
          return { stamp: "Logged", log: `Crate drops at the ${f.a}, ${f.b} of the mast, at first light.` };
        },
      },
      {
        id: "n2-hearth", from: "HEARTH", to: "OTTER", time: "23:15", kind: "relay",
        text: `Hearth for Otter. Teo here, minding the clinic. The glass is falling fast: 971 tonight and still dropping. A storm comes over Halvard tomorrow night. Get your {a} off the ice before dark tomorrow. ${res === "late" ? "Odile will come by the spine once it clears." : "Keep Odile with you till it passes."} Hearth out.`,
        gaps: { a: IT.gap },
        terms: ["glass"],
        resolve: (S, f, conf) => {
          S.flags.shanty = { ok: f.a === IT.word, conf, word: f.a };
          return { stamp: `Relayed · ${CONF[conf].short}`, log: `Get the ${f.a} off the ice before the storm.`, pending: true };
        },
      },
    ];
  },

  /* ---------------- Night 3: the storm ---------------- */
  (S) => {
    const crate = S.flags.crate;
    const crateLine = crate === "got" ? "Glad the crate found you."
      : crate === "missed" ? `Sorry you couldn’t find the crate. I put it right ${V(S, "drop").on}.`
      : "You never called the crate in. The wind will have it by now.";
    return [
      {
        id: "n3-maple", from: "MAPLE", to: "SNOWLINE", time: "20:05", kind: "log",
        text: `MAPLE to Snowline. Storm’s on top of us here. Grounded till it clears. ${crateLine} If anyone’s caught out on your side of the ridge, tell them: get out of the {a}, dig in, and walk at first light, not before. MAPLE out.`,
        gaps: { a: { answer: "wind", options: ["woods", "wind", "snow"], heard: ["w~", "wi~"] } },
        terms: ["digin"],
        resolve: () => ({ stamp: "Logged", log: "Storm advice: get out of the wind, dig in, walk at first light." }),
      },
      {
        id: "n3-tune", kind: "tune", title: "A voice at the edge of the band", time: "23:41", target: V(S, "wren"),
        text: "Between gusts, a thin voice cuts in and out. It isn’t on the network channel. Someone is calling on a handheld, somewhere higher up the band. Find them.",
      },
      {
        id: "n3-wren", from: "UNKNOWN", fromNote: "weak handheld", to: "ANY STATION", time: "23:48", kind: "reply", faint: true, freq: V(S, "wren"),
        voice: "The weak voice", repeatLimit: 1,
        repeatNote: "Her handheld is dying. She can manage one repeat at most.",
        repeatDone: "No more repeats. Her battery can’t take another.",
        text: "…any station, any station… this is Wren, snow survey out of Kessel… broke a ski coming off the ridge… I’m under the old {a}… the cab’s still got half a roof… I can see a big {b} below me, flat and white… I could cut straight across it to the lights on the far side… battery’s going… please…",
        gaps: {
          a: { answer: "tower", options: ["inlet", "tower", "cairns"], heard: ["~e~", "to~"] },
          b: { answer: "lake", options: ["lane", "lake", "field"], heard: ["l~", "la~e"] },
        },
        replies: [
          { id: "walk", text: "Stay in the tower cab tonight. At first light, follow the cairns north along the spine to Snowline." },
          { id: "lake", text: "Cut across the lake to the lights. That’s Otter’s camp, the shortest way." },
          { id: "kessel", text: "Head down the valley to Kessel now, before the storm gets worse." },
        ],
        resolve: (S, f, choice) => {
          S.flags.wren = choice;
          const r = SCRIPT_REPLIES[choice];
          return { stamp: "Replied", log: `Told Wren: “${r}”`, pending: true };
        },
      },
    ];
  },

  /* ---------------- Night 4: after the storm ---------------- */
  (S) => {
    const list = [];
    const w = S.flags.wren;
    if (w === "walk") {
      list.push({
        id: "n4-knock", kind: "event", title: "A knock at the door", time: "18:20",
        text: "Just after dark, someone knocks. A woman in a red survey jacket, one ski over her shoulder, frost in her eyelashes. “Snowline? I sheltered in the tower like you said, and followed the cairns up at first light.” She has two ration bars in her pack, and she knows her way around an antenna.",
        resolve: (S) => {
          S.food += 2;
          S.wrenHere = true;
          const fixed = S.signal < 3;
          S.signal = Math.min(3, S.signal + 1);
          return { stamp: "Wren is in", log: "Wren reached the station.", toast: `Wren is safe. +2 food${fixed ? ", and she straightens the iced mast" : ""}.` };
        },
      });
    }
    const s = S.flags.shanty;
    const res = s.conf === "verify" ? "cautious" : s.ok ? "saved" : "lost";
    S.flags.shantyResult = res;
    const it = V(S, "item").word;
    const head = {
      saved: `Otter for Hearth. Storm’s through. We dragged the ${it} up the bank before dark, so there’ll be fish this spring. Tell Teo thanks, and Snowline too.`,
      cautious: `Otter for Hearth. Storm’s through. Snowline said to verify, and I couldn’t raise anyone before the wind came. I brought the nets in and left the ${it}. Found what was left of it on the far shore this morning.`,
      lost: `Otter for Hearth. Storm’s through. I spent the day bringing in the ${s.word} like you said. The ${it} went in the night. Found what was left of it on the far shore this morning.`,
    }[res];
    const wrenLine = w === "lake" ? " And we pulled a stranger out of the inlet at first light. Said Snowline told her to cross. She’s by our stove now and won’t feel her toes for a week." : "";
    const odileLine = S.flags.odileResult === "late" ? "" : " Odile heads home over the spine tomorrow.";
    const reveals = [{
      ref: "n2-hearth", delta: trustDelta(s.conf, s.ok), tone: res === "saved" ? "good" : res === "cautious" ? "mid" : "bad",
      outcome: { saved: `Bo got the ${it} off the ice in time.`, cautious: `Bo waited for a repeat that never came. The ${it} is gone.`, lost: `Bo pulled in the wrong thing. The storm took the ${it}.` }[res],
    }];
    if (w === "lake") reveals.push({ ref: "n3-wren", delta: -1, tone: "bad", outcome: "Wren went through the ice at the inlet. Otter pulled her out." });
    list.push({ id: "n4-otter", from: "OTTER", to: "HEARTH", time: "20:30", kind: "news", button: "Pass it on to Hearth", text: head + wrenLine + odileLine + " Otter out.", reveals });

    const answer = {
      walk: { text: "She’s here at Snowline. Safe, warm, and eating my oats.", delta: 2, tone: "good", outcome: "Wren followed the cairns to your door." },
      lake: { text: "Otter has her. She came across the ice and went through at the inlet, but she’s alive.", delta: 0, tone: "bad", outcome: "Wren is recovering at Otter’s camp." },
      kessel: { text: "I heard her two nights ago at the old tower. I told her to head down to Kessel.", delta: -1, tone: "bad", outcome: "Wren headed into the storm. Kessel is sending a search party." },
    }[w];
    list.push({
      id: "n4-hearth", from: "HEARTH", to: "ALL STATIONS", time: "22:05", kind: "news", button: "Answer Teo", answer: answer.text,
      text: "Hearth for all stations. Teo again. The snow survey says one of theirs is overdue: Wren Aalto, last heard near the spine two days ago. Has anyone heard her? Hearth out.",
      reveals: w === "lake" ? [] : [{ ref: "n3-wren", delta: answer.delta, tone: answer.tone, outcome: answer.outcome }],
    });
    return list;
  },

  /* ---------------- Night 5 ---------------- */
  (S) => {
    const found = S.flags.wren === "kessel" ? " Kessel says they found the survey girl at dawn, dug into a snow hole below the tower. Frostbitten, but talking." : "";
    return [
      {
        id: "n5-maple", from: "MAPLE", to: "SNOWLINE", time: "21:00", kind: "log",
        text: `MAPLE to Snowline. Sky’s clean as glass.${found} I’m flying a relief run at {a}: fuel and food for you, pills for Hearth, and new coax for that mast. Hold on one more night. MAPLE out.`,
        gaps: { a: { answer: "first light", options: ["last light", "first light", "noon"], heard: ["~st light", "fir~"] } },
        resolve: (S, f) => ({ stamp: "Logged", log: `Relief run at ${f.a}.` }),
      },
      {
        id: "n5-otter", from: "OTTER", to: "SNOWLINE", time: "22:40", kind: "news", button: "Sign off",
        text: S.trust >= 4
          ? "Otter to Snowline, just for you this time. Pip says she’s naming the new pup Snowline. I told her that’s a terrible name for a dog. She won’t budge. Thank you for this week. Otter out."
          : "Otter to Snowline. Quiet night at last. Plane’s coming. Thanks for keeping the set warm. Otter out.",
      },
    ];
  },
];

const SCRIPT_REPLIES = {
  walk: "Stay in the tower cab tonight. At first light, follow the cairns north along the spine to Snowline.",
  lake: "Cut across the lake to the lights. That’s Otter’s camp, the shortest way.",
  kessel: "Head down the valley to Kessel now, before the storm gets worse.",
};

/* ---------------- Hidden signals: one per night, found only by scanning the band ---------------- */
const SECRETS = {
  1: (S) => ({
    id: "s1-kessel", secret: true, freq: V(S, "s1"), from: "KESSEL RADIO", to: "ALL LISTENERS", time: "00:20", kind: "news", button: "Listen a while",
    text: "…and that was the Lund family on accordion, recorded at the summer dance. Now the lost and found. A red mitten at the clinic. And Mrs Sund’s goat is missing again. If you see a goat on the ice, it is Mrs Sund’s goat. Good night, Kessel. Keep your stoves lit.",
    onDone: (S) => { S.warmth += 4; clampAll(); return { toast: "Music on the ridge. +4 body heat." }; },
  }),
  2: (S) => ({
    id: "s2-lynx", secret: true, freq: V(S, "s2"), from: "LYNX", to: "MARTEN", time: "00:45", kind: "log", repeatLimit: 0,
    repeatDone: "They don’t know you’re listening. You can’t ask for a repeat.",
    text: "…Marten, you awake? I’m telling you, Aune left a cache up there before he quit. In the Hollow below Snowline, under the {a} stake. He painted it so he could find it in a whiteout. Two cans of kerosene and a tin of biscuits, if the foxes haven’t been at it. Nah, the new one up there wouldn’t know. Lynx out.",
    gaps: { a: V(S, "stake").gap },
    resolve: (S, f) => {
      S.flags.cache = { stake: f.a, ok: f.a === V(S, "stake").color };
      return { stamp: "Noted", log: `Aune’s cache: in the Hollow, under the ${f.a} stake.`, toast: "New day job: dig out Aune’s cache." };
    },
  }),
  4: (S) => ({
    id: "s4-pip", secret: true, freq: V(S, "s4"), from: "PIP", to: "ANYONE", time: "00:10", kind: "news", button: "Smile and sign off",
    text: {
      walk: "Hello? Hello? This is Pip on my walkie-talkie. Is the survey lady with you? I found her other ski on the ice! I’m keeping it safe for her. Over and out. Wait. Over.",
      lake: "Hello? This is Pip. The survey lady is asleep by our stove. Her feet are very cold, so I gave her my socks. Dad says I mustn’t use the radio. Over and out.",
      kessel: "Hello? This is Pip. Did they find the survey lady? Dad won’t tell me. I hope she’s somewhere warm. Over.",
    }[S.flags.wren],
    onDone: (S) => { S.warmth += 4; clampAll(); return { toast: "Pip’s voice warms the room. +4 body heat." }; },
  }),
  5: (S) => ({
    id: "s5-maple", secret: true, freq: V(S, "s5"), from: "MAPLE", to: "MAINTENANCE", time: "00:30", kind: "news", button: "Pretend you didn’t hear",
    text: "…oh the wind won’t blow and the plane won’t go, and the coffee’s gone cold again… hm hm hmm… Oh. Is this thing keyed? This is the maintenance channel, Snowline, and you didn’t hear any of that. Wheels up at first light. MAPLE out.",
    onDone: (S) => { S.warmth += 4; clampAll(); return { toast: "You laugh out loud. +4 body heat." }; },
  }),
};

/* ---------------- Day actions ---------------- */
const DAY_ACTIONS = [
  {
    id: "wood", title: "Dig out the woodpile",
    desc: (S) => S.wrenHere ? "Wren takes the other saw. The drift over the pile is waist deep." : "The drift over the pile is waist deep. Slow, cold work.",
    effect: (S) => S.wrenHere ? { fuel: 5, warmth: -6 } : { fuel: 3, warmth: -6 },
  },
  {
    id: "mast", title: "Climb the mast and fix the antenna",
    desc: () => "Better signal tonight: more of every word comes through the static.",
    effect: () => ({ signal: 1, warmth: -10 }),
    disabled: (S) => S.signal >= 3 ? "The antenna is already at its best." : "",
  },
  {
    id: "rest", title: "Rest by the stove",
    desc: () => "Feed the stove through the day and get your hands working again.",
    effect: () => ({ fuel: -1, warmth: 12 }),
    disabled: (S) => S.fuel < 1 ? "No fuel to spare." : "",
  },
];

/* ---------------- Shift report ---------------- */
function shiftReport(S) {
  const lines = [];
  const od = S.flags.odileResult;
  lines.push({ who: "Odile", tone: od === "safe" ? "good" : od === "late" ? "mid" : "bad",
    text: od === "safe" ? "Came round by the spine and reached Gran with the pills."
      : od === "late" ? "Waited for a repeat. Gran’s pills came a day late."
      : "Went through the ice by the inlet. Bo and Pip pulled her out. The pills were lost." });
  const sh = S.flags.shantyResult;
  const it = V(S, "item").word;
  lines.push({ who: `Bo’s ${it}`, tone: sh === "saved" ? "good" : sh === "cautious" ? "mid" : "bad",
    text: sh === "saved" ? "Safe on the bank, ready for spring."
      : sh === "cautious" ? `The nets are in. The ${it} is gone.`
      : `Bo spent the day on the ${S.flags.shanty.word}. The storm took the ${it}.` });
  const w = S.flags.wren;
  lines.push({ who: "Wren", tone: w === "walk" ? "good" : "bad",
    text: w === "walk" ? "Sheltered in the tower and followed the cairns to your door."
      : w === "lake" ? "Crossed the singing ice and went through at the inlet. Otter pulled her out."
      : "Went down into the storm. Kessel found her in a snow hole, frostbitten." });
  const c = S.flags.crate;
  lines.push({ who: "MAPLE’s crate", tone: c === "got" ? "good" : c === "missed" ? "bad" : "mid",
    text: c === "got" ? `Found ${V(S, "drop").on}, right where MAPLE said.`
      : c === "missed" ? `You searched the ${S.flags.drop.site}. The crate was ${V(S, "drop").on}.`
      : "You never went out for it. The wind took it." });
  const good = lines.filter((l) => l.tone === "good").length;
  const closing = good === 4 ? "Every message reached the person who needed it."
    : good >= 2 ? "Some messages landed. Some went wrong in the static."
    : "A hard week on the ridge. Spring will be quieter.";
  return { lines, closing };
}
