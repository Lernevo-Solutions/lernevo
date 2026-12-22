import { useState, useEffect, useRef, useCallback } from "react";
import "./Edit.css";
import { publishCourse } from "./PublishCourse";
import { Logo, BrandName, BrandEditor, LogoPanel, EditableBrand, useBrand } from "./Logo";   // editable logo (Logo.js + Logo.css)

/* =========================================================
   Course editor  (Course structure · slide canvas · properties)
   Usage (from course.js):
     <Edit course={course} onBack={...} onPreview={...} />
   ========================================================= */

const SAMPLE_VIDEO = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

/* ---------- icons ---------- */
const P = {
  back: "M19 12H5|M11 6l-6 6 6 6",
  next: "M5 12h14|M13 6l6 6-6 6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M12 15a3 3 0 100-6 3 3 0 000 6z",
  dl: "M12 4v12|M7 11l5 5 5-5|M4 20h16",
  send: "M4 12l16-8-6 16-3-7z",
  plus: "M12 5v14|M5 12h14",
  copy: "M9 9h11v11H9z|M5 15V4h11",
  trash: "M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  undo: "M9 14L4 9l5-5|M4 9h10a6 6 0 010 12h-3",
  redo: "M15 14l5-5-5-5|M20 9H10a6 6 0 000 12h3",
  bold: "M7 5h6a3.5 3.5 0 010 7H7z|M7 12h7a3.5 3.5 0 010 7H7z",
  ital: "M10 5h8|M6 19h8|M14 5l-4 14",
  aL: "M4 6h16|M4 10h10|M4 14h16|M4 18h10",
  aC: "M4 6h16|M7 10h10|M4 14h16|M7 18h10",
  aR: "M4 6h16|M10 10h10|M4 14h16|M10 18h10",
  image: "M3 5h18v14H3z|M3 16l5-5 4 4 3-3 6 6",
  play: "M6 4l14 8-14 8z",
  check: "M5 12l5 5L20 7",
  x: "M6 6l12 12|M18 6L6 18",
  text: "M5 6V4h14v2|M12 4v16|M9 20h6",
  layout: "M3 4h18v16H3z|M3 10h18|M10 10v10",
  pal: "M12 3a9 9 0 100 18 2 2 0 002-2c0-1-1-1.5-1-2.5S14 15 15 15h2a4 4 0 004-4 9 9 0 00-9-8z",
  note: "M5 4h14v16H5z|M9 9h6|M9 13h6",
  swap: "M7 7h13|M16 3l4 4-4 4|M17 17H4|M8 13l-4 4 4 4",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18z|M9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1-1.5 2|M12 17h.01",
  mic: "M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3z|M5 11a7 7 0 0014 0|M12 18v3",
  speaker: "M4 9v6h4l5 4V5L8 9z|M16 8a5 5 0 010 8|M18.5 5.5a9 9 0 010 13",
  stop: "M6 6h12v12H6z",
  upload: "M12 16V4|M7 9l5-5 5 5|M4 20h16",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z|M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18z|M12 7v5l3 2",
  lock: "M6 11h12v9H6z|M8 11V8a4 4 0 018 0v3",
  bulb: "M9 18h6|M10 21h4|M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z",
  target: "M12 21a9 9 0 100-18 9 9 0 000 18z|M12 16a4 4 0 100-8 4 4 0 000 8z|M12 12h.01",
  cols: "M3 5h18v14H3z|M12 5v14",
  list: "M9 6h11|M9 12h11|M9 18h11|M4 6l1 1 2-2|M4 12l1 1 2-2|M4 18l1 1 2-2",
  award: "M12 14a5 5 0 100-10 5 5 0 000 10z|M8.5 13.5L7 21l5-3 5 3-1.5-7.5",
  heart: "M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z",
  pcheck: "M12 21a9 9 0 100-18 9 9 0 000 18z|M8 12l3 3 5-6",
  pplay: "M12 21a9 9 0 100-18 9 9 0 000 18z|M10 8.5l5 3.5-5 3.5z",
  grip: "M9 6h.01|M15 6h.01|M9 12h.01|M15 12h.01|M9 18h.01|M15 18h.01",
  dots: "M5 12h.01|M12 12h.01|M19 12h.01",
};
const Ic = ({ n, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {P[n].split("|").map((d, i) => <path key={i} d={d} />)}
  </svg>
);

/* ---------- small helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, parseInt(v, 10) || 0));

/* ---------- voice / narration ---------- */
// mode: "none" | "tts" (browser reads the slide text) | "audio" (recorded or uploaded clip)
const DEFAULT_VOICE = { mode: "none", lang: "en-IN", rate: 1, name: "", has: false, who: "v1", hl: true };
// Read aloud has two voices to choose from: Voice 1 (female) and Voice 2 (male). The learner-facing name is only "Voice 1" / "Voice 2".
const VOICE_OPTS = [["v1", "Voice 1"], ["v2", "Voice 2"]];
const FEM_RE = /female|woman|zira|heera|hazel|susan|samantha|victoria|karen|moira|tessa|veena|priya|neerja|swara|aria|jenny|sonia|libby|natasha|emma|ava|allison|fiona|kalpana|lekha|google us english/i;
const MALE_RE = /\bmale\b|david|mark\b|george|ravi|prabhat|hemant|guy\b|ryan|daniel|alex\b|fred|james|thomas|rishi|aaron|arthur|richard/i;
const vNorm = (v) => String(v.lang || "").toLowerCase().replace("_", "-");
// finds the installed browser voice that fits Voice 1 (female) or Voice 2 (male) for the chosen language
const pickVoice = (voices, lang, who) => {
  const l = String(lang).toLowerCase(), l2 = l.slice(0, 2);
  const want = who === "v2" ? MALE_RE : FEM_RE, other = who === "v2" ? FEM_RE : MALE_RE;
  // a friend's laptop often has no en-IN voice: stay on English voices (never a random Hindi/Tamil one) and prefer voices that work offline
  const local = (a) => [...a.filter((v) => v.localService), ...a.filter((v) => !v.localService)];
  const pools = [voices.filter((v) => vNorm(v) === l), voices.filter((v) => vNorm(v).startsWith(l2)), voices.filter((v) => vNorm(v).startsWith("en")), voices].map(local);
  for (const p of pools) { const m = p.find((v) => want.test(v.name)); if (m) return { voice: m, exact: true }; }
  for (const p of pools) { const m = p.find((v) => !other.test(v.name)); if (m) return { voice: m, exact: false }; }
  return { voice: voices.find((v) => v.default) || voices[0] || null, exact: false };
};
// when the device has no matching male/female voice, the pitch still keeps the two voices sounding different
const voicePitch = (who, exact) => (exact ? 1 : who === "v2" ? 0.75 : 1.2);
const VLANGS = [["en-IN", "English (India)"], ["en-US", "English (US)"], ["en-GB", "English (UK)"]];

// audio clips live in IndexedDB (key = slide id), because they are too big for localStorage
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open("lernevo.audio", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("a");
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const aPut = async (k, blob) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("a", "readwrite"); t.objectStore("a").put(blob, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
const aGet = async (k) => { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction("a").objectStore("a").get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
const aDel = async (k) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("a", "readwrite"); t.objectStore("a").delete(k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };

const isVideoFile = (f) => !!f && ((f.type || "").startsWith("video/") || /\.(mp4|m4v|webm|ogv|mov)$/i.test(f.name || ""));
// keep an uploaded video on this device; returns "" when saved, or the reason it was not
const storeVideo = async (f, id) => {
  if (!isVideoFile(f)) return "Please choose a video file (MP4 or WebM)";
  if (f.size > 300 * 1024 * 1024) return "That video is over 300 MB. Use a smaller file or a link";
  try { await aPut(`v:${id}`, f); } catch (e) { return "Couldn't store the video on this device"; }
  return "";
};
// a slide's video: an uploaded file (kept in IndexedDB, key "v:<slide id>") wins over the pasted link
function useVideoSrc(s) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!s.vfile) { setUrl(""); return undefined; }
    let dead = false, u = "";
    aGet(`v:${s.id}`).then((b) => { if (!dead && b) { u = URL.createObjectURL(b); setUrl(u); } }).catch(() => {});
    return () => { dead = true; if (u) URL.revokeObjectURL(u); };
  }, [s.id, s.vfile, s.vver]);
  return s.vfile ? url : s.video;
}

/* ---------- sections + slide types (the "Course structure") ---------- */
const SECTIONS = ["Introduction", "Content", "Questions", "Result", "Conclusion"];
// [icon colour, icon background]
const SEC_TONE = {
  Introduction: ["#3b6cf6", "#e6edff"],
  Content: ["#7c3aed", "#f0e9ff"],
  Questions: ["#0d9488", "#d9f6f0"],
  Result: ["#d97706", "#fff0d4"],
  Conclusion: ["#db2777", "#ffe3f0"],
};
const SEC_ICON = { Introduction: "spark", Content: "image", Questions: "help", Result: "award", Conclusion: "heart" };
const tone = (sec) => ({ "--c": SEC_TONE[sec][0], "--cb": SEC_TONE[sec][1] });

const LAYOUTS = [
  { k: "welcome", n: "Welcome", tag: "WELCOME", ic: "spark", sec: "Introduction", d: "Opening slide" },
  { k: "overview", n: "Overview", tag: "OVERVIEW", ic: "list", sec: "Introduction", d: "What to expect" },
  { k: "objectives", n: "Objectives", tag: "OBJECTIVES", ic: "target", sec: "Introduction", d: "Learning goals" },
  { k: "content", n: "Text + image", tag: "TEXT + IMAGE", ic: "image", sec: "Content", d: "Text with picture" },
  { k: "points", n: "Key points", tag: "KEY POINTS", ic: "pcheck", sec: "Content", d: "Highlight cards" },
  { k: "text", n: "Text", tag: "TEXT", ic: "aL", sec: "Content", d: "Reading slide" },
  { k: "video", n: "Video", tag: "VIDEO", ic: "pplay", sec: "Content", d: "Play a video" },
  { k: "vidtext", n: "Video + text", tag: "VIDEO + TEXT", ic: "pplay", sec: "Content", d: "Text beside a video" },
  { k: "twocol", n: "Two-column", tag: "TWO-COLUMN", ic: "cols", sec: "Content", d: "Side by side" },
  { k: "config", n: "Configuration", tag: "CONFIGURATION", ic: "help", sec: "Questions", d: "Quiz rules" },
  { k: "mcq", n: "Multiple choice", tag: "MULTIPLE CHOICE", ic: "list", sec: "Questions", d: "One right answer" },
  { k: "multi", n: "Multiple answer", tag: "MULTIPLE ANSWER", ic: "list", sec: "Questions", d: "Several right answers" },
  { k: "tf", n: "True / False", tag: "TRUE / FALSE", ic: "list", sec: "Questions", d: "Judge a statement" },
  { k: "short", n: "Short answer", tag: "SHORT ANSWER", ic: "list", sec: "Questions", d: "Type the answer" },
  { k: "result", n: "Result", tag: "RESULT", ic: "award", sec: "Result", d: "Score screen" },
  { k: "thanks", n: "Thank you", tag: "THANK YOU", ic: "heart", sec: "Conclusion", d: "Closing slide" },
  { k: "takeaways", n: "Takeaways", tag: "TAKEAWAYS", ic: "bulb", sec: "Conclusion", d: "What to remember" },
];
const LAY = Object.fromEntries(LAYOUTS.map((l) => [l.k, l]));
const SEC_OF = Object.fromEntries(LAYOUTS.map((l) => [l.k, l.sec]));
const LEGACY = { title: "welcome", section: "text", quiz: "mcq" };   // slides saved by the older editor
const QUIZ = ["mcq", "multi", "tf", "short"];
// which slide types make sense in each section, so "Show all slide types" in Introduction never offers
// a Thank you, Result or question slide (and the same for every other section)
const SEC_ALLOWED = {
  Introduction: ["welcome", "overview", "objectives", "content", "points", "text", "video", "vidtext", "twocol"],
  Content: ["content", "points", "text", "video", "vidtext", "twocol", "takeaways"],
  Questions: ["config", "mcq", "multi", "tf", "short"],
  Result: ["result"],
  Conclusion: ["thanks", "takeaways", "text", "points", "content"],
};
const okIn = (layoutKey, sec) => (SEC_ALLOWED[sec] || []).includes(layoutKey);
const bySec = (a) => [...a].sort((x, y) => SECTIONS.indexOf(x.sec) - SECTIONS.indexOf(y.sec));   // stable: keeps order inside a section
const rowName = (s) => (QUIZ.includes(s.layout) ? s.q : s.title) || "Untitled slide";

/* ---------- light themes first ---------- */
const THEMES = [
  { n: "Clean", bg: "#ffffff", fg: "#0f172a" },
  { n: "Mist", bg: "#f4f7fb", fg: "#0f172a" },
  { n: "Sky", bg: "linear-gradient(135deg,#e8f0ff,#f3eaff)", fg: "#1e1b4b" },
  { n: "Mint", bg: "linear-gradient(135deg,#e6f8f1,#e0f2fe)", fg: "#064e3b" },
  { n: "Rose", bg: "linear-gradient(135deg,#fff1f2,#ffe4e6 55%,#fce7f3)", fg: "#881337" },
  { n: "Sand", bg: "linear-gradient(135deg,#fffbeb,#fef3c7)", fg: "#78350f" },
  { n: "Lilac", bg: "linear-gradient(135deg,#f6f1ff,#e9e2ff)", fg: "#3b0764" },
  { n: "Peach", bg: "linear-gradient(135deg,#fff5ed,#ffe5d4)", fg: "#7c2d12" },
  { n: "Aqua", bg: "linear-gradient(135deg,#e0fbff,#e3eefe)", fg: "#0c4a6e" },
  { n: "Ocean", bg: "linear-gradient(135deg,#06b6d4,#2563eb)", fg: "#ffffff" },
  { n: "Violet", bg: "linear-gradient(135deg,#6d3df5,#c084fc)", fg: "#ffffff" },
  { n: "Midnight", bg: "radial-gradient(circle at 70% 30%,#3a3fc9,#17124d 70%)", fg: "#ffffff" },
  { n: "Sunset", bg: "linear-gradient(135deg,#f97316,#ec4899)", fg: "#ffffff" },
  { n: "Forest", bg: "linear-gradient(135deg,#059669,#065f46)", fg: "#ffffff" },
  { n: "Charcoal", bg: "linear-gradient(135deg,#334155,#0f172a)", fg: "#f8fafc" },
  { n: "Candy", bg: "linear-gradient(135deg,#fdf2f8,#ede9fe 50%,#e0f2fe)", fg: "#4c1d95" },
];

// Google fonts are loaded once (Edit.js and Preview.js use the same <link id>), so every font below shows in the editor and in the preview
const FONT_URL = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Poppins:wght@400;600;700;800&family=Montserrat:wght@400;600;700;800&family=Roboto:wght@400;500;700&family=Open+Sans:wght@400;600;700&family=Lato:wght@400;700;900&family=Nunito:wght@400;600;700;800&family=Raleway:wght@400;600;700;800&family=DM+Sans:wght@400;500;700&family=Work+Sans:wght@400;600;700&family=Outfit:wght@400;600;700&family=Manrope:wght@400;600;700;800&family=Sora:wght@400;600;700&family=Quicksand:wght@400;600;700&family=Rubik:wght@400;500;700&family=Playfair+Display:wght@400;600;700;800&family=Merriweather:wght@400;700;900&family=Lora:wght@400;600;700&family=Roboto+Slab:wght@400;600;700&family=Oswald:wght@400;500;700&family=Bebas+Neue&family=Pacifico&family=Caveat:wght@400;700&family=Baloo+2:wght@400;600;700;800&display=swap";
if (typeof document !== "undefined" && !document.getElementById("lv-fonts")) {
  const l = document.createElement("link"); l.id = "lv-fonts"; l.rel = "stylesheet"; l.href = FONT_URL; document.head.appendChild(l);
}
// [name, css font-family, group]. The first four stay first (the sample courses point at FONTS[0..3]).
const FONTS = [
  ["Inter", "Inter, system-ui, sans-serif", "Sans"],
  ["Plus Jakarta Sans", '"Plus Jakarta Sans", Inter, sans-serif', "Sans"],
  ["Georgia", "Georgia, serif", "Word fonts"],
  ["Mono", "ui-monospace, Menlo, monospace", "Mono"],
  ["Poppins", '"Poppins", sans-serif', "Sans"],
  ["Montserrat", '"Montserrat", sans-serif', "Sans"],
  ["Roboto", '"Roboto", sans-serif', "Sans"],
  ["Open Sans", '"Open Sans", sans-serif', "Sans"],
  ["Lato", '"Lato", sans-serif', "Sans"],
  ["Nunito", '"Nunito", sans-serif', "Sans"],
  ["Raleway", '"Raleway", sans-serif', "Sans"],
  ["DM Sans", '"DM Sans", sans-serif', "Sans"],
  ["Work Sans", '"Work Sans", sans-serif', "Sans"],
  ["Outfit", '"Outfit", sans-serif', "Sans"],
  ["Manrope", '"Manrope", sans-serif', "Sans"],
  ["Sora", '"Sora", sans-serif', "Sans"],
  ["Quicksand", '"Quicksand", sans-serif', "Sans"],
  ["Rubik", '"Rubik", sans-serif', "Sans"],
  ["Playfair Display", '"Playfair Display", Georgia, serif', "Serif"],
  ["Merriweather", '"Merriweather", Georgia, serif', "Serif"],
  ["Lora", '"Lora", Georgia, serif', "Serif"],
  ["Roboto Slab", '"Roboto Slab", Georgia, serif', "Serif"],
  ["Oswald", '"Oswald", Impact, sans-serif', "Display & fun"],
  ["Bebas Neue", '"Bebas Neue", Impact, sans-serif', "Display & fun"],
  ["Pacifico", '"Pacifico", cursive', "Display & fun"],
  ["Caveat", '"Caveat", cursive', "Display & fun"],
  ["Baloo 2", '"Baloo 2", sans-serif', "Display & fun"],
  ["Arial", "Arial, Helvetica, sans-serif", "Word fonts"],
  ["Arial Black", '"Arial Black", Arial, sans-serif', "Word fonts"],
  ["Calibri", 'Calibri, Carlito, "Segoe UI", sans-serif', "Word fonts"],
  ["Cambria", "Cambria, Caladea, Georgia, serif", "Word fonts"],
  ["Candara", 'Candara, "Segoe UI", sans-serif', "Word fonts"],
  ["Century Gothic", '"Century Gothic", "Apple Gothic", sans-serif', "Word fonts"],
  ["Comic Sans MS", '"Comic Sans MS", "Comic Sans", cursive', "Word fonts"],
  ["Consolas", 'Consolas, "Courier New", monospace', "Word fonts"],
  ["Courier New", '"Courier New", Courier, monospace', "Word fonts"],
  ["Garamond", 'Garamond, "EB Garamond", Georgia, serif', "Word fonts"],
  ["Impact", 'Impact, "Arial Narrow Bold", sans-serif', "Word fonts"],
  ["Lucida Sans", '"Lucida Sans", "Lucida Grande", sans-serif', "Word fonts"],
  ["Palatino Linotype", '"Palatino Linotype", Palatino, "Book Antiqua", serif', "Word fonts"],
  ["Book Antiqua", '"Book Antiqua", Palatino, serif', "Word fonts"],
  ["Rockwell", 'Rockwell, "Rockwell Nova", serif', "Word fonts"],
  ["Segoe UI", '"Segoe UI", Tahoma, sans-serif', "Word fonts"],
  ["Tahoma", "Tahoma, Geneva, sans-serif", "Word fonts"],
  ["Times New Roman", '"Times New Roman", Times, serif', "Word fonts"],
  ["Trebuchet MS", '"Trebuchet MS", Helvetica, sans-serif', "Word fonts"],
  ["Verdana", "Verdana, Geneva, sans-serif", "Word fonts"],
];
const FONT_GROUPS = ["Word fonts", "Sans", "Serif", "Mono", "Display & fun"];   // "Word fonts" = the ones people know from Microsoft Word
// every option is drawn in its own font; the toolbar dropdown groups them
const fontOpts = FONT_GROUPS.map((g) => (
  <optgroup key={g} label={g}>{FONTS.filter((f) => f[2] === g).map(([n, v]) => <option key={n} value={v} style={{ fontFamily: v }}>{n}</option>)}</optgroup>
));
// text colours offered in the Design tab: [colour, name, tick colour]
const TEXT_COLOURS = [
  ["#0f172a", "Ink", "#fff"], ["#334155", "Slate", "#fff"], ["#64748b", "Grey", "#fff"], ["#ffffff", "White", "#0f172a"],
  ["#1d4ed8", "Blue", "#fff"], ["#4f46e5", "Indigo", "#fff"], ["#7c3aed", "Purple", "#fff"], ["#db2777", "Pink", "#fff"],
  ["#dc2626", "Red", "#fff"], ["#ea580c", "Orange", "#fff"], ["#f59e0b", "Amber", "#0f172a"], ["#facc15", "Yellow", "#0f172a"],
  ["#16a34a", "Green", "#fff"], ["#0d9488", "Teal", "#fff"], ["#0891b2", "Cyan", "#fff"], ["#78350f", "Brown", "#fff"],
];

// the course branding every slide follows unless it turns on "Override branding"
const BRAND0 = { bg: THEMES[2].bg, fg: THEMES[2].fg, font: FONTS[0][1], accent: "" };

const DELAYS = [[0, "Immediate"], [5, "After 5 seconds"], [10, "After 10 seconds"], [15, "After 15 seconds"], [30, "After 30 seconds"], [60, "After 1 minute"], [120, "After 2 minutes"]];

// question timer presets, accent colours, difficulty, points
const QTIMES = [[0, "No limit"], [15, "15s"], [30, "30s"], [45, "45s"], [60, "1 min"], [90, "90s"], [120, "2 min"], [180, "3 min"]];
const POINTS = [[0.5, "0.5"], [1, "1"], [2, "2"], [3, "3"], [5, "5"], [10, "10"]];
const fmtPts = (n) => String(Math.round((Number(n) || 0) * 100) / 100);
const LEVELS = [["", "Not set"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]];
const ACCENTS = [["", "Rainbow"], ["#5b7cfa", "Blue"], ["#14b8a6", "Teal"], ["#22c55e", "Green"], ["#f59e0b", "Amber"], ["#f97316", "Orange"], ["#ec4899", "Pink"], ["#8b5cf6", "Purple"]];
const fmtT = (s) => (s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60} min`) : `${s}s`);

/* ---------- slide model ---------- */
const mk = (layout, o = {}) => ({
  id: uid(), layout, sec: SEC_OF[layout],
  title: "", body: "",
  items: ["First point", "Second point", "Third point"],
  points: [["Recognise", "what matters in everyday work"], ["Apply", "it confidently with your team"], ["Report", "problems quickly and clearly"]],
  cols: [["Do", "Describe the right way to do it."], ["Don't", "Describe what to avoid."]],
  q: "Which option is correct?", options: ["Option A", "Option B", "Option C"], answer: 0, answers: [0], accepted: "", explain: "",
  cfg: { pass: 80, tries: 3, shuffle: true, review: true, qtime: 0, showTimer: true, autoNext: true },
  passMsg: "Well done! You passed the course.", failMsg: "You did not reach the pass mark. Review the slides and try again.",
  img: "", video: "", poster: "", vfile: "", vver: 0, vfit: "cover", flip: false,
  bg: BRAND0.bg, fg: BRAND0.fg, font: BRAND0.font, accent: "", deco: true,
  qtime: 0, pts: 1, partial: false, penalty: false, level: "", hint: "", must: false, shufOpt: false, k: 1, align: "left", bold: false, ital: false, notes: "",
  ownBrand: false, delay: 0, duration: 0, mandatory: false, nav: true,
  voice: { ...DEFAULT_VOICE },
  ...o,
});

// make any saved slide (old or new) safe to render
const norm = (s) => {
  const L = LAY[s.layout] ? s.layout : (LEGACY[s.layout] || "text");
  const base = mk(L);
  return {
    ...base, ...s, layout: L, id: s.id || base.id,
    sec: SECTIONS.includes(s.sec) ? s.sec : SEC_OF[L],
    ownBrand: s.ownBrand ?? true,          // old slides keep the look they already had
    cfg: { ...base.cfg, ...(s.cfg || {}) },
    voice: { ...DEFAULT_VOICE, ...(s.voice || {}) },
  };
};

const NEW_DEFAULTS = {
  welcome: { title: "Welcome", body: "What this course is about and who it is for", align: "center", mandatory: true },
  overview: { title: "Course overview", body: "A quick look at what you will cover.", items: ["20 minutes", "Short, practical sections", "A short quiz at the end"] },
  objectives: { title: "Learning objectives", body: "By the end you will be able to:" },
  content: { title: "Slide title", body: "Click to add your text. Keep it short and friendly." },
  points: { title: "Key points", body: "Three things to remember:" },
  text: { title: "Slide title", body: "Write your explanation here. Keep it short, clear and friendly." },
  video: { title: "Watch this video", body: "A short explainer to get you started." },
  vidtext: { title: "Watch and learn", body: "A short video with the key points beside it.", items: ["First key point", "Second key point", "Third key point"] },
  twocol: { title: "Do and don't", body: "Two things side by side." },
  config: { title: "Quiz instructions", body: "Read this before you begin." },
  mcq: { title: "Quick check", q: "Which of these is correct?", options: ["Option A", "Option B", "Option C"], explain: "Explain why the answer is right." },
  multi: { title: "Quick check", q: "Which of these are correct? Select all that apply.", options: ["Option A", "Option B", "Option C", "Option D"], answers: [0, 1], explain: "Explain why these answers are right." },
  tf: { title: "True or false", q: "Write a statement for learners to judge.", answer: 0, explain: "Explain why the statement is true or false." },
  short: { title: "Short answer", q: "Type your question here.", accepted: "answer", explain: "Explain the correct answer." },
  result: { title: "Your result" },
  thanks: { title: "Thank you", body: "You have completed the course.", align: "center" },
  takeaways: { title: "Key takeaways", body: "Remember these three things:", items: ["Takeaway one", "Takeaway two", "Takeaway three"] },
};

const S = (layout, o) => mk(layout, { ...NEW_DEFAULTS[layout], ...o });
/* ---------- 4 starter templates: each course opens with its own look + content ---------- */
const ACC = (i) => ({ ownBrand: true, bg: THEMES[i].bg, fg: THEMES[i].fg });   // accent look for the opening / closing slides
const TPL_BRANDS = [
  { bg: THEMES[2].bg, fg: THEMES[2].fg, font: FONTS[0][1] },    // 1 Compliance:  Sky + Inter
  { bg: THEMES[8].bg, fg: THEMES[8].fg, font: FONTS[1][1] },    // 2 Product:     Aqua + Plus Jakarta Sans
  { bg: THEMES[7].bg, fg: THEMES[7].fg, font: FONTS[2][1] },    // 3 Onboarding:  Peach + Georgia
  { bg: THEMES[11].bg, fg: THEMES[11].fg, font: FONTS[3][1] },  // 4 Security:    Midnight + Mono
];
// choose the template from the course topic; any other course cycles through the four
const tplIndex = (course) => {
  const t = `${course.title || ""} ${course.tag || ""}`.toLowerCase();
  if (/phish|security|cyber/.test(t)) return 3;
  if (/onboard|joiner|people|welcome/.test(t)) return 2;
  if (/product|pulse|sales|marketing/.test(t)) return 1;
  if (/compliance|data|protect|privacy|gdpr/.test(t)) return 0;
  return (Math.abs(parseInt(course.id, 10)) || 0) % 4;
};
const starterBrand = (course) => TPL_BRANDS[tplIndex(course)];

const starterSlides = (course) => {
  const min = course.min || 20;
  const intro = course.desc || course.title;
  // pass mark and attempts typed in the Create content wizard go straight into the quiz settings
  const CFGX = { pass: Math.max(0, Math.min(100, course.pass ?? 80)), tries: Math.max(0, Math.min(20, course.tries ?? 3)), shuffle: true, review: true, qtime: 0, showTimer: true, autoNext: true };
  if (course.fresh) {
    // new content opens with ONLY what the author typed as slide content in Create content: title + description (slide 1).
    // Duration, category, audience, pass mark and certificate are course SETTINGS, so they never become slides.
    const hasDesc = course.desc && course.desc !== "No description yet.";
    return [
      S("welcome", { title: course.title || "Welcome", body: hasDesc ? course.desc : "What this course is about and who it is for", ...ACC(11) }),
    ];
  }
  const T = [
    /* 1 · Compliance */ [
      S("welcome", { title: course.title || "Welcome", body: intro, ...ACC(11) }),
      S("overview", { title: "Course overview", body: "A quick look at what you will cover and how long it takes.", items: [`${min} minutes`, "Short, practical sections", "5 quiz questions"] }),
      S("objectives", { title: "Learning objectives", body: "By the end you will be able to:", points: [["Recognise", "personal data in everyday work"], ["Apply", "the six principles"], ["Report", "a breach within 72 hours"]] }),
      S("content", { title: "What is personal data", body: "Personal data is any information that can identify a living person.", items: ["Name, email and phone number", "Photos and ID numbers", "Online identifiers"] }),
      S("points", { title: "The six principles", body: "Every use of personal data should follow these:", points: [["Lawful", "have a valid reason to use it"], ["Fair", "be open about what you do"], ["Secure", "protect it from misuse"]] }),
      S("text", { title: "Lawful basis", body: "Before you use personal data you need a lawful basis, such as consent, a contract, or a legal duty." }),
      S("video", { title: "Breach response", body: "Watch what to do the moment you spot a breach." }),
      S("twocol", { title: "Safe sharing", body: "Share only what is needed, only with who needs it.", cols: [["Do", "Use approved tools and share the minimum."], ["Don't", "Send personal data to private email or chat apps."]] }),
      S("config", { cfg: CFGX, title: "Quiz instructions", body: "Answer every question. You need the pass mark below to complete the course." }),
      S("mcq", { title: "Question 1", q: "Which of these is personal data?", options: ["A staff email address", "A company logo", "A public holiday date"], answer: 0, explain: "An email address can identify a person." }),
      S("multi", { title: "Question 2", q: "Which of these are valid lawful bases? Select all that apply.", options: ["Consent", "Legal obligation", "Curiosity", "Contract"], answers: [0, 1, 3], explain: "Curiosity is never a lawful basis." }),
      S("tf", { title: "Question 3", q: "You can share a colleague's personal data with anyone who asks.", answer: 1, explain: "Share only with people who have a reason to see it." }),
      S("short", { title: "Question 4", q: "Within how many hours must a serious breach be reported?", accepted: "72, 72 hours", explain: "Serious breaches are reported within 72 hours." }),
      S("mcq", { title: "Question 5", q: "An email asks you to reset your password through a link. What do you do?", options: ["Click the link at once", "Report it and do not click", "Forward it to a friend"], answer: 1, explain: "Report suspicious emails and never click the link." }),
      S("result", { title: "Your result" }),
      S("thanks", { title: "Thank you", body: "You have completed the course. Your certificate is ready.", ...ACC(11) }),
      S("takeaways", { title: "Key takeaways", body: "Remember these three things:", items: ["Know what counts as personal data", "Share only what is needed", "Report problems straight away"] }),
    ],
    /* 2 · Product knowledge */ [
      S("welcome", { title: course.title || "Product knowledge", body: intro, ...ACC(9) }),
      S("overview", { title: "What is inside the suite", body: "A fast tour of the product and how to talk about it.", items: [`${min} minutes`, "Four product modules", "5-question knowledge check"] }),
      S("objectives", { title: "Learning objectives", body: "After this course you can:", points: [["Explain", "what the product does in one minute"], ["Match", "each module to a customer need"], ["Position", "it clearly against other tools"]] }),
      S("content", { title: "Meet the Pulse Suite", body: "Pulse helps teams build, deliver and track training in one place.", items: ["Author: build courses fast", "Deliver: share with any team", "Track: see progress and scores"] }),
      S("points", { title: "Four modules", body: "Each module solves one job:", points: [["Author", "build slides and quizzes"], ["Deliver", "assign to teams in a click"], ["Track", "live progress and reports"]] }),
      S("text", { title: "Who it is for", body: "Pulse suits HR, compliance and sales teams that need quick, trackable training." }),
      S("video", { title: "Pulse in 90 seconds", body: "A short demo you can reuse with customers." }),
      S("twocol", { title: "Talking to customers", body: "Keep the conversation about their problem.", cols: [["Say", "Lead with the customer's training problem."], ["Avoid", "Reading out a long list of features."]] }),
      S("config", { cfg: CFGX, title: "Knowledge check", body: "Answer every question. You need the pass mark below to finish." }),
      S("mcq", { title: "Question 1", q: "Which module is used to build slides and quizzes?", options: ["Author", "Deliver", "Track"], answer: 0, explain: "Author is where courses are built." }),
      S("multi", { title: "Question 2", q: "What does Pulse help with? Select all that apply.", options: ["Building courses", "Assigning to teams", "Tracking scores", "Payroll processing"], answers: [0, 1, 2], explain: "Pulse is about training, not payroll." }),
      S("tf", { title: "Question 3", q: "Pulse can show learner progress and quiz scores.", answer: 0, explain: "The Track module shows both." }),
      S("short", { title: "Question 4", q: "Which module shows learner progress reports?", accepted: "track, tracking", explain: "Track holds progress and reports." }),
      S("mcq", { title: "Question 5", q: "A customer says training is hard to follow up. What do you lead with?", options: ["A long feature list", "How Track shows progress live", "The price"], answer: 1, explain: "Start with the problem the customer has." }),
      S("result", { title: "Your result" }),
      S("thanks", { title: "Thank you", body: "You now know the suite well enough to demo it with confidence.", ...ACC(9) }),
      S("takeaways", { title: "Key takeaways", body: "Remember these three things:", items: ["Author, Deliver, Track", "Lead with the customer's problem", "Show progress, not features"] }),
    ],
    /* 3 · Onboarding */ [
      S("welcome", { title: course.title || "Welcome aboard", body: intro, ...ACC(10) }),
      S("overview", { title: "Your first week", body: "Here is how the week looks.", items: ["Day 1: meet your team and get set up", "Days 2-3: tools and policies", "Day 5: check in with your manager"] }),
      S("objectives", { title: "Learning objectives", body: "By the end of this course you will:", points: [["Meet", "the people you will work with"], ["Set up", "your accounts and tools"], ["Know", "where to find help"]] }),
      S("content", { title: "Who to ask for what", body: "You never need to guess who can help.", items: ["Manager: your role and goals", "People team: pay, leave and benefits", "IT desk: laptop and accounts"] }),
      S("points", { title: "Our values", body: "These guide how we work:", points: [["Own it", "take responsibility for results"], ["Be kind", "assume good intent"], ["Keep learning", "ask and share often"]] }),
      S("text", { title: "How we work", body: "We work in short cycles, share progress openly and ask for help early." }),
      S("video", { title: "A tour of the office", body: "Take a quick walk around before you arrive." }),
      S("twocol", { title: "First-week etiquette", body: "Small habits that help you settle in.", cols: [["Do", "Introduce yourself and ask plenty of questions."], ["Don't", "Wait to be asked before you reach out."]] }),
      S("config", { cfg: CFGX, title: "Quick check", body: "Five short questions. You need the pass mark below to finish." }),
      S("mcq", { title: "Question 1", q: "Who do you contact for a laptop problem?", options: ["The IT desk", "The finance team", "A client"], answer: 0, explain: "The IT desk looks after laptops and accounts." }),
      S("multi", { title: "Question 2", q: "What should you do in week one? Select all that apply.", options: ["Meet your team", "Set up your accounts", "Skip the policies", "Agree goals with your manager"], answers: [0, 1, 3], explain: "Read the policies too, they matter." }),
      S("tf", { title: "Question 3", q: "You should wait until someone asks before you ask for help.", answer: 1, explain: "Ask early, everyone expects it." }),
      S("short", { title: "Question 4", q: "On which day of your first week is the manager check-in?", accepted: "5, day 5, five", explain: "The check-in is on day 5." }),
      S("mcq", { title: "Question 5", q: "Where do you find leave and benefits information?", options: ["The People team", "A competitor", "Social media"], answer: 0, explain: "The People team looks after pay, leave and benefits." }),
      S("result", { title: "Your result" }),
      S("thanks", { title: "You are ready", body: "We are glad you joined. See you on day one!", ...ACC(10) }),
      S("takeaways", { title: "Key takeaways", body: "Remember these three things:", items: ["Ask for help early", "Know who to contact", "Live our values every day"] }),
    ],
    /* 4 · Security awareness */ [
      S("welcome", { title: course.title || "Phishing awareness", body: intro, ...ACC(9) }),
      S("overview", { title: "What you will learn", body: "Learn to spot a fake before it spots you.", items: [`${min} minutes`, "Real examples of fake emails", "5 quick checks"] }),
      S("objectives", { title: "Learning objectives", body: "By the end you will be able to:", points: [["Spot", "the warning signs of a fake email"], ["Check", "links and senders before you click"], ["Report", "anything suspicious straight away"]] }),
      S("content", { title: "Anatomy of a phishing email", body: "Fake emails try to rush you into acting without thinking.", items: ["Urgent or threatening language", "A sender address that looks slightly wrong", "Links or attachments you did not expect"] }),
      S("points", { title: "Red flags", body: "Stop if you see any of these:", points: [["Urgency", "pressure to act right now"], ["Mismatch", "link text differs from the real address"], ["Requests", "passwords, codes or payments"]] }),
      S("text", { title: "Check before you click", body: "Hover over a link to see where it really goes. If anything feels off, stop and ask." }),
      S("video", { title: "How a phishing attack works", body: "Follow one attack from the first email to the damage." }),
      S("twocol", { title: "Safe habits", body: "Two habits that stop most attacks.", cols: [["Do", "Report suspicious email with the report button."], ["Don't", "Click links or open files from unknown senders."]] }),
      S("config", { cfg: CFGX, title: "Quiz instructions", body: "Answer every question. You need the pass mark below to complete the course." }),
      S("mcq", { title: "Question 1", q: "Which is a common sign of phishing?", options: ["An urgent request for your password", "A newsletter you subscribed to", "A calendar invite from your team"], answer: 0, explain: "Urgency and password requests are classic signs." }),
      S("multi", { title: "Question 2", q: "Which of these are red flags? Select all that apply.", options: ["Misspelled sender address", "Unexpected attachment", "Message from a known colleague", "Threat to close your account"], answers: [0, 1, 3], explain: "A normal message from a colleague is not a red flag." }),
      S("tf", { title: "Question 3", q: "It is safe to click a link if the email looks professional.", answer: 1, explain: "Attackers copy professional designs." }),
      S("short", { title: "Question 4", q: "What do you do with a suspicious email? (one word)", accepted: "report, reported", explain: "Always report it." }),
      S("mcq", { title: "Question 5", q: "A text says your parcel is held and asks for a card payment. What do you do?", options: ["Pay quickly", "Ignore it and report it", "Reply with your details"], answer: 1, explain: "Never pay or reply. Report it." }),
      S("result", { title: "Your result" }),
      S("thanks", { title: "Thank you", body: "You are now a human firewall. Stay alert!", ...ACC(9) }),
      S("takeaways", { title: "Key takeaways", body: "Remember these three things:", items: ["Pause before you click", "Check the sender and the link", "Report anything suspicious"] }),
    ],
  ];
  return T[tplIndex(course)];
};

// the text the browser voice reads for a slide
const slideText = (s) => {
  const parts = [s.title, s.body];
  if (["content", "vidtext", "overview", "takeaways"].includes(s.layout)) parts.push(...s.items);
  if (["points", "objectives"].includes(s.layout)) s.points.forEach(([h, t]) => parts.push(`${h}. ${t}`));
  if (s.layout === "twocol") s.cols.forEach(([h, t]) => parts.push(`${h}. ${t}`));
  if (s.layout === "result") parts.push(s.passMsg);
  if (s.layout === "mcq" || s.layout === "multi") { parts.push(s.q); s.options.forEach((o, i) => parts.push(`Option ${String.fromCharCode(65 + i)}. ${o}`)); }
  if (s.layout === "tf") parts.push(s.q, "True or false?");
  if (s.layout === "short") parts.push(s.q);
  return parts.filter(Boolean).join(". ").replace(/\.\s*\./g, ".");
};

/* ---------- editable text ---------- */
function Ed({ v, on, cls = "", ph = "Click to edit", tag: T = "div", edit, onKeyDown }) {
  const r = useRef(null);
  useEffect(() => {
    if (r.current && document.activeElement !== r.current && r.current.innerText !== v) r.current.innerText = v;
  }, [v]);
  if (!edit) return <T className={cls}>{v}</T>;
  return (
    <T ref={r} className={`${cls} ed`} contentEditable suppressContentEditableWarning spellCheck data-ph={ph}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
      onKeyDown={onKeyDown}
      onBlur={(e) => { const t = e.currentTarget.innerText.replace(/\n+$/, ""); if (t !== v) on(t); }} />
  );
}

/* ---------- pill chooser (time, points, difficulty) ---------- */
/* ---------- Word-style text size box: type any number (1-200) or open the dropdown and pick one ---------- */
const SIZE_LIST = [1, 5, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 60, 64, 72, 80, 90, 100, 120, 150, 200];
const SizeBox = ({ value, onChange }) => {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => { setTxt(String(value)); }, [value]);
  const commit = (v) => {
    const n = Math.round(Number(v));
    if (v === "" || !Number.isFinite(n)) { setTxt(String(value)); return; }
    const c = Math.min(200, Math.max(1, n));          // 0 would hide the text completely, so the smallest is 1
    setTxt(String(c));
    if (c !== value) onChange(c);
  };
  const opts = SIZE_LIST.includes(value) ? SIZE_LIST : [...SIZE_LIST, value].sort((x, y) => x - y);
  return (
    <div className="pe-size" onClick={(e) => e.stopPropagation()}>
      <input inputMode="numeric" aria-label="Text size" title="Type a size from 1 to 200, or pick one from the list" value={txt}
        onChange={(e) => setTxt(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
        onBlur={() => commit(txt)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { commit(txt); e.currentTarget.blur(); }
          else if (e.key === "ArrowUp") { e.preventDefault(); commit(Number(txt || value) + 1); }
          else if (e.key === "ArrowDown") { e.preventDefault(); commit(Number(txt || value) - 1); }
        }} />
      <span className="pe-size-arrow">
        <Ic n="down" size={12} />
        <select aria-label="Choose a text size" value={value} onChange={(e) => commit(e.target.value)}>
          {opts.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </span>
    </div>
  );
};

const Chips = ({ opts, val, on }) => (
  <div className="pe-chips" role="group">
    {opts.map(([v, n]) => <button key={String(v)} type="button" className={`${val === v ? "on " : ""}${typeof v === "string" ? v : ""}`} aria-pressed={val === v} onClick={() => on(v)}>{n}</button>)}
  </div>
);

/* ---------- on/off switch row ---------- */
const DELAY_PRESETS = [[0, "Immediate"], [5, "5 sec"], [10, "10 sec"], [30, "30 sec"], [60, "1 min"], [120, "2 min"], [300, "5 min"]];
const fmtDelay = (s) => (s <= 0 ? "Immediate" : s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60} min`) : `${s} sec`);

// Free time picker: any value in seconds or minutes, (used for Next delay and quiz timers)
function TimePicker({ value, onChange, label = "Time", zeroLabel, onText, offText, id, max = 10800, duration }) {
  const [unit, setUnit] = useState(value >= 60 && value % 60 === 0 ? "min" : "sec");
  const shown = value === 0 ? "" : unit === "min" ? value / 60 : value;
  const set = (raw) => {
    const n = Math.max(0, parseFloat(raw) || 0);
    onChange(Math.min(max, Math.round(unit === "min" ? n * 60 : n)));
  };
  // switching the unit keeps the number you typed (2 seconds -> 2 minutes) instead of snapping back
  const changeUnit = (u) => {
    if (u === unit) return;
    const n = Math.max(0, parseFloat(shown) || 0);
    setUnit(u);
    onChange(Math.min(max, Math.round(u === "min" ? n * 60 : n)));
  };
  const pct = duration > 0 ? Math.min(100, (value / duration) * 100) : null;
  // "Try it": plays the countdown so the admin can feel the wait
  const [left, setLeft] = useState(null);
  useEffect(() => { setLeft(null); }, [value]);
  useEffect(() => {
    if (left === null || left <= 0) return undefined;
    const t = setTimeout(() => setLeft((n) => (n === null ? n : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);
  useEffect(() => {
    if (left !== 0) return undefined;
    const t = setTimeout(() => setLeft(null), 2200);
    return () => clearTimeout(t);
  }, [left]);
  const R = 22, C = 2 * Math.PI * R;
  return (
    <div className="pe-delay">
      <div className="pe-delay-custom">
        <label htmlFor={id}>{label}</label>
        <div>
          <input id={id} type="number" min="0" step="any" placeholder="0" value={shown} onChange={(e) => set(e.target.value)} />
          <div className="pe-delay-unit" role="group" aria-label="Unit">
            {["sec", "min"].map((u) => (
              <button key={u} type="button" className={unit === u ? "on" : ""} onClick={() => changeUnit(u)}>{u === "sec" ? "Seconds" : "Minutes"}</button>
            ))}
          </div>
        </div>
        <small className={`pe-delay-note${value ? " on" : ""}`}><Ic n="clock" size={12} /> {value ? `${fmtDelay(value)} · ${onText}` : offText}</small>
      </div>
      {value > 0 && (
        <div className={`pe-try${left === 0 ? " done" : ""}`}>
          {left === null ? (
            <button type="button" onClick={() => setLeft(value)}><Ic n="clock" size={13} /> Try the countdown</button>
          ) : (
            <>
              <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
                <circle cx="26" cy="26" r={R} className="tb" />
                <circle cx="26" cy="26" r={R} className="tf" strokeDasharray={C} strokeDashoffset={C * (1 - (left > 0 ? left / value : 0))} transform="rotate(-90 26 26)" />
                <text x="26" y="30" textAnchor="middle">{left > 0 ? left : "✓"}</text>
              </svg>
              <span><b>{left > 0 ? "Learner is waiting…" : "Unlocked!"}</b><small>{left > 0 ? "Next button is locked" : "Learner can continue now"}</small></span>
              {left > 0 && <button type="button" className="x" onClick={() => setLeft(null)} aria-label="Stop">Stop</button>}
            </>
          )}
        </div>
      )}
      {pct !== null && value > 0 && (
        <div className="pe-delay-bar" title="Position within the slide duration">
          <i style={{ width: `${pct}%` }} /><span style={{ left: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
const DelayPicker = ({ value, onChange, duration }) => (
  <TimePicker id="pe-delay" label="Wait time" value={value} onChange={onChange} duration={duration} zeroLabel="Immediate"
    onText="Next unlocks after this wait" offText="Next is available right away" />
);
const QUIZ_PRESETS = [[0, "No limit"], [15, "15 sec"], [30, "30 sec"], [45, "45 sec"], [60, "1 min"], [90, "90 sec"], [120, "2 min"], [300, "5 min"]];
const QuizTimer = ({ value, onChange, id }) => (
  <TimePicker id={id} label="Time limit" value={value} onChange={onChange} max={3600} zeroLabel="No limit"
    onText="Countdown starts when the question opens" offText="Learners can take as long as they need" />
);

const Switch = ({ on, set, t, d }) => (
  <button type="button" role="switch" aria-checked={on} className={`pe-sw${on ? " on" : ""}`} onClick={() => set(!on)}>
    <span><b>{t}</b><small>{d}</small></span><i />
  </button>
);

/* ---------- media block ---------- */
function Media({ s, edit, upd, video }) {
  const file = useRef(null);
  const vpick = useRef(null);
  const src = video ? s.poster : s.img;
  const vsrc = useVideoSrc(s);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [vsrc]);
  const [note, setNote] = useState("");
  const readVideo = async (f) => {
    if (!f) return;
    setNote("Saving video…");
    const err = await storeVideo(f, s.id);
    if (err) return setNote(err);
    upd({ vfile: f.name, vver: Date.now() }); setNote("");
  };
  const read = (f) => {
    if (video && isVideoFile(f)) { readVideo(f); return; }   // a video picked with the Poster button is still a video
    if (!f || !f.type.startsWith("image/")) { if (f) setNote("The poster must be an image (JPG or PNG)"); return; }
    const r = new FileReader();
    r.onload = () => upd(video ? { poster: r.result } : { img: r.result });
    r.readAsDataURL(f);
  };
  return (
    <div className={`ps-media${video ? " is-video" : ""}${src ? " has-img" : ""}${video && s.vfit === "contain" ? " fit-contain" : ""}`}>
      {video && edit && vsrc && !bad
        ? <video key={vsrc} src={vsrc} poster={s.poster || undefined} controls playsInline preload="metadata" onError={() => setBad(true)} />
        : src
          ? <img src={src} alt="" />
          : <div className="ps-ph"><Ic n={video ? "play" : "image"} size={44} /><span>{video ? (bad ? "This video can't be played. Upload an MP4 or check the link." : "Upload a video or paste a link in Content") : "Add an image"}</span>
            {video && edit && (
              <label className="ps-bigup"><Ic n="upload" size={16} /> Upload video
                <input type="file" accept="video/*" hidden onChange={(e) => { readVideo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            )}
          </div>}
      {note && <small className="ps-note">{note}</small>}
      {video && !edit && src && <span className="ps-play"><Ic n="play" size={30} /></span>}
      {edit && (
        <>
          {video && vsrc && <button type="button" className="ps-mbtn ps-m2" onClick={() => vpick.current?.click()}><Ic n="upload" size={14} /> Video</button>}
          {video && <input ref={vpick} type="file" accept="video/*" hidden onChange={(e) => { readVideo(e.target.files?.[0]); e.target.value = ""; }} />}
          <button type="button" className="ps-mbtn" onClick={() => file.current?.click()}><Ic n="image" size={14} /> {src ? "Replace" : video ? "Poster" : "Upload"}</button>
          {src && <button type="button" className="ps-mbtn ps-mdel" onClick={() => upd(video ? { poster: "" } : { img: "" })}><Ic n="x" size={13} /></button>}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => read(e.target.files?.[0])} />
        </>
      )}
    </div>
  );
}

/* ---------- drag & drop question ---------- */
// author: drag the correct option into the answer box to mark it correct. Learner view: drag an option into the box.
function DndOpts({ s, edit, upd, listSet, rmOpt }) {
  const [over, setOver] = useState(false);
  const [dropped, setDropped] = useState(null);
  const grab = (i) => (ev) => { ev.dataTransfer.setData("text/plain", String(i)); ev.dataTransfer.effectAllowed = "move"; };
  const onDrop = (ev) => {
    ev.preventDefault(); setOver(false);
    const i = Number(ev.dataTransfer.getData("text/plain"));
    if (Number.isNaN(i) || i < 0 || i >= s.options.length) return;
    if (edit) upd({ answer: i }); else setDropped(i);
  };
  const shown = edit ? s.answer : dropped;
  const verdict = edit || shown === null ? "" : shown === s.answer ? "right" : "wrong";
  const zoneBorder = over ? "#2563eb" : verdict === "right" ? "#16a34a" : verdict === "wrong" ? "#dc2626" : "currentColor";
  return (
    <div className="ps-dnd" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div onDragOver={(ev) => { ev.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
        onClick={() => !edit && setDropped(null)}
        style={{ minHeight: 64, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, border: `2.5px dashed ${zoneBorder}`, opacity: shown === null && !over ? 0.75 : 1, fontWeight: 700, padding: "10px 16px", textAlign: "center", transition: "all .15s" }}>
        {shown === null || shown === undefined ? (edit ? "Drag the CORRECT option here" : "Drag your answer here") : <span>{s.options[shown]}{edit ? "  ✓ correct answer" : verdict === "right" ? "  ✓" : "  ✗ tap to try again"}</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {s.options.map((o, i) => (
          <div key={i} draggable={!edit} onDragStart={!edit ? grab(i) : undefined} onClick={() => !edit && setDropped(i)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 999, border: `2px solid ${edit && i === s.answer ? "#16a34a" : "currentColor"}`, background: "rgba(255,255,255,.14)", cursor: edit ? "default" : "grab", userSelect: edit ? "auto" : "none" }}>
            {edit && <span draggable onDragStart={grab(i)} title="Drag this into the answer box" style={{ cursor: "grab", fontSize: 18, lineHeight: 1 }}>⠿</span>}
            <Ed edit={edit} v={o} on={(v) => listSet("options", i, v)} ph="Option" />
            {edit && s.options.length > 2 && <button type="button" className="ps-rm" aria-label="Remove option" onClick={() => rmOpt(i)}><Ic n="x" size={12} /></button>}
          </div>
        ))}
        {edit && s.options.length < 6 && <button type="button" className="ps-add" onClick={() => upd({ options: [...s.options, "New option"] })}><Ic n="plus" size={13} /> Add option</button>}
      </div>
    </div>
  );
}

/* ---------- one slide ---------- */
function SlideView({ s, n, title, edit, upd, scale, go, hasPrev, hasNext }) {
  const L = s.layout;
  const set = (k) => (v) => upd({ [k]: v });
  const listSet = (key, i, v) => upd({ [key]: s[key].map((x, j) => (j === i ? v : x)) });
  const pairSet = (key, i, pos, v) => upd({ [key]: s[key].map((p, j) => (j === i ? (pos === 0 ? [v, p[1]] : [p[0], v]) : p)) });
  const bullet = (i) => (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const items = [...s.items]; items.splice(i + 1, 0, "");
      upd({ items });
      setTimeout(() => { const els = document.querySelectorAll(".ps-items .ed"); els[i + 1]?.focus(); }, 30);
    } else if (e.key === "Backspace" && e.currentTarget.innerText === "" && s.items.length > 1) {
      e.preventDefault();
      upd({ items: s.items.filter((_, j) => j !== i) });
    }
  };
  const rmOpt = (i) => upd({
    options: s.options.filter((_, j) => j !== i),
    answer: i === s.answer ? 0 : s.answer > i ? s.answer - 1 : s.answer,
    answers: s.answers.filter((a) => a !== i).map((a) => (a > i ? a - 1 : a)),
  });

  const cls = ["ps", `t-${L}`, s.flip ? "flip" : "", s.bold ? "is-bold" : "", s.ital ? "is-ital" : "", edit ? "is-edit" : "", s.deco === false ? "no-deco" : "", s.accent ? "has-accent" : ""].join(" ");
  const style = { "--bg": s.bg, "--fg": s.fg, "--k": s.k, "--accent": s.accent || undefined, fontFamily: s.font, textAlign: s.align, transform: `scale(${scale})` };

  const qmeta = QUIZ.includes(L) && (s.qtime > 0 || s.pts > 0 || s.level || s.must || s.hint);
  const LV = { easy: "Easy", medium: "Medium", hard: "Hard" };

  const itemsBlock = (
    <>
      <ul className="ps-items">
        {s.items.map((t, i) => (
          <li key={i}>
            <span className="ps-tick"><Ic n={L === "takeaways" ? "bulb" : "check"} size={13} /></span>
            <Ed edit={edit} v={t} on={(v) => listSet("items", i, v)} onKeyDown={bullet(i)} ph="Bullet" />
            {edit && s.items.length > 1 && <button type="button" className="ps-rm" aria-label="Remove bullet" onClick={() => upd({ items: s.items.filter((_, j) => j !== i) })}><Ic n="x" size={12} /></button>}
          </li>
        ))}
      </ul>
      {edit && <button type="button" className="ps-add" onClick={() => upd({ items: [...s.items, "New point"] })}><Ic n="plus" size={13} /> Add bullet</button>}
    </>
  );

  const head = (ph) => (
    <>
      <Ed edit={edit} tag="h2" cls="ps-title" v={s.title} on={set("title")} ph={ph} />
    </>
  );

  return (
    <div className="ps-wrap" style={{ width: 960 * scale, height: 540 * scale }}>
      <div className={cls} style={style}>
        <i className="ps-grid" /><i className="ps-deco d1" /><i className="ps-deco d2" /><i className="ps-deco d3" />
        <div className="ps-head"><span className="ps-brand">{edit ? <EditableBrand /> : <><Logo as="b" cls="" /> <BrandName /></>}</span><small>{title}</small></div>

        {(L === "welcome" || L === "thanks") && (
          <div className="ps-hero">
            {L === "welcome" && <span className="ps-kicker">WELCOME</span>}
            {L === "thanks" && <span className="ps-medal"><Ic n="check" size={34} /></span>}
            <Ed edit={edit} tag="h1" cls="ps-title" v={s.title} on={set("title")} ph="Title" />
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Subtitle" />
            {L === "welcome" && <span className="ps-cert">Start course <Ic n="next" size={15} /></span>}
            {L === "thanks" && <span className="ps-cert"><Ic n="dl" size={15} /> Download certificate</span>}
          </div>
        )}

        {L === "content" && (
          <div className="ps-main">
            <div className="ps-text">
              {head("Slide title")}
              <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Add text" />
              {itemsBlock}
            </div>
            <Media s={s} edit={edit} upd={upd} />
          </div>
        )}

        {(L === "overview" || L === "takeaways") && (
          <div className="ps-stack">
            {head("Slide title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Intro text" />
            {itemsBlock}
          </div>
        )}

        {L === "text" && (
          <div className="ps-stack ps-reading">
            {head("Slide title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Write your text here" />
          </div>
        )}

        {(L === "points" || L === "objectives") && (
          <div className="ps-stack">
            {head("Slide title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Intro text" />
            <div className="ps-cards">
              {s.points.map(([h, t], i) => (
                <div className="ps-card" key={i}>
                  <span className="ps-num">{i + 1}</span>
                  <Ed edit={edit} tag="b" v={h} on={(v) => pairSet("points", i, 0, v)} ph="Heading" />
                  <Ed edit={edit} tag="p" v={t} on={(v) => pairSet("points", i, 1, v)} ph="Description" />
                  {edit && s.points.length > 1 && <button type="button" className="ps-rm" aria-label="Remove card" onClick={() => upd({ points: s.points.filter((_, j) => j !== i) })}><Ic n="x" size={12} /></button>}
                </div>
              ))}
              {edit && s.points.length < 4 && <button type="button" className="ps-card ps-card-add" onClick={() => upd({ points: [...s.points, ["Heading", "Description"]] })}><Ic n="plus" size={20} /> Add card</button>}
            </div>
          </div>
        )}

        {L === "twocol" && (
          <div className="ps-stack">
            {head("Slide title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Intro text" />
            <div className="ps-cols">
              {s.cols.map(([h, t], i) => (
                <div className="ps-col" key={i}>
                  <Ed edit={edit} tag="b" v={h} on={(v) => pairSet("cols", i, 0, v)} ph="Heading" />
                  <Ed edit={edit} tag="p" v={t} on={(v) => pairSet("cols", i, 1, v)} ph="Write the column text" />
                </div>
              ))}
            </div>
          </div>
        )}

        {L === "vidtext" && (
          <div className="ps-main">
            <div className="ps-text">
              {head("Slide title")}
              <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Add text" />
              {itemsBlock}
            </div>
            <Media s={s} edit={edit} upd={upd} video />
          </div>
        )}

        {L === "video" && (
          <div className="ps-stack">
            {head("Slide title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Short description" />
            <Media s={s} edit={edit} upd={upd} video />
          </div>
        )}

        {L === "config" && (
          <div className="ps-stack">
            {head("Quiz title")}
            <Ed edit={edit} cls="ps-body" v={s.body} on={set("body")} ph="Tell learners how the quiz works" />
            <div className="ps-cfg six">
              <div><b>{s.cfg.pass}%</b><span>Pass mark</span></div>
              <div><b>{s.cfg.tries === 0 ? "∞" : s.cfg.tries}</b><span>Attempts</span></div>
              <div><b>{s.cfg.shuffle ? "On" : "Off"}</b><span>Shuffle questions</span></div>
              <div><b>{s.cfg.review ? "On" : "Off"}</b><span>Show answers after</span></div>
              <div><b>{s.cfg.qtime > 0 ? fmtT(s.cfg.qtime) : "None"}</b><span>Time per question</span></div>
              <div><b>{s.cfg.showTimer ? "On" : "Off"}</b><span>Show timer</span></div>
            </div>
          </div>
        )}

        {QUIZ.includes(L) && (
          <div className={`ps-stack ps-quiz${(L === "mcq" || L === "multi") && s.options.length > 4 ? " dense" : ""}${qmeta ? " has-meta" : ""}`}>
            {head("Question title")}
            {qmeta && (
              <div className="ps-qmeta">
                {s.qtime > 0 && <span className="ps-qchip time"><Ic n="clock" size={13} /> {fmtT(s.qtime)}</span>}
                {s.pts > 0 && <span className="ps-qchip pts"><Ic n="award" size={13} /> {fmtPts(s.pts)} {s.pts === 1 ? "pt" : "pts"}{L === "multi" && s.partial ? " · partial" : ""}</span>}
                {s.level && <span className={`ps-qchip lv ${s.level}`}>{LV[s.level]}</span>}
                {s.must && <span className="ps-qchip"><Ic n="lock" size={12} /> Required</span>}
                {s.hint && <span className="ps-qchip hint" title={s.hint}><Ic n="bulb" size={13} /> Hint</span>}
              </div>
            )}
            <Ed edit={edit} cls="ps-q" v={s.q} on={set("q")} ph="Type the question" />

            {L === "mcq" && s.dnd && <DndOpts s={s} edit={edit} upd={upd} listSet={listSet} rmOpt={rmOpt} />}

            {(L === "multi" || (L === "mcq" && !s.dnd)) && (
              <div className="ps-opts">
                {s.options.map((o, i) => {
                  const on = L === "multi" ? s.answers.includes(i) : i === s.answer;
                  const pick = () => (L === "multi" ? upd({ answers: on ? s.answers.filter((a) => a !== i) : [...s.answers, i].sort() }) : upd({ answer: i }));
                  return (
                    <div className={`ps-opt${on ? " right" : ""}`} key={i}>
                      <button type="button" className={`ps-radio${L === "multi" ? " sq" : ""}`} title="Mark as correct answer" disabled={!edit} onClick={pick}>{on && <Ic n="check" size={13} />}</button>
                      <Ed edit={edit} v={o} on={(v) => listSet("options", i, v)} ph="Answer option" />
                      {edit && s.options.length > 2 && <button type="button" className="ps-rm" aria-label="Remove option" onClick={() => rmOpt(i)}><Ic n="x" size={12} /></button>}
                    </div>
                  );
                })}
                {edit && s.options.length < 5 && <button type="button" className="ps-add" onClick={() => upd({ options: [...s.options, "New option"] })}><Ic n="plus" size={13} /> Add option</button>}
              </div>
            )}

            {L === "tf" && (
              <div className="ps-opts ps-tf">
                {["True", "False"].map((t, i) => (
                  <button type="button" key={t} className={`ps-opt${s.answer === i ? " right" : ""}`} disabled={!edit} onClick={() => upd({ answer: i })}>
                    <span className="ps-tfi"><Ic n={i === 0 ? "check" : "x"} size={20} /></span><span>{t}</span>
                  </button>
                ))}
              </div>
            )}

            {L === "short" && (
              <div className="ps-short">
                <div className="ps-input">Learners type their answer here…</div>
                <div className="ps-acc"><em><Ic n="check" size={13} /> Accepted answers</em>
                  <Ed edit={edit} v={s.accepted} on={set("accepted")} ph="Separate answers with commas, e.g. 72, 72 hours" /></div>
              </div>
            )}

            <Ed edit={edit} cls="ps-explain" v={s.explain} on={set("explain")} ph="Feedback shown after answering (optional)" />
          </div>
        )}

        {L === "result" && (
          <div className="ps-stack ps-result">
            {head("Result title")}
            <div className="ps-res">
              <div className="ps-ring">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle className="rb" cx="60" cy="60" r="52" />
                  <circle className="rf" cx="60" cy="60" r="52" strokeDasharray="326.7" strokeDashoffset="49" transform="rotate(-90 60 60)" />
                </svg>
                <b>85%</b><small>Sample score</small>
              </div>
              <div className="ps-msgs">
                <div className="ps-msg pass"><em><Ic n="check" size={13} /> If the learner passes</em><Ed edit={edit} v={s.passMsg} on={set("passMsg")} ph="Message for learners who pass" /></div>
                <div className="ps-msg fail"><em><Ic n="x" size={13} /> If the learner does not pass</em><Ed edit={edit} v={s.failMsg} on={set("failMsg")} ph="Message for learners who do not pass" /></div>
              </div>
            </div>
          </div>
        )}

        <div className="ps-foot">
          <small>Lernevo Academy · Internal training</small>
          <div className="ps-ctl">
            {s.delay > 0 && <span className="ps-chip"><Ic n="clock" size={12} /> Next after {fmtDelay(s.delay)}</span>}
            {s.duration > 0 && <span className="ps-chip"><Ic n="clock" size={12} /> {fmtDelay(s.duration)} limit</span>}
            {s.mandatory && <span className="ps-chip"><Ic n="lock" size={12} /> Mandatory</span>}
            {s.nav && <>
              <button type="button" className="ps-nb" disabled={!go || !hasPrev} onClick={() => go && go(-1)} title="Go to the previous slide"><Ic n="back" size={12} /> Back</button>
              <button type="button" className="ps-nb pri" disabled={!go || !hasNext} onClick={() => go && go(1)} title="Go to the next slide (delay and mandatory apply in the player)">Next <Ic n="next" size={12} /></button>
            </>}
            <b className="ps-pn">{n}</b>
          </div>
        </div>
      </div>
    </div>
  );
}


/* ---------- side-panel form pieces ---------- */
// small icon chosen from the label, so every field card has its own look
const labIcon = (label) => {
  const l = String(label).toLowerCase();
  if (/hint/.test(l)) return "bulb";
  if (/feedback|note/.test(l)) return "note";
  if (/video/.test(l)) return "pplay";
  if (/image|poster|picture/.test(l)) return "image";
  if (/bullet|cards|columns|options/.test(l)) return "list";
  if (/time|second/.test(l)) return "clock";
  if (/head|title/.test(l)) return "text";
  if (/descr|body/.test(l)) return "aL";
  if (/pass|point|difficult|attempt|answer/.test(l)) return "target";
  return "spark";
};
const Field = ({ label, hint, children }) => (
  <div className="pe-f"><span className="pe-lab"><i className="pe-lab-i"><Ic n={labIcon(label)} size={13} /></i>{label}</span>{children}{hint && <small className="pe-hint">{hint}</small>}</div>
);

function StrList({ label, items, onChange, onRemove, min = 1, max = 12, addLabel = "Add bullet", newText = "New point", marks, onMark, square }) {
  return (
    <Field label={`${label} (${items.length})`}>
      {items.map((t, i) => (
        <div className="pe-li" key={i}>
          {marks
            ? <button type="button" className={`pe-mk${marks(i) ? " on" : ""}${square ? " sq" : ""}`} aria-pressed={marks(i)} aria-label="Mark as correct answer" onClick={() => onMark(i)}>{marks(i) && <Ic n="check" size={13} />}</button>
            : <span className="pe-dot" />}
          <input className="pe-in" aria-label={`${label} ${i + 1}`} value={t} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          {items.length > min && <button type="button" className="pe-x" aria-label="Remove" onClick={() => (onRemove ? onRemove(i) : onChange(items.filter((_, j) => j !== i)))}><Ic n="x" size={14} /></button>}
        </div>
      ))}
      {items.length < max && <button type="button" className="pe-addb" onClick={() => onChange([...items, newText])}><Ic n="plus" size={14} /> {addLabel}</button>}
    </Field>
  );
}

function PairList({ label, pairs, onChange, min = 1, max = 4, addLabel = "Add card", ph = ["Heading", "Description"] }) {
  const edit = (i, pos, v) => onChange(pairs.map((p, j) => (j === i ? (pos === 0 ? [v, p[1]] : [p[0], v]) : p)));
  return (
    <Field label={`${label} (${pairs.length})`}>
      {pairs.map(([h, t], i) => (
        <div className="pe-pair" key={i}>
          <input className="pe-in" aria-label={`${label} ${i + 1} heading`} placeholder={ph[0]} value={h} onChange={(e) => edit(i, 0, e.target.value)} />
          <textarea className="pe-ta" rows={2} aria-label={`${label} ${i + 1} description`} placeholder={ph[1]} value={t} onChange={(e) => edit(i, 1, e.target.value)} />
          {pairs.length > min && <button type="button" className="pe-x" aria-label="Remove" onClick={() => onChange(pairs.filter((_, j) => j !== i))}><Ic n="x" size={14} /></button>}
        </div>
      ))}
      {pairs.length < max && <button type="button" className="pe-addb" onClick={() => onChange([...pairs, ["Heading", "Description"]])}><Ic n="plus" size={14} /> {addLabel}</button>}
    </Field>
  );
}

function ImageField({ label, value, onChange }) {
  const f = useRef(null);
  const isData = !!value && value.startsWith("data:");
  const read = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const r = new FileReader();
    r.onload = () => onChange(r.result);
    r.readAsDataURL(file);
  };
  return (
    <Field label={label} hint="Uploads stay in this browser. Keep files small for the demo.">
      <div className="pe-img">
        <input className="pe-in" aria-label={label} value={isData ? "" : value} placeholder={isData ? "Uploaded picture" : "https://…"} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="pe-up-b" aria-label="Upload a picture" onClick={() => f.current?.click()}><Ic n="upload" size={16} /></button>
        <input ref={f} type="file" accept="image/*" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {value && (
        <div className="pe-thumbrow">
          <img src={value} alt="" /><span>{isData ? "Uploaded picture" : "Linked picture"}</span>
          <button type="button" onClick={() => onChange("")}>Remove</button>
        </div>
      )}
    </Field>
  );
}

/* ---------- load / save ---------- */
// the very first starter deck (Data Protection content for every course). If a course still holds exactly that
// untouched deck but should have its own template, swap it for the right one.
/* ---------- read aloud engine (also exported for Preview.js) ---------- */
// speaks `text`; onWord(start, end) fires for each word being read, onEnd() when finished. Returns a cancel function.
const speakText = ({ text, voices = [], lang = "en-IN", rate = 1, who = "v1", onWord, onEnd, onError, _retry = false }) => {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  if (!synth) return null;
  // some laptops load their voice list late (or return an empty list the first time), so ask the browser again right now
  const list = voices.length ? voices : (synth.getVoices ? synth.getVoices() : []);
  let { voice, exact } = pickVoice(list, lang, who);
  if (_retry) { voice = null; exact = false; }   // second try: let the browser use its own default voice
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice ? voice.lang : (_retry ? "en-US" : lang); u.rate = rate; u.pitch = voicePitch(who, exact); u.volume = 1;
  if (voice) u.voice = voice;
  speakText.keep = u;   // Chrome can garbage-collect a running utterance and then never fires onend, so hold a reference
  let done = false, started = false, startT = null, watch = null, keep = null, cancelRetry = null;
  const clear = () => { clearTimeout(startT); clearTimeout(watch); clearInterval(keep); };
  const fin = () => { if (!done) { done = true; clear(); if (onEnd) onEnd(); } };
  u.onstart = () => {
    started = true; clearTimeout(watch);
    // Chrome silently stops long speech (~15 s) on online voices; a pause/resume every 10 s keeps it going
    keep = setInterval(() => { if (!synth.speaking) return clearInterval(keep); synth.pause(); synth.resume(); }, 10000);
  };
  u.onboundary = (e) => {
    if (!onWord || e.name === "sentence") return;
    const m = /^\S+/.exec(text.slice(e.charIndex));
    onWord(e.charIndex, e.charIndex + (e.charLength || (m ? m[0].length : 0)));
  };
  u.onend = fin;
  u.onerror = (e) => {
    const bad = e && e.error && e.error !== "canceled" && e.error !== "interrupted";
    if (bad && !_retry && !done && e.error !== "not-allowed") { done = true; clear(); cancelRetry = speakText({ text, voices, lang, rate, who, onWord, onEnd, onError, _retry: true }); return; }
    if (bad && onError && !done) onError(e.error);
    fin();
  };
  synth.cancel();
  // calling speak() in the same tick as cancel() makes Chrome / Edge drop the speech on many laptops, so wait a moment
  startT = setTimeout(() => {
    if (done) return;
    try { synth.resume(); synth.speak(u); } catch (e) { if (onError) onError("failed"); return fin(); }
    // if nothing has started after 6 s this laptop has no working voice for it
    watch = setTimeout(() => {
      if (started || done) return;
      synth.cancel();
      if (!_retry) { done = true; clear(); cancelRetry = speakText({ text, voices, lang, rate, who, onWord, onEnd, onError, _retry: true }); return; }
      if (onError) onError("no-voice");
      fin();
    }, 4000);
  }, 80);
  return () => { done = true; clear(); if (cancelRetry) cancelRetry(); synth.cancel(); };
};

/* ---------- colour contrast ---------- */
/* ---------- scoring (also exported for Preview.js / the player) ---------- */
// marks a learner earns for a question. picked: option index (mcq), 0 = True / 1 = False (tf), array of option indexes (multi)
const scoreAnswer = (s, picked) => {
  const pts = Number(s.pts) || 0;
  if (s.layout === "mcq" || s.layout === "tf") return picked === s.answer ? pts : 0;
  if (s.layout === "multi") {
    const right = s.answers || [], got = picked || [];
    const hit = got.filter((a) => right.includes(a)).length, wrong = got.length - hit;
    if (!s.partial) return hit === right.length && wrong === 0 ? pts : 0;          // all or nothing
    const net = Math.max(0, hit - (s.penalty ? wrong : 0));                         // partial marks
    return Math.round(((pts * net) / (right.length || 1)) * 100) / 100;
  }
  return 0;                                                                         // short answer: the player checks the text
};
const PointsFields = ({ cur, upd, quiet }) => {
  const [txt, setTxt] = useState(String(cur.pts));
  useEffect(() => { if (parseFloat(txt) !== cur.pts) setTxt(String(cur.pts)); }, [cur.pts, cur.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const multi = cur.layout === "multi", n = (cur.answers || []).length;
  return (<>
    <Field label="Points for a correct answer">
      <Chips opts={POINTS} val={cur.pts} on={(v) => upd({ pts: v })} />
      <div className="pe-pts-in">
        <label htmlFor="pe-pts">Or type your own (0.5, 1.5, 2…)</label>
        <input id="pe-pts" className="pe-in" type="number" min="0" max="100" step="0.5" value={txt}
          onChange={(e) => { setTxt(e.target.value); const v = parseFloat(e.target.value); if (!Number.isNaN(v)) quiet({ pts: Math.min(100, Math.max(0, Math.round(v * 100) / 100)) }); }} />
      </div>
    </Field>
    {multi && (<>
      <Switch on={!!cur.partial} set={(v) => upd({ partial: v })} t="Partial marks"
        d={cur.partial ? (n > 0 ? `Each correct answer earns ${fmtPts(cur.pts / n)} of ${fmtPts(cur.pts)}` : "Mark the correct answers first") : "Give some marks when only some answers are right"} />
      {cur.partial && <Switch on={!!cur.penalty} set={(v) => upd({ penalty: v })} t="Deduct for wrong choices" d="Each wrong pick cancels one correct answer's marks" />}
    </>)}
  </>);
};

const hexes = (str) => (String(str || "").match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || []).map((h) => (h.length === 4 ? "#" + [...h.slice(1)].map((c) => c + c).join("") : h));
const lumOf = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratioOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// worst contrast between the text colour and the background (gradients: every colour in it); null when it can't be worked out
const minContrast = (fg, bg) => { const f = hexes(fg)[0], bs = hexes(bg); if (!f || !bs.length) return null; return Math.min(...bs.map((b) => ratioOf(f, b))); };

/* ---------- check before publishing ---------- */
const checkSlide = (s) => {
  const out = [];
  if (s.layout !== "config" && !slideText(s).trim()) out.push(["warn", "This slide has no text"]);
  if (QUIZ.includes(s.layout)) {
    const opts = s.options || [];
    if (!String(s.q || "").trim()) out.push(["err", "The question is empty"]);
    if (s.layout === "mcq" || s.layout === "multi") {
      if (opts.length < 2) out.push(["err", "Needs at least 2 answer options"]);
      if (opts.some((o) => !String(o).trim())) out.push(["err", "An answer option is empty"]);
      if (s.layout === "mcq" && !(s.answer >= 0 && s.answer < opts.length)) out.push(["err", "No correct answer is selected"]);
      if (s.layout === "multi" && !(s.answers || []).some((a) => a >= 0 && a < opts.length)) out.push(["err", "No correct answer is selected"]);
    }
    if (s.layout === "multi" && s.partial && (s.answers || []).length < 2) out.push(["warn", "Partial marks need at least 2 correct answers"]);
    if (s.layout === "short" && !String(s.accepted || "").trim()) out.push(["err", "No accepted answer is entered"]);
  }
  if (s.duration > 0 && s.delay > s.duration) out.push(["err", "Next button delay is longer than the slide duration"]);
  const v = s.voice || {};
  if (s.delay > 0 && !s.nav) out.push(["warn", "A Next delay is set but the navigation buttons are hidden"]);
  if (v.mode === "audio" && !v.has) out.push(["warn", "“My voice” is on but no audio has been added"]);
  const c = minContrast(s.fg, s.bg);
  if (c !== null && c < 3) out.push(["warn", `Text colour is hard to read on the background (contrast ${c.toFixed(1)}:1)`]);
  return out;
};

/* ---------- CSV import of questions ---------- */
const loadXlsx = () => new Promise((res, rej) => {
  if (window.XLSX) return res(window.XLSX);
  const sc = document.createElement("script");
  sc.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
  sc.onload = () => res(window.XLSX); sc.onerror = () => rej(new Error("xlsx")); document.head.appendChild(sc);
});
// columns: type, question, option 1..6, answer, explanation
const CSV_TEMPLATE = [
  "type,question,option 1,option 2,option 3,option 4,option 5,option 6,answer,explanation",
  "mcq,Which of these is a lawful basis?,Consent,Curiosity,Boredom,,,,A,Consent is a lawful basis.",
  "multi,Which are valid lawful bases? (select all),Consent,Legal obligation,Curiosity,Contract,,,A;B;D,Curiosity is never a lawful basis.",
  "tf,An email address can be personal data.,,,,,,,true,It can identify a person.",
  "short,How many hours do we have to report a breach?,,,,,,,72;72 hours,Report within 72 hours.",
].join("\n");
const parseCsv = (text) => {
  const rows = []; let row = [], cell = "", q = false;
  const t = String(text).replace(/^\uFEFF/, "");
  const head = t.split(/\r?\n/)[0] || "";
  const d = [",", ";", "\t"].map((c) => [c, head.split(c).length]).sort((x, y) => y[1] - x[1])[0][0];   // comma, semicolon or tab
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cell); cell = ""; rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim()));
};
const TYPE_ALIAS = { mcq: "mcq", single: "mcq", "multiple choice": "mcq", multi: "multi", multiple: "multi", "multiple answer": "multi", tf: "tf", "true/false": "tf", "true or false": "tf", short: "short", "short answer": "short" };
const optIdx = (v, n) => { const x = String(v).trim().toUpperCase(); const i = /^[A-F]$/.test(x) ? x.charCodeAt(0) - 65 : /^[1-6]$/.test(x) ? Number(x) - 1 : -1; return i >= 0 && i < n ? i : -1; };
const csvToSlides = (text, startNo = 1) => {
  const rows = parseCsv(text), ok = [], bad = [];
  if (rows.length && String(rows[0][0]).trim().toLowerCase() === "type") rows.shift();
  rows.forEach((r, k) => {
    const rn = k + 2, c = r.map((x) => String(x ?? "").trim());
    const layout = TYPE_ALIAS[c[0].toLowerCase()];
    if (!layout) return bad.push(`Row ${rn}: type “${c[0] || "empty"}” is not mcq, multi, tf or short`);
    if (!c[1]) return bad.push(`Row ${rn}: the question is empty`);
    const options = c.slice(2, 8).filter(Boolean), ans = c[8] || "", explain = c[9] || "";
    const o = { title: `Question ${startNo + ok.length}`, q: c[1], explain };
    if (layout === "mcq" || layout === "multi") {
      if (options.length < 2) return bad.push(`Row ${rn}: needs at least 2 options`);
      o.options = options;
      if (layout === "mcq") { const i = optIdx(ans, options.length); if (i < 0) return bad.push(`Row ${rn}: the answer “${ans}” does not match an option`); o.answer = i; o.answers = [i]; }
      else { const ids = [...new Set(ans.split(/[;|]/).map((x) => optIdx(x, options.length)))].filter((i) => i >= 0).sort(); if (!ids.length) return bad.push(`Row ${rn}: no valid correct answers (use A;B or 1;2)`); o.answers = ids; }
    } else if (layout === "tf") {
      const a = ans.toLowerCase();
      if (["true", "t", "yes"].includes(a)) o.answer = 0; else if (["false", "f", "no"].includes(a)) o.answer = 1; else return bad.push(`Row ${rn}: the answer must be true or false`);
    } else {
      if (!ans) return bad.push(`Row ${rn}: no accepted answer`);
      o.accepted = ans.split(/[;|]/).map((x) => x.trim()).filter(Boolean).join(", ");
    }
    ok.push(mk(layout, o));
  });
  const fmt = ok.length === 0 && bad.length > 0 && bad.every((b) => b.includes("is not mcq"));   // the file is not a question list at all
  return { ok, bad: fmt ? [] : bad, fmt };
};

const OLD_SIG = "welcome|overview|objectives|content:What is personal data|points:The six principles|text:Lawful basis|video:Breach response|twocol:Safe sharing|config|mcq:Question 1|multi:Question 2|tf:Question 3|short:Question 4|mcq:Question 5|result|thanks|takeaways";
const FIXED = ["welcome", "overview", "objectives", "config", "result", "thanks", "takeaways"];
const sigOf = (arr) => arr.map((s) => (FIXED.includes(s.layout) ? s.layout : `${s.layout}:${s.title}`)).join("|");
const isOldStarter = (arr) => {
  if (sigOf(arr) !== OLD_SIG) return false;
  const c = arr.find((x) => x.layout === "content");
  return !!c && c.body === "Personal data is any information that can identify a living person.";
};

const loadBase = (KEY, course) => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    const arr = Array.isArray(v) ? v : v && v.slides;
    if (Array.isArray(arr) && arr.length) {
      if (tplIndex(course) !== 0 && isOldStarter(arr)) return { slides: starterSlides(course), brand: starterBrand(course) };
      return { slides: bySec(arr.map(norm)), brand: v && v.brand ? { ...BRAND0, ...v.brand } : BRAND0 };
    }
  } catch (e) { /* ignore */ }
  return { slides: starterSlides(course), brand: starterBrand(course) };
};
/* ---------- Question bank -> course ----------
   "Add to course" in the Question bank saves the question into course.bankQuestions
   (localStorage "content-studio-courses"). Turn each one into a real question slide here.
   Drag & Drop comes in as a single-answer question (pick the right option). Rearrange and Matching Pairs have no slide here yet, so they are skipped. */
const BANK_COURSES_KEY = "content-studio-courses";
const bankToSlide = (b) => {
  const common = { bankId: b.id, title: "Question", q: b.question || "", explain: b.explanation || "", hint: b.description || "", pts: Number(b.marks) || 1, must: b.mandatory !== false };
  if (b.type === "Multiple Choice" || b.type === "Drag & Drop") return S("mcq", { ...common, dnd: b.type === "Drag & Drop", q: b.type === "Drag & Drop" ? (b.question || "").replace(/^\s*drag the correct answer:?\s*/i, "") : common.q, options: (b.options && b.options.length ? b.options : ["Option A", "Option B"]), answer: (b.correct && b.correct[0]) || 0 });
  if (b.type === "Multiple Answer") return S("multi", { ...common, options: (b.options && b.options.length ? b.options : ["Option A", "Option B"]), answers: b.correct && b.correct.length ? b.correct : [0] });
  if (b.type === "True / False") return S("tf", { ...common, answer: (b.correct && b.correct[0]) || 0 });
  if (b.type === "Short Answer") return S("short", { ...common, accepted: b.answer || "" });
  return null;
};
const goneOf = (KEY) => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && Array.isArray(v.bankGone) ? v.bankGone : []; } catch (e) { return []; } };
const bankSeenOf = (KEY, slides) => {
  let old = [];
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Array.isArray(v.bankSeen)) old = v.bankSeen; } catch (e) { /* ignore */ }
  return [...new Set([...old, ...slides.map((x) => x.bankId).filter(Boolean)])];
};
const withBank = (slides, KEY, course) => {
  try {
    const stored = JSON.parse(localStorage.getItem(BANK_COURSES_KEY));
    const mine = Array.isArray(stored) ? stored.find((c) => String(c.id) === String(course.id)) : null;
    const bank = [...((mine && mine.bankQuestions) || []), ...(course.bankQuestions || [])];
    const seen = [...bankSeenOf(KEY, slides), ...goneOf(KEY)];
    const fresh = [];
    bank.forEach((b) => {
      if (!b || !b.id || seen.includes(b.id) || fresh.some((f) => f.bankId === b.id)) return;
      const sl = bankToSlide(b);
      if (sl) fresh.push(norm(sl));
    });
    return fresh.length ? bySec([...slides, ...fresh]) : slides;
  } catch (e) { return slides; }
};
const load = (KEY, course) => { const r = loadBase(KEY, course); return { ...r, slides: withBank(r.slides, KEY, course) }; };
const loadCourse = (course) => load(`lernevo.edit.${course.id}`, course);
// real numbers for the course cards: whatever the editor holds (or would open with)
const courseStats = (course) => {
  const sl = loadCourse(course).slides;
  return { slides: sl.length, q: sl.filter((x) => QUIZ.includes(x.layout)).length };
};

/* ---------- editor ---------- */
export default function Edit({ course, onBack, onPreview, onDuration, onPublished, startSlideId }) {
  // course duration (minutes) typed in Create content: shown in Settings and kept in sync with the course card
  const [courseMin, setCourseMin] = useState(String(course.min || 20));
  const KEY = `lernevo.edit.${course.id}`;
  const [init] = useState(() => load(KEY, course));
  const [hist, setHist] = useState({ past: [], present: init.slides, future: [] });
  const [brand, setBrand] = useState(init.brand);
  const slides = hist.present;
  const [selId, setSelId] = useState(() => (slides.some((x) => x.id === startSlideId) ? startSlideId : (slides[0] ? slides[0].id : null)));   // startSlideId: open on this slide (used by the Templates page)
  const [title, setTitle] = useState(course.title);
  const [tab, setTab] = useState("design");
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(null);      // { sec, all }
  const [rowMenu, setRowMenu] = useState(null);
  const [closed, setClosed] = useState({});
  const [zoom, setZoom] = useState(1);
  const [tmenu, setTmenu] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [brandCfg] = useBrand();
  const [saved, setSaved] = useState("saved");
  const [toast, setToast] = useState("");
  const [dragId, setDragId] = useState(null);
  const [box, setBox] = useState({ w: 900, h: 560 });
  const stage = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [pv, setPv] = useState("");   // which voice card is being previewed
  const stopRef = useRef(null);
  const [hl, setHl] = useState(null);   // [start, end] of the word being read
  const hlRef = useRef(null);
  const [chk, setChk] = useState(null); // pre-publish check results
  const [imp, setImp] = useState(null); // CSV import dialog: { name, ok, bad }
  const [rec, setRec] = useState(false);
  const [voices, setVoices] = useState([]);
  const audioRef = useRef(null);
  const recRef = useRef(null);

  const idx = Math.max(0, slides.findIndex((x) => x.id === selId));
  const empty = slides.length === 0;
  const base = slides[idx] || mk("welcome", { id: "__none" });   // stand-in so the panels never crash while there are no slides
  const cur = { qtime: 0, pts: 1, level: "", hint: "", must: false, shufOpt: false, accent: "", deco: true, ...base,
    cfg: { qtime: 0, showTimer: true, autoNext: true, ...(base.cfg || {}) } };

  /* slides without "Override branding" follow the course branding */
  const eff = (s) => (s.ownBrand ? s : { ...s, bg: brand.bg, fg: brand.fg, font: brand.font, accent: brand.accent || "" });
  const look = eff(cur);
  const setLook = (p) => (cur.ownBrand ? upd(p) : setBrand((b) => ({ ...b, ...p })));

  /* history (slides are always kept grouped by section) */
  const commit = useCallback((fn) => setHist((h) => ({ past: [...h.past.slice(-60), h.present], present: bySec(fn(h.present)), future: [] })), []);
  const undo = useCallback(() => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h)), []);
  const redo = useCallback(() => setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h)), []);
  const upd = useCallback((patch) => commit((sl) => sl.map((x) => (x.id === selId ? { ...x, ...patch } : x))), [commit, selId]);
  // change without adding an undo step (typing numbers / notes)
  const quiet = (patch) => setHist((h) => ({ ...h, present: h.present.map((x) => (x.id === selId ? { ...x, ...patch } : x)) }));

  /* ---- narration ---- */
  const vc0 = { ...DEFAULT_VOICE, ...(cur.voice || {}) };
  const vc1 = VLANGS.some(([v]) => v === vc0.lang) ? vc0 : { ...vc0, lang: DEFAULT_VOICE.lang };
  const vc = { ...vc1, who: VOICE_OPTS.some(([k]) => k === vc1.who) ? vc1.who : "v1" };
  const setVoice = (p) => upd({ voice: { ...vc, ...p } });
  const hasVoice = voices.length === 0 || voices.some((v) => v.lang.toLowerCase().startsWith(vc.lang.slice(0, 2)));

  useEffect(() => {
    if (!("speechSynthesis" in window)) return undefined;
    const f = () => setVoices(window.speechSynthesis.getVoices());
    f();
    window.speechSynthesis.addEventListener?.("voiceschanged", f);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", f);
  }, []);

  const stopVoice = useCallback(() => {
    try { window.speechSynthesis?.cancel(); } catch (e) { /* ignore */ }
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (stopRef.current) { stopRef.current(); stopRef.current = null; }
    setPlaying(false); setPv(""); setHl(null);
  }, []);
  useEffect(() => { if (hlRef.current) hlRef.current.scrollIntoView({ block: "nearest" }); }, [hl]);
  useEffect(() => stopVoice, [selId, stopVoice]);   // stop when the slide changes / editor closes

  const speakTts = (text, who, tag) => {
    if (!("speechSynthesis" in window)) return flash("This browser can't read aloud");
    if (stopRef.current) stopRef.current();
    setHl(null);
    stopRef.current = speakText({
      text, voices, lang: vc.lang, rate: vc.rate, who,
      onWord: (a, b) => setHl([a, b]),
      onEnd: () => { stopRef.current = null; setPlaying(false); setPv(""); setHl(null); },
      onError: (code) => flash(code === "not-allowed" ? "Click anywhere on the page once, then press Listen again" : "This laptop has no working voice for Read aloud. Install a voice in system settings, or use “My voice”"),
    });
    setPlaying(true); setPv(tag);
  };
  // listen to a voice reading this slide before choosing it
  const previewVoice = (who) => {
    if (playing && pv === who) return stopVoice();
    stopVoice();
    const text = slideText(cur);
    if (!text) return flash("This slide has no text yet");
    speakTts(text, who, who);
  };

  // the toolbar Listen button only works once a voice is switched on for this slide
  const canImport = !empty && QUIZ.includes(cur.layout);   // Import works only while a question slide is open
  const canListen = vc.mode === "tts" || (vc.mode === "audio" && vc.has);
  const playVoice = async () => {
    if (playing) return stopVoice();
    if (vc.mode === "tts") {
      speakTts(slideText(cur), vc.who, "slide");
    } else if (vc.mode === "audio") {
      const b = await aGet(cur.id).catch(() => null);
      if (!b) { flash("This slide's recording is saved only on the laptop that made it, so reading aloud instead"); return speakTts(slideText(cur), vc.who, "slide"); }
      const a = new Audio(URL.createObjectURL(b)); a.playbackRate = vc.rate; audioRef.current = a;
      a.onended = () => setPlaying(false);
      a.onerror = () => { setPlaying(false); flash("This browser can't play that audio format. Upload an MP3 instead"); };
      a.play().then(() => setPlaying(true)).catch((e) => { setPlaying(false); if (!(e && e.name === "NotSupportedError")) flash("Couldn't play the audio"); });
    } else flash("Turn on a voice in the Voice tab first");
  };

  const saveAudio = async (blob, name, id) => {
    try { await aPut(id, blob); } catch (e) { return flash("Couldn't store the audio"); }
    commit((sl) => sl.map((x) => (x.id === id ? { ...x, voice: { ...DEFAULT_VOICE, ...(x.voice || {}), mode: "audio", has: true, name } } : x)));
    flash("Voice saved to this slide");
  };
  const pickAudio = (f) => { if (!f) return; if (f.type.startsWith("audio/")) saveAudio(f, f.name, selId); else flash("Please choose an audio file"); };
  const pickVideo = async (f) => {
    if (!f) return;
    const id = selId;
    const err = await storeVideo(f, id);
    if (err) return flash(err);
    commit((sl) => sl.map((x) => (x.id === id ? { ...x, vfile: f.name, vver: Date.now() } : x)));
    flash("Video added to this slide");
  };
  const removeVideo = () => { const id = selId; aDel(`v:${id}`).catch(() => {}); upd({ vfile: "", vver: 0 }); };
  const toggleRec = async () => {
    if (rec) { recRef.current?.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return flash("Recording isn't supported in this browser");
    const id = selId;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); const chunks = [];
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(false); saveAudio(new Blob(chunks, { type: mr.mimeType || "audio/webm" }), "My recording", id); };
      recRef.current = mr; mr.start(); setRec(true);
    } catch (e) { flash("Microphone permission was blocked"); }
  };
  const removeAudio = async () => { stopVoice(); await aDel(cur.id).catch(() => {}); setVoice({ has: false, name: "", mode: "none" }); };

  /* keep selection valid after undo/redo */
  useEffect(() => { if (slides.length && !slides.some((x) => x.id === selId)) setSelId(slides[0].id); }, [slides, selId]);

  /* autosave */
  useEffect(() => {
    setSaved("saving");
    const t = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify({ v: 2, slides, brand, bankSeen: bankSeenOf(KEY, slides), bankGone: goneOf(KEY) })); setSaved("saved"); } catch (e) { setSaved("local"); }
    }, 500);
    return () => clearTimeout(t);
  }, [slides, brand, KEY]);

  /* save right now: Save button, Ctrl/Cmd+S, Back, Preview, and when the editor closes */
  const latest = useRef({ slides, brand });
  latest.current = { slides, brand };
  const saveNow = (say) => {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 2, slides: latest.current.slides, brand: latest.current.brand, bankSeen: bankSeenOf(KEY, latest.current.slides), bankGone: goneOf(KEY) })); setSaved("saved"); if (say) { setToast("Saved"); setTimeout(() => setToast(""), 1800); } } catch (e) { setSaved("local"); }
  };
  useEffect(() => () => { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, slides: latest.current.slides, brand: latest.current.brand, bankSeen: bankSeenOf(KEY, latest.current.slides), bankGone: goneOf(KEY) })); } catch (e) { /* ignore */ } }, [KEY]);
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow(true); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  /* stage size → fit scale */
  useEffect(() => {
    if (!stage.current) return undefined;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(stage.current);
    return () => ro.disconnect();
  }, []);
  const fit = Math.max(0.3, Math.min((box.w - 56) / 960, (box.h - 70) / 540));
  const scale = fit * zoom;

  /* slide actions */
  const addSlide = (layout, sec = SEC_OF[layout], atEnd = false) => {
    const s = mk(layout, NEW_DEFAULTS[layout]); s.sec = sec;
    // a Quiz instructions slide starts with the pass mark and attempts chosen in Create content
    if (layout === "config" && course.pass != null) s.cfg = { ...s.cfg, pass: Math.max(0, Math.min(100, course.pass)), tries: Math.max(0, Math.min(20, course.tries ?? s.cfg.tries)) };
    commit((sl) => {
      const a = [...sl];
      let at;
      if (!atEnd && cur.sec === sec) at = idx + 1;
      else { let last = -1; a.forEach((x, i) => { if (x.sec === sec) last = i; }); at = last >= 0 ? last + 1 : a.length; }
      a.splice(at, 0, s); return a;
    });
    setSelId(s.id); setMenu(false); setPicker(null);
    setClosed((o) => ({ ...o, [sec]: false }));
  };
  useEffect(() => {
    if (!picker) return undefined;
    const esc = (e) => { if (e.key === "Escape") setPicker(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [picker]);
  const dupSlide = () => {
    if (empty) return;
    const c = { ...cur, id: uid(), items: [...cur.items], points: cur.points.map((p) => [...p]), cols: cur.cols.map((p) => [...p]), options: [...cur.options], answers: [...cur.answers], cfg: { ...cur.cfg }, voice: { ...DEFAULT_VOICE, ...(cur.voice || {}) } };
    if (cur.voice?.has) aGet(cur.id).then((b) => b && aPut(c.id, b)).catch(() => {});
    if (cur.vfile) aGet(`v:${cur.id}`).then((b) => b && aPut(`v:${c.id}`, b)).catch(() => {});
    commit((sl) => { const a = [...sl]; a.splice(idx + 1, 0, c); return a; });
    setSelId(c.id);
  };
  const delSlide = () => {
    if (empty) return;
    const next = slides[idx + 1] || slides[idx - 1] || null;
    if (cur.bankId) {   // a question taken from the bank: forget it, so "Add to course" can put it back later
      try {
        const v = JSON.parse(localStorage.getItem(KEY));
        if (v && !Array.isArray(v)) localStorage.setItem(KEY, JSON.stringify({ ...v, bankSeen: (v.bankSeen || []).filter((i) => i !== cur.bankId), bankGone: [...new Set([...(v.bankGone || []), cur.bankId])] }));
        const cs = JSON.parse(localStorage.getItem(BANK_COURSES_KEY));
        if (Array.isArray(cs)) localStorage.setItem(BANK_COURSES_KEY, JSON.stringify(cs.map((c) => (String(c.id) === String(course.id) && Array.isArray(c.bankQuestions) ? { ...c, bankQuestions: c.bankQuestions.filter((b) => b.id !== cur.bankId) } : c))));
      } catch (er) { /* ignore */ }
    }
    commit((sl) => sl.filter((x) => x.id !== cur.id));
    setSelId(next ? next.id : null);
    flash("Slide deleted. Press Ctrl+Z to undo");
  };
  const move = (d) => {
    const j = idx + d; if (j < 0 || j >= slides.length) return;
    const o = slides[j];
    if (o.sec !== cur.sec && !okIn(cur.layout, o.sec)) return flash(`${LAY[cur.layout].n} slides cannot go in ${o.sec}`);
    commit((sl) => {
      const a = [...sl];
      if (o.sec === cur.sec) [a[idx], a[j]] = [a[j], a[idx]];
      else a[idx] = { ...cur, sec: o.sec };          // crossing a section edge moves it into that section
      return a;
    });
  };
  const drop = (toId) => {
    if (!dragId || dragId === toId) return;
    const m0 = slides.find((x) => x.id === dragId), t0 = slides.find((x) => x.id === toId);
    if (m0 && t0 && !okIn(m0.layout, t0.sec)) { flash(`${LAY[m0.layout].n} slides cannot go in ${t0.sec}`); setDragId(null); return; }
    commit((sl) => {
      const from = sl.findIndex((x) => x.id === dragId);
      const to = sl.findIndex((x) => x.id === toId);
      const sec = sl[to].sec;
      const a = [...sl]; const [m] = a.splice(from, 1);
      const t = a.findIndex((x) => x.id === toId);
      a.splice(from < to ? t + 1 : t, 0, { ...m, sec }); return a;
    });
    setDragId(null);
  };
  const dropSec = (sec) => {
    if (!dragId) return;
    const m0 = slides.find((x) => x.id === dragId);
    if (m0 && !okIn(m0.layout, sec)) { flash(`${LAY[m0.layout].n} slides cannot go in ${sec}`); setDragId(null); return; }
    commit((sl) => { const m = sl.find((x) => x.id === dragId); return m ? [...sl.filter((x) => x.id !== dragId), { ...m, sec }] : sl; });
    setDragId(null);
  };
  const setLayout = (layout) => upd({
    layout,
    ...(layout === "welcome" || layout === "thanks" ? { align: "center" } : {}),
    ...(layout === "multi" ? { answers: cur.answers && cur.answers.length ? cur.answers : [cur.answer || 0] } : {}),
    ...(layout === "mcq" && cur.layout === "multi" ? { answer: (cur.answers && cur.answers[0]) || 0 } : {}),
    ...(layout === "tf" ? { answer: cur.answer > 1 ? 0 : cur.answer } : {}),
  });

  const go = (d) => { const j = idx + d; if (j >= 0 && j < slides.length) setSelId(slides[j].id); };
  const flash = (m) => { setToast(m); setTimeout(() => setToast(""), 2200); };
  const publishCheck = () => {
    const groups = slides.map((x, i) => ({ id: x.id, n: i + 1, name: rowName(x), issues: checkSlide(eff(x)) })).filter((g) => g.issues.length);
    setChk(groups);
  };
  const jumpTo = (id) => { setSelId(id); setChk(null); };
  const pickFile = async (f) => {
    if (!f) return;
    try {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      let text;
      if (["xlsx", "xls", "xlsm", "ods"].includes(ext)) {
        const X = await loadXlsx();
        const wb = X.read(await f.arrayBuffer(), { type: "array" });
        text = X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
      } else text = await f.text();
      const q = slides.filter((x) => QUIZ.includes(x.layout)).length;
      setImp({ name: f.name, ...csvToSlides(text, q + 1) });
    } catch (e) { setImp({ name: f.name, ok: [], bad: [], fmt: true }); }
  };
  const downloadTemplate = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: "text/csv" }));
    a.download = "questions-template.csv"; a.click();
  };
  const addImported = () => {
    if (!imp || !imp.ok.length) return;
    const n = imp.ok.length;
    commit((sl) => { const i = sl.findIndex((x) => x.id === selId), a = [...sl]; a.splice(i + 1, 0, ...imp.ok); return a; });
    setSelId(imp.ok[0].id); setImp(null); flash(`${n} question${n === 1 ? "" : "s"} added`);
  };

  /* shortcuts (ignored while typing) */
  useEffect(() => {
    const h = (e) => {
      const t = e.target;
      if (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); dupSlide(); }
      else if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); if (slides.length) setSelId(slides[Math.min(idx + 1, slides.length - 1)].id); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); if (slides.length) setSelId(slides[Math.max(idx - 1, 0)].id); }
      else if (e.key === "Delete") delSlide();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });


  /* ---- Content tab: fields depend on the slide type ---- */
  const area = (label, key, rows, ph, hint) => (
    <Field label={label} hint={hint}>
      <div className="pe-tawrap">
        <textarea className="pe-ta" rows={rows} aria-label={label} value={cur[key]} placeholder={ph}
          onChange={(e) => quiet({ [key]: key === "title" ? e.target.value.replace(/\n/g, " ") : e.target.value })} />
        <span className="pe-count" aria-hidden="true">{String(cur[key] || "").length}</span>
      </div>
    </Field>
  );
  const rmOptEd = (i) => upd({
    options: cur.options.filter((_, j) => j !== i),
    answer: i === cur.answer ? 0 : cur.answer > i ? cur.answer - 1 : cur.answer,
    answers: cur.answers.filter((a) => a !== i).map((a) => (a > i ? a - 1 : a)),
  });
  const heading = area("Heading", "title", 2, "Slide heading");
  const desc = area("Description", "body", 3, "Short supporting paragraph");
  const bullets = <StrList label="Bullet points" items={cur.items} onChange={(items) => quiet({ items })} />;
  const feedback = area("Feedback after answering", "explain", 3, "Shown to learners after they answer (optional)");
  const isChoice = cur.layout === "mcq" || cur.layout === "multi";
  const quizOpts = (<>
    <div className="pe-time">
      <div className="pe-time-h">
        <span className="pe-time-i"><Ic n="clock" size={18} /></span>
        <span><b>Time for this question</b><small>{cur.qtime > 0 ? "Countdown starts when the question opens" : "Learners can take as long as they need"}</small></span>
        <em>{cur.qtime > 0 ? fmtT(cur.qtime) : "∞"}</em>
      </div>
      <Chips opts={QTIMES} val={cur.qtime} on={(v) => upd({ qtime: v })} />
      <label className="pe-lab sm" htmlFor="pe-qt">Custom time (seconds)</label>
      <input id="pe-qt" className="pe-in" type="number" min="0" max="3600" value={cur.qtime} onChange={(e) => quiet({ qtime: clamp(e.target.value, 0, 3600) })} />
      <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => (QUIZ.includes(x.layout) ? { ...x, qtime: cur.qtime } : x))); flash("Time applied to every question"); }}>Apply to all questions</button>
    </div>
    <PointsFields cur={cur} upd={upd} quiet={quiet} />
    <Field label="Difficulty"><Chips opts={LEVELS} val={cur.level} on={(v) => upd({ level: v })} /></Field>
    {area("Hint", "hint", 2, "A small clue (optional)", "Learners can open this if they get stuck.")}
    {isChoice && <Switch on={cur.shufOpt} set={(v) => upd({ shufOpt: v })} t="Shuffle answer options" d="Different order each time" />}
    <Switch on={cur.must} set={(v) => upd({ must: v })} t="Answer required" d="Learner must answer to continue" />
  </>);
  let contentBody;
  const videoFields = (<>
        <Field label="Upload a video" hint="MP4 (H.264) or WebM works best. The file stays on this device.">
          <label className="pe-btn full pe-up"><Ic n="upload" size={14} /> {cur.vfile ? "Replace video file" : "Choose a video file"}
            <input type="file" accept="video/*" hidden onChange={(e) => { pickVideo(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {cur.vfile && (
            <div className="pe-clip"><Ic n="pplay" size={16} /><span>{cur.vfile}</span>
              <button type="button" onClick={removeVideo} aria-label="Remove uploaded video"><Ic n="trash" size={13} /></button>
            </div>
          )}
        </Field>
        <Field label="Or paste a video link" hint={cur.vfile ? "The uploaded file is used first. Remove it to use the link." : "Paste a direct .mp4 link."}>
          <input className="pe-in" aria-label="Video link" value={cur.video} placeholder="https://…/video.mp4" onChange={(e) => quiet({ video: e.target.value })} />
        </Field>
        <Switch on={cur.vfit === "contain"} set={(v) => upd({ vfit: v ? "contain" : "cover" })} t="Show the whole video" d="No cropping. Black bars may show" />
        <ImageField label="Poster image URL" value={cur.poster} onChange={(poster) => quiet({ poster })} />
  </>);
  switch (cur.layout) {
    case "overview": case "takeaways":
      contentBody = <>{heading}{desc}{bullets}</>; break;
    case "objectives": case "points":
      contentBody = <>{heading}{desc}<PairList label="Cards" pairs={cur.points} onChange={(points) => quiet({ points })} /></>; break;
    case "content":
      contentBody = (<>{heading}{desc}{bullets}
        <ImageField label="Image URL" value={cur.img} onChange={(img) => quiet({ img })} />
        <button className="pe-btn full" onClick={() => upd({ flip: !cur.flip })}><Ic n="swap" size={14} /> Picture on the {cur.flip ? "right" : "left"}</button></>); break;
    case "text":
      contentBody = <>{heading}{area("Body text", "body", 9, "Write your text here", "Press Enter to start a new paragraph.")}</>; break;
    case "twocol":
      contentBody = <>{heading}{desc}<PairList label="Columns" pairs={cur.cols} onChange={(cols) => quiet({ cols })} min={2} max={2} ph={["Column heading", "Column text"]} /></>; break;
    case "video":
      contentBody = (<>{heading}{desc}{videoFields}</>); break;
    case "vidtext":
      contentBody = (<>{heading}{desc}{bullets}{videoFields}
        <button className="pe-btn full" onClick={() => upd({ flip: !cur.flip })}><Ic n="swap" size={14} /> Video on the {cur.flip ? "right" : "left"}</button></>); break;
    case "config":
      contentBody = (<>{heading}{desc}
        <Field label="Pass mark (%)"><input className="pe-in" type="number" min="0" max="100" aria-label="Pass mark" value={cur.cfg.pass} onChange={(e) => quiet({ cfg: { ...cur.cfg, pass: clamp(e.target.value, 0, 100) } })} /></Field>
        <Field label="Attempts allowed" hint="0 means learners can try as many times as they like.">
          <input className="pe-in" type="number" min="0" max="20" aria-label="Attempts allowed" value={cur.cfg.tries} onChange={(e) => quiet({ cfg: { ...cur.cfg, tries: clamp(e.target.value, 0, 20) } })} /></Field>
        <Switch on={cur.cfg.shuffle} set={(v) => upd({ cfg: { ...cur.cfg, shuffle: v } })} t="Shuffle questions" d="Different order for each learner" />
        <Switch on={cur.cfg.review} set={(v) => upd({ cfg: { ...cur.cfg, review: v } })} t="Show answers after" d="Learners can review the right answers" />
        <Field label="Default time per question" hint="Learners see a countdown for each question. Use the button to give every question this time.">
          <Chips opts={QTIMES} val={cur.cfg.qtime} on={(v) => upd({ cfg: { ...cur.cfg, qtime: v } })} />
        </Field>
        <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => (QUIZ.includes(x.layout) ? { ...x, qtime: cur.cfg.qtime } : x))); flash(cur.cfg.qtime ? `${fmtT(cur.cfg.qtime)} set on every question` : "Time limits removed from every question"); }}><Ic n="clock" size={14} /> Apply to all questions</button>
        <Switch on={cur.cfg.showTimer} set={(v) => upd({ cfg: { ...cur.cfg, showTimer: v } })} t="Show countdown timer" d="Learners see the time left" />
        <Switch on={cur.cfg.autoNext} set={(v) => upd({ cfg: { ...cur.cfg, autoNext: v } })} t="Move on when time ends" d="Unanswered counts as wrong" /></>); break;
    case "mcq": case "multi": {
      const multi = cur.layout === "multi";
      contentBody = (<>{heading}{area("Question", "q", 3, "Type the question")}
        <StrList label="Answer options" items={cur.options} onChange={(options) => quiet({ options })} onRemove={rmOptEd} min={2} max={5} addLabel="Add option" newText="New option"
          marks={(i) => (multi ? cur.answers.includes(i) : cur.answer === i)} square={multi}
          onMark={(i) => (multi ? upd({ answers: cur.answers.includes(i) ? cur.answers.filter((a) => a !== i) : [...cur.answers, i].sort() }) : upd({ answer: i }))} />
        <small className="pe-hint">{multi ? "Tick every correct answer." : cur.dnd ? "Tick the correct option, or drag it into the answer box on the slide." : "Tick the one correct answer."}</small>
        {!multi && <Switch on={!!cur.dnd} set={(v) => upd({ dnd: v })} t="Drag & drop" d="Learners drag the right option into the answer box" />}
        {feedback}{quizOpts}</>); break;
    }
    case "tf":
      contentBody = (<>{heading}{area("Statement", "q", 3, "Write a statement for learners to judge")}
        <Field label="Correct answer">
          <div className="pe-seg">
            <button type="button" className={`t${cur.answer === 0 ? " on" : ""}`} onClick={() => upd({ answer: 0 })}>True</button>
            <button type="button" className={`f${cur.answer === 1 ? " on" : ""}`} onClick={() => upd({ answer: 1 })}>False</button>
          </div>
        </Field>
        {feedback}{quizOpts}</>); break;
    case "short":
      contentBody = (<>{heading}{area("Question", "q", 3, "Type the question")}
        <Field label="Accepted answers" hint="Separate answers with commas. Capital letters are ignored.">
          <input className="pe-in" aria-label="Accepted answers" value={cur.accepted} placeholder="e.g. 72, 72 hours" onChange={(e) => quiet({ accepted: e.target.value })} />
        </Field>
        {feedback}{quizOpts}</>); break;
    case "result":
      contentBody = (<>{heading}{area("If the learner passes", "passMsg", 3, "Message for learners who pass")}{area("If the learner does not pass", "failMsg", 3, "Message for learners who do not pass")}</>); break;
    default:   // welcome, thanks
      contentBody = <>{heading}{desc}</>;
  }

  const qCount = slides.filter((x) => QUIZ.includes(x.layout)).length;
  const qList = slides.filter((x) => QUIZ.includes(x.layout));
  const totalPts = qList.reduce((a, x) => a + (x.pts || 0), 0);
  const quizSecs = qList.reduce((a, x) => a + (x.qtime || 0), 0);
  const lay = LAY[cur.layout];

  return (
    <div className="pe" onClick={() => { if (menu) setMenu(false); if (tmenu) setTmenu(false); if (rowMenu) setRowMenu(null); if (picker) setPicker(null); }}>
      {/* ---- top bar ---- */}
      <header className="pe-top">
        <div className="pe-left">
          <button className="pe-ib" onClick={() => { saveNow(); onBack(); }} aria-label="Back to courses"><Ic n="back" /></button>
          <span className={`pe-logo${brandCfg.img ? " has-img" : ""}`} role="button" tabIndex={0} title="Change logo" aria-label="Change logo"
            onClick={(e) => { e.stopPropagation(); setBrandOpen(true); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setBrandOpen(true); } }}>
            {brandCfg.img ? <img src={brandCfg.img} alt="Logo" /> : brandCfg.letter}
          </span>
          <div>
            <input className="pe-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Course title" />
            <div className="pe-status">
              <span className="pe-pill">● {course.status}</span>
              <small className={saved}>{saved === "saving" ? "Saving…" : saved === "local" ? "Saved (images too big to keep)" : "✓ All changes saved"}</small>
            </div>
          </div>
        </div>
        <div className="pe-right">
          <button className="pe-btn" onClick={() => saveNow(true)} title="Save (Ctrl+S)"><Ic n="check" size={15} /> Save</button>
          <button className="pe-btn" onClick={() => { if (empty) return flash("Add a slide first to preview"); saveNow(); onPreview(slides.findIndex((x) => x.id === selId)); }}><Ic n="eye" size={15} /> Preview</button>
          <button className="pe-btn pe-primary" onClick={publishCheck}><Ic n="send" size={15} /> Publish</button>
        </div>
      </header>

      {/* ---- ribbon ---- */}
      <div className="pe-ribbon" onClick={(e) => e.stopPropagation()}>
        <div className="pe-grp">
          <div className="pe-rel">
            <button className="pe-tool wide" onClick={() => setMenu(!menu)}><Ic n="plus" size={17} /><span>New slide</span><Ic n="down" size={12} /></button>
            {menu && (
              <div className="pe-menu">
                <p>Choose a slide type</p>
                <div>
                  {LAYOUTS.map((l) => (
                    <button key={l.k} onClick={() => addSlide(l.k)}>
                      <span className="pe-ico" style={tone(l.sec)}><Ic n={l.ic} size={16} /></span><b>{l.n}</b><small>{l.sec}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <button className="pe-tool" onClick={() => setImp({ name: "", ok: [], bad: [] })} disabled={!canImport} title={canImport ? "Import many questions from a file" : "Open a question slide to import questions"}><Ic n="upload" /><span>Import</span></button>
          <button className="pe-tool" onClick={dupSlide} title="Duplicate (Ctrl+D)"><Ic n="copy" /><span>Duplicate</span></button>
          <button className="pe-tool" onClick={delSlide} title="Delete (Del)"><Ic n="trash" /><span>Delete</span></button>
          <button className="pe-tool" onClick={() => saveNow(true)} title="Save (Ctrl+S)"><Ic n="check" /><span>Save</span></button>
        </div>
        <i className="pe-sep" />
        <div className="pe-grp">
          <button className="pe-tool sm" onClick={undo} disabled={!hist.past.length} title="Undo (Ctrl+Z)"><Ic n="undo" /></button>
          <button className="pe-tool sm" onClick={redo} disabled={!hist.future.length} title="Redo (Ctrl+Y)"><Ic n="redo" /></button>
        </div>
        <i className="pe-sep" />
        <div className="pe-grp">
          <select className="pe-sel" value={look.font} onChange={(e) => setLook({ font: e.target.value })} aria-label="Font">
            {fontOpts}
          </select>
          <button className="pe-tool sm" onClick={() => upd({ k: Math.max(0.01, +(cur.k - 0.1).toFixed(2)) })} title="Smaller text">A−</button>
          <SizeBox value={Math.round(cur.k * 100)} onChange={(n) => upd({ k: n / 100 })} />
          <button className="pe-tool sm" onClick={() => upd({ k: Math.min(2, +(cur.k + 0.1).toFixed(2)) })} title="Bigger text">A+</button>
          <button className={`pe-tool sm${cur.bold ? " on" : ""}`} onClick={() => upd({ bold: !cur.bold })} title="Bold"><Ic n="bold" /></button>
          <button className={`pe-tool sm${cur.ital ? " on" : ""}`} onClick={() => upd({ ital: !cur.ital })} title="Italic"><Ic n="ital" /></button>
          <label className="pe-color" title="Text colour"><Ic n="text" size={15} /><i style={{ background: look.fg }} /><input type="color" value={/^#[0-9a-f]{6}$/i.test(look.fg) ? look.fg : "#0f172a"} onChange={(e) => setLook({ fg: e.target.value })} /></label>
        </div>
        <i className="pe-sep" />
        <div className="pe-grp">
          {[["left", "aL"], ["center", "aC"], ["right", "aR"]].map(([a, ic]) => (
            <button key={a} className={`pe-tool sm${cur.align === a ? " on" : ""}`} onClick={() => upd({ align: a })} title={`Align ${a}`}><Ic n={ic} /></button>
          ))}
        </div>
        <i className="pe-sep" />
        <div className="pe-grp">
          <button className={`pe-tool listen${playing ? " on" : ""}`} onClick={playVoice} disabled={!canListen} title={canListen ? "Listen to this slide's voice" : "Turn on Read aloud in the Voice tab to use Listen"}><Ic n={playing ? "stop" : "speaker"} /><span>{playing ? "Stop" : "Listen"}</span></button>
          {QUIZ.includes(cur.layout) && (
            <div className="pe-rel">
              <button className={`pe-tool timer${cur.qtime > 0 ? " on" : ""}`} onClick={() => setTmenu(!tmenu)} title="Set the time for this question"><Ic n="clock" /><span>{cur.qtime > 0 ? fmtT(cur.qtime) : "Timer"}</span></button>
              {tmenu && (
                <div className="pe-tpop">
                  <p>Time for this question</p>
                  <QuizTimer id="pe-tpop-t" value={cur.qtime} onChange={(v) => upd({ qtime: v })} />
                  <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => (QUIZ.includes(x.layout) ? { ...x, qtime: cur.qtime } : x))); setTmenu(false); flash(cur.qtime ? `${fmtT(cur.qtime)} set on every question` : "Time limits removed from every question"); }}>Apply to all questions</button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="pe-grow" />
        <div className="pe-grp">
          <button className="pe-tool sm" onClick={() => setZoom(Math.max(0.5, +(zoom - 0.1).toFixed(1)))}>−</button>
          <button className="pe-num btn" onClick={() => setZoom(1)} title="Fit to window">{Math.round(scale * 100)}%</button>
          <button className="pe-tool sm" onClick={() => setZoom(Math.min(1.6, +(zoom + 0.1).toFixed(1)))}>+</button>
        </div>
      </div>

      {/* ---- body ---- */}
      <div className="pe-body">
        {/* course structure */}
        <aside className="pe-struct" aria-label="Course structure">
          <div className="pe-st-head"><b>Course structure</b><small>{slides.length} items</small>
            <div className="pe-st-bar" aria-hidden="true">{SECTIONS.map((sc) => { const n = slides.filter((x) => x.sec === sc).length; return n ? <i key={sc} style={{ flex: n, ...tone(sc) }} title={`${sc}: ${n}`} /> : null; })}</div>
          </div>
          <div className="pe-st-scroll">
            {SECTIONS.map((sec) => {
              const list = slides.filter((x) => x.sec === sec);
              const shut = closed[sec];
              const native = LAYOUTS.filter((l) => l.sec === sec);
              const extras = LAYOUTS.filter((l) => l.sec !== sec && okIn(l.k, sec));
              const choices = picker && picker.sec === sec && picker.all ? [...native, ...extras] : native;
              return (
                <section key={sec} className="pe-sec" style={tone(sec)}>
                  <div className="pe-sec-h" onDragOver={(e) => e.preventDefault()} onDrop={() => dropSec(sec)}>
                    <button type="button" className="pe-sec-t" aria-expanded={!shut} onClick={() => { setClosed((o) => ({ ...o, [sec]: !o[sec] })); setPicker((p) => (p && p.sec === sec ? null : p)); }}>
                      <Ic n="down" size={13} /><span className="pe-sec-ic"><Ic n={SEC_ICON[sec]} size={15} /></span><b>{sec}</b><em>{list.length}</em>
                    </button>
                    <button type="button" className="pe-sec-add" aria-label={`Add a slide to ${sec}`} title={`Add a slide to ${sec}`} aria-expanded={!!(picker && picker.sec === sec)} onClick={(e) => { e.stopPropagation(); setPicker((p) => (p && p.sec === sec ? null : { sec, all: false })); }}><Ic n="plus" size={15} /></button>
                  </div>

                  {picker && picker.sec === sec && (
                    <div className="pe-pick" onClick={(e) => e.stopPropagation()}>
                      {choices.map((l) => (
                        <button key={l.k} type="button" onClick={() => addSlide(l.k, sec, true)}>
                          <span className="pe-ico" style={tone(l.sec)}><Ic n={l.ic} size={14} /></span>{l.n}
                        </button>
                      ))}
                      {!picker.all && extras.length > 0 && <button type="button" className="more" onClick={(e) => { e.stopPropagation(); setPicker({ sec, all: true }); }}>Show all slide types</button>}
                    </div>
                  )}

                  {!shut && list.map((x) => (
                    <div key={x.id}>
                      <div role="button" tabIndex={0}
                        className={`pe-it${x.id === selId ? " on" : ""}${dragId === x.id ? " drag" : ""}`}
                        draggable onDragStart={() => setDragId(x.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(x.id)} onDragEnd={() => setDragId(null)}
                        onClick={() => setSelId(x.id)}
                        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSelId(x.id); } }}>
                        <span className="pe-grip" aria-hidden="true"><Ic n="grip" size={12} /></span>
                        <span className="pe-ico"><Ic n={LAY[x.layout].ic} size={15} /></span>
                        <span className="pe-rt"><b>{rowName(x)}</b><small>{String(slides.indexOf(x) + 1).padStart(2, "0")} · {LAY[x.layout].tag}</small></span>
                        {x.voice && x.voice.mode !== "none" && <span className="pe-th-v2" title="This slide has a voice"><Ic n="speaker" size={11} /></span>}
                        <button type="button" className="pe-more" aria-label="Slide actions" onClick={(e) => { e.stopPropagation(); setSelId(x.id); setRowMenu(rowMenu === x.id ? null : x.id); }}><Ic n="dots" size={16} /></button>
                      </div>
                      {rowMenu === x.id && (
                        <div className="pe-rowmenu" onClick={(e) => e.stopPropagation()}>
                          <button type="button" onClick={() => { dupSlide(); setRowMenu(null); }}><Ic n="copy" size={14} />Duplicate</button>
                          <button type="button" onClick={() => { saveNow(true); setRowMenu(null); }}><Ic n="check" size={14} />Save</button>
                          <button type="button" className="del" onClick={() => { delSlide(); setRowMenu(null); }}><Ic n="trash" size={14} />Delete</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {!shut && list.length === 0 && <p className="pe-empty">No slides here yet. Use + to add one, or drop a slide here.</p>}
                </section>
              );
            })}
          </div>
          <p className="pe-st-foot">Drag rows to reorder, or drop a slide into another section to move it.</p>
        </aside>

        <main className="pe-stage" ref={stage}>
          {empty ? (
            <div className="pe-start">
              <span className="pe-start-i"><Ic n="layout" size={28} /></span>
              <h2>Start building your content</h2>
              <p>Your content is empty. Add only the slides you need, in any order. A quiz is optional: add one only if you want it.</p>
              <div className="pe-start-grid">
                {LAYOUTS.map((l) => (
                  <button key={l.k} type="button" onClick={() => addSlide(l.k)}>
                    <span className="pe-ico" style={tone(l.sec)}><Ic n={l.ic} size={16} /></span><b>{l.n}</b><small>{l.sec}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : (<>
          <div className="pe-crumb">
            <span>SLIDE {idx + 1}</span> {lay.n} · {cur.sec} · click any text to edit
            {cur.ownBrand && <em className="pe-own">Custom style</em>}
          </div>
          <div className="pe-canvas"><SlideView key={cur.id} s={look} n={idx + 1} title={title} edit upd={upd} scale={scale} go={go} hasPrev={idx > 0} hasNext={idx < slides.length - 1} /></div>
          </>)}
        </main>

        {/* properties */}
        {!empty && (
        <aside className="pe-props">
          <div className="pe-ph"><small>Properties</small><b>{rowName(cur)}</b></div>
          <div className="pe-tabs" role="tablist">
            {[["design", "Design", "pal"], ["settings", "Settings", "clock"], ["voice", "Voice", "mic"]].map(([k, n, ic]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><Ic n={ic} size={13} />{n}</button>
            ))}
          </div>

          {/* DESIGN */}
          {tab === "design" && (
            <div className="pe-pane pe-anim">
              <h4>Logo</h4>
              <LogoPanel />
              <h4>Theme</h4>
              <div className="pe-themes">
                {THEMES.map((t) => (
                  <button key={t.n} className={look.bg === t.bg ? "on" : ""} onClick={() => setLook({ bg: t.bg, fg: t.fg })} title={t.n}>
                    <i style={{ background: t.bg }}><b style={{ color: t.fg }}>Aa</b></i><small>{t.n}</small>
                  </button>
                ))}
              </div>
              <h4>Custom background</h4>
              <label className="pe-row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(look.bg) ? look.bg : "#ffffff"} onChange={(e) => setLook({ bg: e.target.value })} /><span>Pick a solid colour</span></label>
              <h4>Accent colour</h4>
              <div className="pe-swatches">
                {ACCENTS.map(([c, n]) => {
                  const on = (look.accent || "") === c;
                  return <button key={n} type="button" className={on ? "on" : ""} style={{ "--sw": c || "linear-gradient(135deg,#38bdf8,#6366f1,#e879f9)" }} title={n} aria-label={n} aria-pressed={on} onClick={() => setLook({ accent: c })}>{on && <Ic n="check" size={13} />}</button>;
                })}
              </div>
              <Switch on={cur.deco !== false} set={(v) => upd({ deco: v })} t="Background shapes" d="Soft dots and circles behind the slide" />
              <h4>Text colour</h4>
              <div className="pe-swatches pe-tcols">
                {TEXT_COLOURS.map(([c, n, tick]) => {
                  const on = String(look.fg || "").toLowerCase() === c;
                  return <button key={c} type="button" className={on ? "on" : ""} style={{ "--sw": c, "--ck": tick }} title={n} aria-label={n} aria-pressed={on} onClick={() => setLook({ fg: c })}>{on && <Ic n="check" size={13} />}</button>;
                })}
              </div>
              <label className="pe-row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(look.fg) ? look.fg : "#0f172a"} onChange={(e) => setLook({ fg: e.target.value })} /><span>Pick any text colour</span></label>
              {(() => { const th = THEMES.find((t) => t.bg === look.bg); return th && th.fg !== look.fg ? <button className="pe-btn full" onClick={() => setLook({ fg: th.fg })}>Match the theme's text colour</button> : null; })()}
              <h4>Font</h4>
              <div className="pe-wordbar">
                <select className="pe-sel pe-fsel" value={look.font} onChange={(e) => setLook({ font: e.target.value })} aria-label="Font">{fontOpts}</select>
                <SizeBox value={Math.round(cur.k * 100)} onChange={(n) => upd({ k: n / 100 })} />
              </div>
              {cur.ownBrand && (
                <button className="pe-btn full" onClick={() => { setBrand({ bg: cur.bg, fg: cur.fg, font: cur.font, accent: cur.accent || "" }); commit((sl) => sl.map((x) => ({ ...x, ownBrand: false }))); flash("Now the course branding for every slide"); }}>Make this the course branding</button>
              )}
              {!cur.ownBrand && slides.some((x) => x.ownBrand) && (
                <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => ({ ...x, ownBrand: false }))); flash("All slides follow the course branding"); }}>Reset every slide to course branding</button>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {tab === "settings" && (
            <div className="pe-pane pe-anim pe-settings">
              <div className="pe-sum">
                <div className="pe-sum-top"><b>Slide {idx + 1} of {slides.length}</b><small>{lay.n}</small></div>
                <div className="pe-sum-chips">
                  <em className={`c1${cur.delay ? " on" : ""}`}><Ic n="clock" size={12} /> Next: {fmtDelay(cur.delay)}</em>
                  <em className={`c2${cur.duration ? " on" : ""}`}>{cur.duration ? `Limit ${fmtDelay(cur.duration)}` : "No time limit"}</em>
                  <em className={`c3${cur.mandatory ? " on" : ""}`}>{cur.mandatory ? "Mandatory" : "Optional"}</em>
                </div>
              </div>

              <section className="pe-sec">
              <h4>Course duration</h4>
              <label className="pe-lab sm" htmlFor="pe-cmin">Estimated time to finish the whole course (minutes)</label>
              <input id="pe-cmin" className="pe-in" type="number" min="1" max="600" value={courseMin} onChange={(e) => { setCourseMin(e.target.value); const m = parseInt(e.target.value, 10); if (m >= 1 && m <= 600) { try { localStorage.setItem(`lernevo.min.${course.id}`, String(m)); } catch (x) { /* ignore */ } if (onDuration) onDuration(m); } }} onBlur={() => { const m = Math.max(1, Math.min(600, parseInt(courseMin, 10) || course.min || 20)); setCourseMin(String(m)); try { localStorage.setItem(`lernevo.min.${course.id}`, String(m)); } catch (x) { /* ignore */ } if (onDuration) onDuration(m); }} />
              <small className="pe-hint">Same as the duration set in Create content. It applies to the whole course, not just this slide.</small>
              </section>

              <section className="pe-sec">
              <h4>Timing</h4>
              <div className="pe-sub">Next button delay</div>
              <DelayPicker value={cur.delay} onChange={(v) => upd({ delay: v })} duration={cur.duration} />
              <small className="pe-hint">{cur.delay ? "Learners cannot continue until the timer ends." : "Learners can continue as soon as the slide opens."}</small>
              {cur.duration > 0 && cur.delay > cur.duration && <small className="pe-hint warn">The Next button delay is longer than the slide duration. Shorten the delay or increase the duration.</small>}
              {cur.delay > 0 && !cur.nav && <small className="pe-hint warn">Navigation buttons are hidden, so this delay will not be visible to learners. Turn on “Show navigation buttons”.</small>}

              <div className="pe-sub">Slide duration</div>
              <label className="pe-lab sm" htmlFor="pe-dur">Seconds (0 = no time limit)</label>
              <input id="pe-dur" className="pe-in" type="number" min="0" max="3600" value={cur.duration} onChange={(e) => quiet({ duration: clamp(e.target.value, 0, 3600) })} />
              </section>

              {QUIZ.includes(cur.layout) && (<>
                <section className="pe-sec"><h4>Question timer</h4>
                <QuizTimer id="pe-qt" value={cur.qtime} onChange={(v) => upd({ qtime: v })} />
                <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => (QUIZ.includes(x.layout) ? { ...x, qtime: cur.qtime } : x))); flash(cur.qtime ? `${fmtT(cur.qtime)} set on every question` : "Time limits removed from every question"); }}>Use this time for all questions</button>
                </section>
                <section className="pe-sec"><h4>Scoring</h4>
                <PointsFields cur={cur} upd={upd} quiet={quiet} />
                <Field label="Difficulty"><Chips opts={LEVELS} val={cur.level} on={(v) => upd({ level: v })} /></Field>
                {isChoice && <Switch on={cur.shufOpt} set={(v) => upd({ shufOpt: v })} t="Shuffle answer options" d="Different order each time" />}
                <Switch on={cur.must} set={(v) => upd({ must: v })} t="Answer required" d="Learner must answer to continue" /></section>
              </>)}
              {cur.layout === "config" && (<>
                <section className="pe-sec"><h4>Quiz rules</h4>
                <Field label="Pass mark (%)"><input className="pe-in" type="number" min="0" max="100" aria-label="Pass mark" value={cur.cfg.pass} onChange={(e) => quiet({ cfg: { ...cur.cfg, pass: clamp(e.target.value, 0, 100) } })} /></Field>
                <Field label="Attempts allowed" hint="0 means learners can try as many times as they like.">
                  <input className="pe-in" type="number" min="0" max="20" aria-label="Attempts allowed" value={cur.cfg.tries} onChange={(e) => quiet({ cfg: { ...cur.cfg, tries: clamp(e.target.value, 0, 20) } })} /></Field>
                <Switch on={cur.cfg.shuffle} set={(v) => upd({ cfg: { ...cur.cfg, shuffle: v } })} t="Shuffle questions" d="Different order for each learner" />
                <Switch on={cur.cfg.review} set={(v) => upd({ cfg: { ...cur.cfg, review: v } })} t="Show answers after" d="Learners can review the right answers" />
                </section>
                <section className="pe-sec"><h4>Default time per question</h4>
                <QuizTimer id="pe-cqt" value={cur.cfg.qtime} onChange={(v) => upd({ cfg: { ...cur.cfg, qtime: v } })} />
                <button className="pe-btn full" onClick={() => { commit((sl) => sl.map((x) => (QUIZ.includes(x.layout) ? { ...x, qtime: cur.cfg.qtime } : x))); flash(cur.cfg.qtime ? `${fmtT(cur.cfg.qtime)} set on every question` : "Time limits removed from every question"); }}>Give every question this time</button>
                <Switch on={cur.cfg.showTimer} set={(v) => upd({ cfg: { ...cur.cfg, showTimer: v } })} t="Show countdown timer" d="Learners see the time left" />
                <Switch on={cur.cfg.autoNext} set={(v) => upd({ cfg: { ...cur.cfg, autoNext: v } })} t="Move on when time ends" d="Unanswered counts as wrong" /></section>
              </>)}
              {["video", "vidtext"].includes(cur.layout) && (<section className="pe-sec"><h4>Video</h4>{videoFields}</section>)}
              {cur.layout === "content" && (<section className="pe-sec"><h4>Picture</h4>
                <ImageField label="Image URL" value={cur.img} onChange={(img) => quiet({ img })} />
                <button className="pe-btn full" onClick={() => upd({ flip: !cur.flip })}><Ic n="swap" size={14} /> Picture on the {cur.flip ? "right" : "left"}</button></section>)}

              <section className="pe-sec">
              <h4>Behaviour</h4>
              <Switch on={cur.mandatory} set={(v) => upd({ mandatory: v })} t="Mandatory slide" d="Learner cannot skip ahead" />
              <Switch on={cur.nav} set={(v) => upd({ nav: v })} t="Show navigation buttons" d="Back and Next in the player" />
              <Switch on={cur.ownBrand} set={(v) => upd({ ownBrand: v })} t="Override branding" d="Use this slide's own styling" />
              </section>

              <button className="pe-btn full pe-apply" onClick={() => { commit((sl) => sl.map((x) => ({ ...x, delay: cur.delay, duration: cur.duration, mandatory: cur.mandatory, nav: cur.nav }))); flash(`Settings applied to all ${slides.length} slides`); }}>Apply these settings to all slides</button>
            </div>
          )}

          {/* VOICE */}
          {tab === "voice" && (
            <div className="pe-pane pe-anim">
              <h4>Narration for this slide</h4>
              <div className="pe-vmodes">
                {[["none", "No voice", "Learners just read"], ["tts", "Read aloud", "Auto from slide text"], ["audio", "My voice", "Record or upload"]].map(([k, t, d]) => (
                  <button key={k} className={vc.mode === k ? "on" : ""} onClick={() => { stopVoice(); setVoice({ mode: k }); }}><b>{t}</b><small>{d}</small></button>
                ))}
              </div>

              {vc.mode === "tts" && (<>
                <h4>Choose a voice</h4>
                <div className="pe-vpick" role="radiogroup" aria-label="Voice">
                  {VOICE_OPTS.map(([k, n]) => {
                    const on = vc.who === k, busy = playing && pv === k;
                    return (
                      <div key={k} className={`pe-vc${on ? " on" : ""}`}>
                        <button type="button" role="radio" aria-checked={on} className="pe-vc-main" onClick={() => { if (!on) { stopVoice(); setVoice({ who: k }); } }}>
                          <span className="pe-vc-av">{k === "v2" ? "2" : "1"}</span>
                          <span className="pe-vc-t"><b>{n}</b><small>{on ? "Selected" : "Tap to select"}</small></span>
                          <span className="pe-vc-ck">{on && <Ic n="check" size={12} />}</span>
                        </button>
                        <button type="button" className={`pe-vc-play${busy ? " on" : ""}`} onClick={() => previewVoice(k)} aria-label={`${busy ? "Stop" : "Listen to"} ${n}`}>
                          <Ic n={busy ? "stop" : "play"} size={12} /><span>{busy ? "Stop" : "Listen"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
                <small className="pe-hint">Listen to both, then tap the voice you want for this slide.</small>
                <h4>Language</h4>
                <select className="pe-sel full" value={vc.lang} onChange={(e) => setVoice({ lang: e.target.value })}>
                  {VLANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
                {!hasVoice && <small className="pe-hint warn">This device has no voice installed for this language, so it will use the default voice. Install an English voice in your system settings, or use “My voice”.</small>}
                <h4>Speed <em>{vc.rate.toFixed(1)}×</em></h4>
                <input type="range" className="pe-range" style={{ "--p": (vc.rate - 0.5) / 1.5 }} min="0.5" max="2" step="0.1" value={vc.rate} onChange={(e) => setVoice({ rate: Number(e.target.value) })} />
                <h4>What will be read</h4>
                <div className="pe-said">{(() => { const t = slideText(cur); if (!t) return "This slide has no text yet."; if (!hl || !vc.hl) return t; return <>{t.slice(0, hl[0])}<mark className="pe-hl" ref={hlRef}>{t.slice(hl[0], hl[1])}</mark>{t.slice(hl[1])}</>; })()}</div>
                <h4>For learners</h4>
                <Switch on={vc.hl} set={(v) => setVoice({ hl: v })} t="Highlight words while reading" d="The word being spoken lights up" />
                <button className="pe-btn full" onClick={playVoice}><Ic n={playing ? "stop" : "speaker"} size={14} /> {playing ? "Stop" : "Preview voice"}</button>
                <button className="pe-btn full" onClick={() => commit((sl) => sl.map((x) => ({ ...x, voice: { ...DEFAULT_VOICE, ...(x.voice || {}), mode: "tts", lang: vc.lang, rate: vc.rate, who: vc.who } })))}>Use this for all slides</button>
              </>)}

              {vc.mode === "audio" && (<>
                <h4>Record or upload</h4>
                <button className={`pe-rec${rec ? " on" : ""}`} onClick={toggleRec}>
                  <span><Ic n={rec ? "stop" : "mic"} size={20} /></span>
                  <b>{rec ? "Stop recording" : "Record with microphone"}</b>
                  <small>{rec ? "Recording… speak now" : "Allow the microphone when asked"}</small>
                </button>
                <label className="pe-btn full pe-up"><Ic n="upload" size={14} /> Upload an audio file
                  <input type="file" accept="audio/*" hidden onChange={(e) => { pickAudio(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                {vc.has && (
                  <div className="pe-clip">
                    <Ic n="speaker" size={16} /><span>{vc.name || "Audio clip"}</span>
                    <button onClick={playVoice} aria-label={playing ? "Stop" : "Play"}><Ic n={playing ? "stop" : "play"} size={13} /></button>
                    <button onClick={removeAudio} aria-label="Delete audio"><Ic n="trash" size={13} /></button>
                  </div>
                )}
                <small className="pe-hint">Tip: keep each clip under 1–2 minutes. MP3, WAV, M4A and WebM all work.</small>
              </>)}

              {vc.mode === "none" && <small className="pe-hint">Pick “Read aloud” to let the browser read the slide, or “My voice” to record your own narration.</small>}
            </div>
          )}
        </aside>
        )}
      </div>

      <footer className="pe-foot"><b>{slides.length}</b> slides · <b>{qCount}</b> {qCount === 1 ? "question" : "questions"} · <b>{fmtPts(totalPts)}</b> points{quizSecs > 0 && <> · <b>{fmtT(quizSecs)}</b> quiz time</>} · Shortcuts: Ctrl+Z undo · Ctrl+D duplicate · ↑ ↓ switch slides</footer>
      {chk && (
        <div className="pe-mo" onClick={() => setChk(null)}>
          <div className="pe-mo-card" role="dialog" aria-label="Check before publishing" onClick={(e) => e.stopPropagation()}>
            <div className="pe-mo-h">
              <span className={`pe-mo-i${chk.length ? " warn" : ""}`}><Ic n={chk.length ? "x" : "check"} size={18} /></span>
              <div><b>{chk.length ? `${chk.length} slide${chk.length === 1 ? "" : "s"} need a look` : "Publish this course?"}</b><small>{chk.length ? "Fix these before learners see the course" : `All ${slides.length} slides passed the check. Learners will see this version.`}</small></div>
              <button className="pe-mo-x" onClick={() => setChk(null)} aria-label="Close"><Ic n="x" size={14} /></button>
            </div>
            {chk.length > 0 && (
              <div className="pe-mo-b">
                {chk.map((g) => (
                  <div className="pe-ck" key={g.id}>
                    <div className="pe-ck-h"><b>Slide {g.n}</b><span>{g.name}</span><button onClick={() => jumpTo(g.id)}>Go to slide</button></div>
                    {g.issues.map(([lv, t], i) => <p key={i} className={lv}><i />{t}</p>)}
                  </div>
                ))}
              </div>
            )}
            <div className="pe-mo-f">
              <button className="pe-btn" onClick={() => setChk(null)}>{chk.length ? "Fix first" : "Cancel"}</button>
              <button className="pe-btn pe-primary" onClick={async () => {
                setChk(null); flash("Publishing…");
                try {
                  const r = await publishCourse({ ...course, title }, slides, brand);
                  flash(`Published (version ${r.version})`);
                  setTimeout(() => onPublished && onPublished(r), 1200);   // toast kaattitu course list-ku thirumbum
                }
                catch (e) { flash(`Publish failed: ${e.message}`); }
              }}><Ic n="send" size={14} /> {chk.length ? "Publish anyway" : "Publish"}</button>
            </div>
          </div>
        </div>
      )}
      {imp && (
        <div className="pe-mo" onClick={() => setImp(null)}>
          <div className="pe-mo-card" role="dialog" aria-label="Import questions" onClick={(e) => e.stopPropagation()}>
            <div className="pe-mo-h">
              <span className="pe-mo-i"><Ic n="upload" size={18} /></span>
              <div><b>Import questions</b><small>Add many questions at once from a file</small></div>
              <button className="pe-mo-x" onClick={() => setImp(null)} aria-label="Close"><Ic n="x" size={14} /></button>
            </div>
            <div className="pe-mo-b">
              <div className="pe-st"><em>1</em><span><b>Get the template</b><small>Fill one question per row. Types: mcq, multi, tf, short.</small></span><button className="pe-btn" onClick={downloadTemplate}><Ic n="dl" size={14} /> Template</button></div>
              <div className="pe-st"><em>2</em><span><b>Choose your file</b><small>{imp.name || "Any file: CSV, Excel, TXT. Answers: A, B, C… (multi: A;C) · tf: true/false"}</small></span>
                <label className="pe-btn pe-up"><Ic n="upload" size={14} /> Choose file<input type="file" hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
              {imp.name && (
                <div className="pe-imp">
                  {imp.fmt
                    ? <div className="pe-imp-bad"><b>This file isn't a question list</b><p>Each row needs a type (mcq, multi, tf or short), the question, the options and the answer. Tap Template to see the format.</p></div>
                    : <p className={imp.ok.length ? "ok" : "none"}><Ic n={imp.ok.length ? "check" : "x"} size={13} /> {imp.ok.length} question{imp.ok.length === 1 ? "" : "s"} ready to add</p>}
                  {imp.bad.length > 0 && <div className="pe-imp-bad"><b>{imp.bad.length} row{imp.bad.length === 1 ? "" : "s"} skipped</b>{imp.bad.slice(0, 8).map((t, i) => <p key={i}>{t}</p>)}{imp.bad.length > 8 && <p>…and {imp.bad.length - 8} more</p>}</div>}
                </div>
              )}
            </div>
            <div className="pe-mo-f">
              <button className="pe-btn" onClick={() => setImp(null)}>Cancel</button>
              <button className="pe-btn pe-primary" disabled={!imp.ok.length} onClick={addImported}>Add {imp.ok.length || ""} question{imp.ok.length === 1 ? "" : "s"}</button>
            </div>
          </div>
        </div>
      )}
      {brandOpen && <BrandEditor onClose={() => setBrandOpen(false)} />}
      {toast && <div className="pe-toast" role="status">{toast}</div>}
    </div>
  );
}
/* used by Preview.js so the preview show
s exactly what the editor saved */
export { scoreAnswer, speakText, checkSlide, csvToSlides, pickVoice, voicePitch, VOICE_OPTS, starterSlides, starterBrand, loadCourse, courseStats, useVideoSrc, norm, bySec, BRAND0, SlideView };