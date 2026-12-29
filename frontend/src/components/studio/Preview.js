import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import "./Preview.css";
import { loadCourse, useVideoSrc } from "./Edit";   // same slide model as the editor
import { CertificateDownload } from "./Certificate"; // the certificate designed in the Certificate studio
import { submitAttempt, errorText } from "../../api";

/* =========================================================
   Preview (landing + voice-guided player)
   Usage (from course.js):
     <Preview course={course} onExit={() => ...} onClose={() => ...} />
       onExit  -> "Exit preview" on the landing screen
       onClose -> only used if onExit is not given; "Exit" and the back arrow inside the player use onExit (courses page)
   Reads the slides saved by Edit.js (localStorage) and the
   recorded voices (IndexedDB), so what you edit is what you hear.
   ========================================================= */

const SAMPLE_VIDEO = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
const DEFAULT_VOICE = { mode: "none", lang: "en-IN", rate: 1, name: "", has: false };
const LANGS = ["en-IN", "en-US", "en-GB"];
const SPEEDS = Array.from({ length: 16 }, (_, i) => Math.round((0.5 + i * 0.1) * 10) / 10);   // 0.5, 0.6, 0.7 … 2.0 (same steps as the editor slider)
// speed comes only from the editor (Voice tab, 0.5x to 2x); the player never keeps its own copy
const speedOf = (s) => { const r = Number(s && s.voice && s.voice.rate); return r >= 0.5 && r <= 2 ? r : 1; };
const FONT_URL = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Poppins:wght@400;600;700;800&family=Montserrat:wght@400;600;700;800&family=Roboto:wght@400;500;700&family=Open+Sans:wght@400;600;700&family=Lato:wght@400;700;900&family=Nunito:wght@400;600;700;800&family=Raleway:wght@400;600;700;800&family=DM+Sans:wght@400;500;700&family=Work+Sans:wght@400;600;700&family=Outfit:wght@400;600;700&family=Manrope:wght@400;600;700;800&family=Sora:wght@400;600;700&family=Quicksand:wght@400;600;700&family=Rubik:wght@400;500;700&family=Playfair+Display:wght@400;600;700;800&family=Merriweather:wght@400;700;900&family=Lora:wght@400;600;700&family=Roboto+Slab:wght@400;600;700&family=Oswald:wght@400;500;700&family=Bebas+Neue&family=Pacifico&family=Caveat:wght@400;700&family=Baloo+2:wght@400;600;700;800&display=swap";
if (typeof document !== "undefined" && !document.getElementById("lv-fonts")) {
  const l = document.createElement("link"); l.id = "lv-fonts"; l.rel = "stylesheet"; l.href = FONT_URL; document.head.appendChild(l);
}

/* ---------- icons ---------- */
const P = {
  play: "M7 4.5l13 7.5-13 7.5z",
  pause: "M8 5v14|M16 5v14",
  speaker: "M4 9v6h4l5 4V5L8 9z|M16 8a5 5 0 010 8|M18.5 5.5a9 9 0 010 13",
  back: "M19 12H5|M11 6l-6 6 6 6",
  next: "M5 12h14|M13 6l6 6-6 6",
  check: "M5 12l5 5L20 7",
  x: "M6 6l12 12|M18 6L6 18",
  expand: "M4 9V4h5|M20 9V4h-5|M4 15v5h5|M20 15v5h-5",
  exit: "M9 21H5V3h4|M16 17l5-5-5-5|M21 12H9",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18z|M12 7v5l3 2",
  users: "M16 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1|M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z",
  user: "M20 21a8 8 0 00-16 0|M12 12a4 4 0 100-8 4 4 0 000 8z",
  award: "M12 14a6 6 0 100-12 6 6 0 000 12z|M8.5 13l-1.5 8 5-3 5 3-1.5-8",
  dl: "M12 4v12|M7 11l5 5 5-5|M4 20h16",
  replay: "M3 12a9 9 0 109-9 9 9 0 00-6.7 3|M3 4v5h5",
  spark: "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z",
  quiz: "M12 21a9 9 0 100-18 9 9 0 000 18z|M9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1-1.5 2|M12 17h.01",
  layers: "M12 3l9 5-9 5-9-5z|M3 13l9 5 9-5",
  image: "M3 5h18v14H3z|M3 16l5-5 4 4 3-3 6 6",
  bulb: "M9 18h6|M10 21h4|M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z",
  lock: "M6 11h12v9H6z|M8 11V8a4 4 0 018 0v3",
};
const Ic = ({ n, size = 16, fill }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {P[n].split("|").map((d, i) => <path key={i} d={d} />)}
  </svg>
);

/* ---------- saved data (same keys as Edit.js) ---------- */
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open("lernevo.audio", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("a");
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const aGet = async (k) => { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction("a").objectStore("a").get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };

const slideText = (s) => {
  const parts = [s.title, s.body];
  if (["content", "vidtext", "overview", "takeaways"].includes(s.layout)) parts.push(...(s.items || []));
  if (["points", "objectives"].includes(s.layout)) (s.points || []).forEach(([h, t]) => parts.push(`${h}. ${t}`));
  if (s.layout === "twocol") (s.cols || []).forEach(([h, t]) => parts.push(`${h}. ${t}`));
  if (["mcq", "multi"].includes(s.layout)) { parts.push(s.q); (s.options || []).forEach((o, i) => parts.push(`Option ${String.fromCharCode(65 + i)}. ${o}`)); }
  if (s.layout === "tf") parts.push(s.q, "True or false?");
  if (s.layout === "short") parts.push(s.q);
  return parts.filter(Boolean).join(". ").replace(/\.\s*\./g, ".");
};
const splitSentences = (t) => (t.match(/[^.!?।]+[.!?।]*\s*/g) || [t]).map((x) => x.trim()).filter(Boolean);

const QUIZ = ["mcq", "multi", "tf", "short"];
const fmtT = (s) => (s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60} min`) : `${s}s`);
const ptsOf = (x) => (x.pts > 0 ? x.pts : 1);
const LEVEL = { easy: "Easy", medium: "Medium", hard: "Hard" };
const isRight = (s, a) => {
  if (a == null) return false;
  if (s.layout === "multi") return [...a].sort((x, y) => x - y).join() === [...(s.answers || [])].sort((x, y) => x - y).join();
  if (s.layout === "short") return String(s.accepted || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(String(a).trim().toLowerCase());
  return a === s.answer;
};
const passMark = (slides, course) => {
  const c = slides.find((x) => x.layout === "config");
  const v = [c?.cfg?.pass, course?.pass].find((x) => x != null && x !== "");
  return Number.isFinite(Number(v ?? 70)) ? Number(v ?? 70) : 70;
};
/* Same rules as score_slide() in studio.py. The server result is final. */
const scoreSlide = (s, a) => {
  const pts = Number(ptsOf(s));
  if (a == null) return 0;
  if (s.layout !== "multi") return isRight(s, a) ? pts : 0;
  const right = new Set(s.answers || []);
  const got = [...new Set(a)];
  const hit = got.filter((k) => right.has(k));
  const wrong = got.length - hit.length;
  if (!right.size) return 0;
  if (!s.partial) return hit.length === right.size && !wrong ? pts : 0;
  const m = s.optionMarks;
  const sum = (list) => list.reduce((t, k) => t + (Number(m[k]) || 0), 0);
  const usable = Array.isArray(m) && m.length === (s.options || []).length && [...right].every((k) => k >= 0 && k < m.length) && Math.abs(sum([...right]) - pts) < 0.02;
  const gained = usable
    ? sum(hit) - (s.penalty ? (pts * wrong) / right.size : 0)
    : (pts * Math.max(0, hit.length - (s.penalty ? wrong : 0))) / right.size;
  return Math.round(Math.min(pts, Math.max(0, gained)) * 100) / 100;
};
const withBrand = (list, brand) => list.map((s) => (s.ownBrand ? s : { ...s, bg: brand.bg, fg: brand.fg, font: brand.font, accent: brand.accent || "" }));
// course duration typed in the editor's Settings tab (saved under its own key so the landing page always shows the latest value)
const minsOf = (course) => { try { const m = parseInt(localStorage.getItem(`lernevo.min.${course.id}`), 10); if (m >= 1) return m; } catch (e) { /* ignore */ } return course.min || 20; };
const loadSlides = (course) => {
  // published launch: slides come from the server. Editor preview: from the editor's saved deck
  const { slides, brand } = course.published ? course : loadCourse(course);
  return withBrand(slides, brand);
};

/* ---------- narrator: browser voice OR recorded audio ---------- */
// pick the best installed voice: exact language, then any English, then the system default, then whatever exists
const pickVoice = (list, lang) => {
  const l = String(lang || "en-IN").toLowerCase().replace("_", "-"), p = l.slice(0, 2);
  const norm = (v) => String(v.lang || "").toLowerCase().replace("_", "-");   // Android Chrome reports en_IN
  return list.find((v) => norm(v) === l) || list.find((v) => norm(v).startsWith(p)) || list.find((v) => v.default) || list[0] || null;
};
const MSG_NOSUPPORT = "This browser can't read aloud. Please open the course in Chrome, Edge or Safari (not inside WhatsApp / Instagram).";
const MSG_BLOCKED = "The browser blocked the voice. Tap the speaker button once to start it.";
const MSG_FAILED = "No sound came out. Check your volume and that a text-to-speech voice is installed on this device, or try Chrome / Edge.";

function useNarrator(rateRef, overrideRef) {
  const [state, setState] = useState("idle");        // idle | playing | paused
  const [sents, setSents] = useState([]);
  const [si, setSi] = useState(-1);
  const [prog, setProg] = useState(0);
  const [err, setErr] = useState("");
  const wd = useRef(null);
  const run = useRef(0), job = useRef(null), audio = useRef(null), keep = useRef(null), voices = useRef([]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return undefined;
    const f = () => { voices.current = window.speechSynthesis.getVoices(); };
    f();
    window.speechSynthesis.addEventListener?.("voiceschanged", f);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", f);
  }, []);

  const hardStop = useCallback(() => {
    run.current++; clearTimeout(wd.current);
    try { window.speechSynthesis?.cancel(); } catch (e) { /* ignore */ }
    if (audio.current) { audio.current.pause(); try { URL.revokeObjectURL(audio.current.src); } catch (e) { /* ignore */ } audio.current = null; }
  }, []);

  const stop = useCallback(() => {
    hardStop(); job.current = null;
    setState("idle"); setSi(-1); setProg(0); setSents([]); setErr("");
  }, [hardStop]);

  const speakFrom = useCallback((idx) => {
    const j = job.current; if (!j) return;
    const token = ++run.current;
    try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    const next = (i) => {
      if (token !== run.current) return;
      if (i >= j.sents.length) {
        setState("idle"); setSi(-1); setProg(1);
        const cb = j.onEnd; job.current = null; if (cb) cb();
        return;
      }
      j.idx = i; setSi(i); setProg(i / j.sents.length);
      const u = new SpeechSynthesisUtterance(j.sents[i]);
      u.rate = rateRef.current;
      if (!j.noVoice) {                       // 2nd attempt leaves voice + lang unset so the system default speaks
        const m = pickVoice(voices.current, j.lang);
        if (m) { u.voice = m; u.lang = m.lang; } else u.lang = j.lang;
      }
      let started = false;
      u.onstart = () => { started = true; clearTimeout(wd.current); setErr(""); };
      u.onend = () => { clearTimeout(wd.current); next(i + 1); };
      u.onerror = (e) => {
        if (token !== run.current) return;
        if (e.error === "canceled" || e.error === "interrupted") return;
        clearTimeout(wd.current);
        if (e.error !== "not-allowed" && !j.noVoice) { j.noVoice = true; speakFrom(i); return; }   // retry once with the default voice
        run.current++; try { window.speechSynthesis.cancel(); } catch (x) { /* ignore */ }
        setErr(e.error === "not-allowed" ? MSG_BLOCKED : MSG_FAILED); setState("idle"); setSi(-1);
      };
      keep.current = u;                       // stops Chrome from garbage-collecting the utterance
      clearTimeout(wd.current);
      // some devices accept speak() but never start (no voice installed): detect it instead of staying silent
      wd.current = setTimeout(() => {
        if (token !== run.current || started) return;
        if (!j.noVoice) { j.noVoice = true; speakFrom(i); return; }
        run.current++; try { window.speechSynthesis.cancel(); } catch (x) { /* ignore */ }
        setErr(MSG_FAILED); setState("idle"); setSi(-1);
      }, 5000);
      window.speechSynthesis.speak(u);
    };
    setState("playing");
    setTimeout(() => next(idx), 60);
  }, [rateRef]);

  /* slide = { id, voice }  ·  opts = { text, onEnd } */
  const play = useCallback(async (slide, opts = {}) => {
    hardStop(); setErr("");
    const token = run.current;
    const vc = { ...DEFAULT_VOICE, ...(slide.voice || {}) };
    rateRef.current = (overrideRef && overrideRef.current) || speedOf(slide);   // learner choice, else the speed the author set in the editor
    if (!LANGS.includes(vc.lang)) vc.lang = DEFAULT_VOICE.lang;
    if (!opts.text && vc.mode === "audio") {
      const b = await aGet(slide.id).catch(() => null);
      if (token !== run.current) return;
      const url = slide.audioUrl || (b && URL.createObjectURL(b));   // server file first
      if (url) {
        const a = new Audio(url);
        a.playbackRate = rateRef.current;
        a.ontimeupdate = () => a.duration && setProg(a.currentTime / a.duration);
        a.onended = () => { setState("idle"); setProg(1); const cb = opts.onEnd; job.current = null; audio.current = null; if (cb) cb(); };
        audio.current = a; job.current = { kind: "audio", onEnd: opts.onEnd };
        setSents([]); setSi(-1); setProg(0);
        a.play().then(() => setState("playing")).catch(() => { setState("idle"); setErr(MSG_BLOCKED); });
        return;
      }
    }
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") { setErr(MSG_NOSUPPORT); return; }
    // voices load late on many browsers: wait briefly instead of speaking with none
    if (!window.speechSynthesis.getVoices().length) {
      await new Promise((res) => { let n = 0; const t = setInterval(() => { if (window.speechSynthesis.getVoices().length || ++n > 15) { clearInterval(t); res(); } }, 150); });
      if (token !== run.current) return;
    }
    voices.current = window.speechSynthesis.getVoices();
    const list = splitSentences(opts.text || slideText(slide));
    job.current = { kind: "tts", sents: list, lang: vc.lang || "en-IN", idx: 0, onEnd: opts.onEnd };
    setSents(list); setSi(0); setProg(0);
    speakFrom(0);
  }, [hardStop, speakFrom, rateRef]);

  const pause = () => {
    const j = job.current; if (!j) return;
    if (j.kind === "audio") audio.current?.pause();
    else { run.current++; try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
    setState("paused");
  };
  const resume = () => {
    const j = job.current; if (!j) return;
    if (j.kind === "audio") { audio.current?.play(); setState("playing"); } else speakFrom(j.idx);
  };
  const applyRate = () => {
    const j = job.current; if (!j) return;
    if (j.kind === "audio") { if (audio.current) audio.current.playbackRate = rateRef.current; }
    else if (state === "playing") speakFrom(j.idx);
  };

  /* jump to the previous / next sentence (or 5 seconds for a recorded voice) */
  const seek = (d) => {
    const j = job.current; if (!j) return;
    if (j.kind === "audio") { if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime + d * 5); return; }
    const i = Math.min(j.sents.length - 1, Math.max(0, j.idx + d));
    j.idx = i; setSi(i); setProg(i / j.sents.length);
    if (state === "playing") speakFrom(i);
  };

  useEffect(() => stop, [stop]);
  return { state, sents, si, prog, err, play, pause, resume, stop, applyRate, seek };
}

/* ---------- little helpers ---------- */
const lum = (c) => {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((c || "").trim());
  if (!m) return 0.1;
  let h = m[1]; if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function Wave({ on, n = 22 }) {
  return (
    <span className={`pv-wave${on ? " on" : ""}`} aria-hidden="true">
      {Array.from({ length: n }, (_, k) => <i key={k} style={{ "--d": `${(k * 83) % 700}ms`, "--h": 30 + ((k * 37) % 70) }} />)}
    </span>
  );
}

function VideoModal({ src, title, onClose }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="pv-modal" onClick={onClose}>
      <div className="pv-modal-box" onClick={(e) => e.stopPropagation()}>
        <button className="pv-modal-x" onClick={onClose} aria-label="Close"><Ic n="x" size={16} /></button>
        <video src={src} controls autoPlay playsInline />
        <p>{title}</p>
      </div>
    </div>
  );
}

/* ---------- decorative art used when a slide has no picture ---------- */
function Art() {
  return (
    <svg viewBox="0 0 400 300" className="pv-art" aria-hidden="true">
      <defs>
        <linearGradient id="pva" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#818cf8" /><stop offset=".55" stopColor="#6366f1" /><stop offset="1" stopColor="#4338ca" /></linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#pva)" />
      <circle cx="320" cy="60" r="90" fill="#fff" opacity=".12" /><circle cx="60" cy="260" r="110" fill="#fff" opacity=".1" />
      <g className="pv-fl"><rect x="96" y="70" width="208" height="150" rx="18" fill="#fff" opacity=".95" /><rect x="116" y="94" width="90" height="12" rx="6" fill="#c7d2fe" /><rect x="116" y="118" width="150" height="9" rx="4.5" fill="#e2e8f0" /><rect x="116" y="136" width="120" height="9" rx="4.5" fill="#e2e8f0" />
        <circle cx="262" cy="188" r="22" fill="#fbbf24" /><path d="M252 188l7 7 13-14" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
    </svg>
  );
}

/* ---------- countdown ring for a timed question ---------- */
function QTimer({ left, qt }) {
  const R = 20, C = 2 * Math.PI * R;
  const frac = qt ? Math.max(0, Math.min(1, left / qt)) : 0;
  const tone = frac <= 0.2 ? " red" : frac <= 0.5 ? " amber" : "";
  return (
    <span className={`pv-qt${tone}`} role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle className="b" cx="24" cy="24" r={R} />
        <circle className="f" cx="24" cy="24" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 24 24)" />
      </svg>
      <b>{Math.ceil(left)}</b>
    </span>
  );
}

/* ---------- one slide ---------- */
function Slide({ s, n, total, course, title, name, pick, onPick, score, passed, perfect, onRetry, onVideoPlay, result, qt = 0, left = 0, showTimer = true, timedOut, liveRef, dock, certificate, sync = {}, onResend }) {
  const [sel, setSel] = useState([]);
  const [txt, setTxt] = useState("");
  const [hint, setHint] = useState(false);
  const vsrc = useVideoSrc(s);
  const [vbad, setVbad] = useState(false);
  useEffect(() => setVbad(false), [vsrc]);
  const vidBlock = (<>
    {vsrc && !vbad ? <video key={vsrc} controls playsInline preload="metadata" poster={s.poster || undefined} src={vsrc} onPlay={onVideoPlay} onError={() => setVbad(true)} /> : <Art />}
    {vbad && <p style={{ position: "absolute", left: 0, right: 0, bottom: 10, margin: 0, textAlign: "center", fontSize: 13, color: "#fff", textShadow: "0 1px 4px #000a" }}>This video can't be played right now.</p>}
  </>);
  const L = s.layout;
  const tone = lum(s.fg) > 0.6 ? "dark" : "light";
  const style = { background: s.bg, color: s.fg, fontFamily: s.font, textAlign: s.align, "--k": s.k || 1, ...(s.accent ? { "--ac": s.accent, "--soft": `${s.accent}1a` } : {}) };
  const cls = `pv-slide lay-${L} tone-${tone}${s.flip ? " flip" : ""}${s.bold ? " is-bold" : ""}${s.ital ? " is-ital" : ""}${s.deco === false ? " no-deco" : ""}`;
  const hasVoice = s.voice && s.voice.mode !== "none";
  const r = (i) => ({ "--i": i });
  const isQuiz = QUIZ.includes(L);
  const sub = pick != null;
  const opts = L === "tf" ? ["True", "False"] : s.options || [];
  const ok = sub && isRight(s, pick);
  const fbHead = timedOut === "none" ? "Time's up! " : `${timedOut === "draft" ? "Time's up. " : ""}${ok ? "Correct! " : "Not quite. "}`;
  // option order: shuffled once per visit when the author turned "Shuffle answer options" on
  const order = useMemo(() => {
    const a = Array.from({ length: opts.length }, (_, k) => k);
    if (s.shufOpt && (L === "mcq" || L === "multi")) for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    return a;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id, s.shufOpt, opts.length]);
  // lets the timer submit what the learner already picked / typed when time runs out
  useEffect(() => { if (liveRef) liveRef.current = L === "multi" ? sel : L === "short" ? txt : null; }, [sel, txt, L, liveRef]);
  const st = (k) => {
    if (!sub) return L === "multi" && sel.includes(k) ? " sel" : "";
    if (L === "multi") return (s.answers || []).includes(k) ? " right" : pick.includes(k) ? " wrong" : " dim";
    return k === s.answer ? " right" : pick === k ? " wrong" : " dim";
  };
  const certOn = !course || !course.certificate || course.certificate.enabled !== false;
  const earnCert = certOn && (passed || (course && course.certificate && course.certificate.issueOn === "completion"));   // "On completion": no quiz pass needed
  const retry = <button className="pv-cert" onClick={onRetry}><Ic n="replay" size={16} /> Retry the quiz</button>;
  const syncNote = sync.state === "saving" ? <p className="pv-note">Saving your marks…</p>
    : sync.state === "saved" ? <p className="pv-note">Your marks are saved.</p>
    : sync.state === "practice" ? <p className="pv-note">Editor preview: marks and certificate are not saved.</p>
    : sync.state === "error" ? <><p className="pv-note">Not saved: {sync.msg}</p><button className="pv-cert" onClick={onResend}>Try saving again</button></>
    : null;
  const cards = (list, num) => (
    <div className="pv-cards" style={num ? undefined : { gridTemplateColumns: "repeat(2, 1fr)" }}>
      {(list || []).map(([h, t], k) => <div className="pv-card pv-r" style={r(k + 2)} key={k}>{num && <span className="pv-num">{k + 1}</span>}<b>{h}</b><p>{t}</p></div>)}
    </div>
  );
  const head = (
    <>
      <h2 className="pv-title pv-r" style={r(0)}>{s.title}</h2>
      {s.body && <p className="pv-text pv-r" style={r(1)}>{s.body}</p>}
    </>
  );
  return (
    <div className={cls} style={style}>
      <i className="pv-glow" /><i className="pv-gridbg" /><i className="pv-orb o1" /><i className="pv-orb o2" />
      {L === "thanks" && perfect && <div className="pv-confetti" aria-hidden="true">{Array.from({ length: 34 }, (_, k) => <i key={k} style={{ "--x": `${(k * 37) % 100}%`, "--d": `${(k % 8) * 0.14}s`, "--h": (k * 47) % 360 }} />)}</div>}
      <div className="pv-head"><span className="pv-brand"><b>L</b> LERNEVO SOLUTIONS</span><small>{title}</small></div>

      {isQuiz && (
        <div className="pv-qside">
          {s.level && <span className={`pv-qchip lv ${s.level}`}>{LEVEL[s.level]}</span>}
          {s.pts > 0 && <span className="pv-qchip pts"><Ic n="award" size={12} /> {s.pts} {s.pts === 1 ? "pt" : "pts"}</span>}
          {s.must && <span className="pv-qchip"><Ic n="lock" size={11} /> Required</span>}
          {qt > 0 && !showTimer && <span className="pv-qchip time"><Ic n="clock" size={12} /> {fmtT(qt)}</span>}
          {qt > 0 && showTimer && (!sub || timedOut) && <QTimer left={sub ? 0 : left} qt={qt} />}
        </div>
      )}

      <div className="pv-body">
        {(L === "welcome" || L === "thanks") && (
          <div className="pv-hero">
            {L === "thanks" && earnCert && <span className="pv-medal pv-r" style={r(0)}><Ic n="award" size={34} /></span>}
            <h1 className="pv-title pv-r" style={r(1)}>{L === "thanks" && name ? `${s.title}, ${name.split(" ")[0]}!` : s.title}</h1>
            {s.body && <p className="pv-text pv-r" style={r(2)}>{s.body}</p>}
            {L === "thanks" && (
              <div className="pv-r pv-thx" style={r(3)}>
                {score && <span className={`pv-score${passed ? "" : " bad"}`}><Ic n={passed ? "check" : "x"} size={14} /> Quiz score {score}</span>}
                {certificate
                  ? <CertificateDownload course={course} issued={certificate} name={certificate.name} score={certificate.score ?? undefined} className="pv-cert" icon={<Ic n="dl" size={16} />} />
                  : !passed && <>{retry}{certOn && !earnCert && <p className="pv-note">You need {result.mark}% or more in the quiz to get your certificate.</p>}</>}
                {syncNote}
              </div>
            )}
          </div>
        )}

        {L === "result" && (
          <div className="pv-hero">
            <span className="pv-medal pv-r" style={r(0)}><Ic n={passed ? "award" : "x"} size={34} /></span>
            <h1 className="pv-title pv-r" style={r(1)}>{s.title}</h1>
            <p className="pv-text pv-r" style={r(2)}>{result.total ? `You answered ${result.right} of ${result.total} correctly (${result.pct}%). Pass mark: ${result.mark}%.${result.pts !== result.total ? ` Points: ${result.earned}/${result.pts}.` : ""}` : "This course has no questions."}</p>
            <div className="pv-r pv-thx" style={r(3)}>
              <span className={`pv-score${passed ? "" : " bad"}`}><Ic n={passed ? "check" : "x"} size={14} /> {passed ? s.passMsg : s.failMsg}</span>
              {!passed && retry}
              {syncNote}
            </div>
          </div>
        )}

        {L === "content" && (
          <div className="pv-split">
            <div className="pv-col">
              {head}
              <ul className="pv-items">{(s.items || []).map((t, k) => <li className="pv-r" style={r(k + 2)} key={k}><span><Ic n="check" size={13} /></span>{t}</li>)}</ul>
            </div>
            <div className="pv-media pv-r" style={r(2)}>{s.img ? <img src={s.img} alt="" /> : <Art />}</div>
          </div>
        )}

        {(L === "overview" || L === "takeaways") && (
          <div className="pv-stack">
            {head}
            <ul className="pv-items">{(s.items || []).map((t, k) => <li className="pv-r" style={r(k + 2)} key={k}><span><Ic n="check" size={13} /></span>{t}</li>)}</ul>
          </div>
        )}

        {(L === "points" || L === "objectives") && <div className="pv-stack">{head}{cards(s.points, true)}</div>}
        {L === "twocol" && <div className="pv-stack">{head}{cards(s.cols, false)}</div>}

        {(L === "text" || L === "config") && (
          <div className="pv-stack">
            {head}
            {L === "config" && <p className="pv-text pv-r" style={r(2)}><b>Pass mark: {result.mark}%</b> · {result.total} questions{result.secs > 0 ? ` · ${fmtT(result.secs)} quiz time` : ""}</p>}
          </div>
        )}

        {L === "vidtext" && (
          <div className="pv-split">
            <div className="pv-col">
              {head}
              <ul className="pv-items">{(s.items || []).map((t, k) => <li className="pv-r" style={r(k + 2)} key={k}><span><Ic n="check" size={13} /></span>{t}</li>)}</ul>
            </div>
            <div className="pv-media pv-vid pv-r" style={r(2)}>{vidBlock}</div>
          </div>
        )}

        {L === "video" && (
          <div className={`pv-stack pv-vs${s.vfit === "contain" ? " fit" : ""}`}>
            {head}
            <div className="pv-media pv-vid pv-r" style={r(2)}>{vidBlock}</div>
          </div>
        )}

        {isQuiz && (
          <div className="pv-stack pv-hasside">
            <h2 className="pv-title pv-r" style={r(0)}>{s.title}</h2>
            <p className="pv-q pv-r" style={r(1)}>{s.q}</p>
            {L === "short" ? (
              <div className="pv-short pv-r" style={r(2)}>
                <input value={sub ? pick : txt} disabled={sub} placeholder="Type your answer" onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && txt.trim() && onPick(txt.trim())} />
                {!sub && <button className="pv-cert" disabled={!txt.trim()} onClick={() => onPick(txt.trim())}>Submit</button>}
              </div>
            ) : (
              <div className="pv-opts">
                {order.map((k, d) => { const o = opts[k]; return (
                  <button key={k} className={`pv-opt pv-r${st(k)}`} style={r(d + 2)} disabled={sub} onClick={() => (L === "multi" ? setSel((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k])) : onPick(k))}>
                    <em>{String.fromCharCode(65 + d)}</em><span>{o}</span>
                    {sub && (L === "multi" ? (s.answers || []).includes(k) : k === s.answer) && <Ic n="check" size={16} />}
                    {sub && (L === "multi" ? pick.includes(k) && !(s.answers || []).includes(k) : pick === k && k !== s.answer) && <Ic n="x" size={16} />}
                  </button>
                ); })}
                {L === "multi" && !sub && <button className="pv-cert pv-submit" disabled={!sel.length} onClick={() => onPick(sel)}>Check answer</button>}
              </div>
            )}
            {s.hint && !sub && (
              <div className="pv-hintw">
                <button type="button" className="pv-hintbtn" onClick={() => setHint((h) => !h)}><Ic n="bulb" size={14} /> {hint ? "Hide hint" : "Need a hint?"}</button>
                {hint && <p className="pv-hint">{s.hint}</p>}
              </div>
            )}
            {sub && <p className={`pv-fb ${ok ? "ok" : "no"}`}><b>{fbHead}</b>{L === "short" && !ok ? `Answer: ${String(s.accepted || "").split(",")[0].trim()}. ` : ""}{s.explain}</p>}
          </div>
        )}
      </div>

      {dock}
      <div className="pv-foot"><small>Lernevo Academy · Internal training</small><span>{n} / {total}</span></div>
    </div>
  );
}

/* =========================================================
   PLAYER
   ========================================================= */
function Player({ course, slides, name, startAuto, startAt, startAnswers, practice, onClose, onFinish }) {
  const [i, setI] = useState(Math.min(Math.max(startAt || 0, 0), slides.length - 1));
  const [dir, setDir] = useState(1);
  const [auto, setAuto] = useState(startAuto);
  const [answers, setAnswers] = useState(startAnswers || {});
  const root = useRef(null);
  const rateRef = useRef(1);
  const autoRef = useRef(auto); autoRef.current = auto;
  const iRef = useRef(0); iRef.current = i;
  const timer = useRef(null);
  const blockedRef = useRef(false), liveRef = useRef(null), timeUpRef = useRef(null);
  const waitRef = useRef(0), clearedRef = useRef(new Set()), limitUpRef = useRef(null), answersRef = useRef({}), noteT = useRef(null);
  const [note, setNote] = useState("");
  const [dwait, setDwait] = useState({ id: null, left: 0 });   // "Next button delay" countdown
  const [lim, setLim] = useState({ id: null, left: 0 });       // "Slide duration" countdown
  const say = (m) => { setNote(m); clearTimeout(noteT.current); noteT.current = setTimeout(() => setNote(""), 2400); };
  const [timedOut, setTimedOut] = useState({});
  const [tick, setTick] = useState({ id: null, left: 0 });
  const overrideRef = useRef(null);                // the learner's own speed (null = follow the author)
  const [userRate, setUserRate] = useState(null);
  const nar = useNarrator(rateRef, overrideRef);
  const s = slides[i];
  const total = slides.length;
  const pct = ((i + 1) / total) * 100;
  const pkey = `lernevo.progress.${course.id}`;

  /* remember where the learner is, so leaving and coming back resumes the same slide */
  const [server, setServer] = useState(null);      // marks + certificate returned by the backend
  const [sync, setSync] = useState({ state: "idle", msg: "" });
  const sentRef = useRef("");
  useEffect(() => { try { if (server || i >= total - 1) localStorage.removeItem(pkey); else localStorage.setItem(pkey, JSON.stringify({ i, answers, name })); } catch (e) { /* ignore */ } }, [i, answers, name, pkey, total, server]);   // reaching the last slide = finished, so nothing to resume
  const finish = () => { try { localStorage.removeItem(pkey); } catch (e) { /* ignore */ } (onFinish || onClose)(); };

  const goTo = useCallback((n) => {
    clearTimeout(timer.current);
    const t = Math.max(0, Math.min(total - 1, n));
    if (t === iRef.current) return;
    if (t > iRef.current) {
      if (blockedRef.current) { say("Answer this question to continue"); return; }   // a required question must be answered first
      if (waitRef.current > 0) { say(`Next unlocks in ${Math.ceil(waitRef.current)}s`); return; }   // Next button delay from the editor
      for (let k = iRef.current + 1; k < t; k++) if (slides[k].mandatory && !clearedRef.current.has(slides[k].id)) { say("Finish the required slide first"); return; }   // mandatory slides cannot be skipped
      clearedRef.current.add(slides[iRef.current].id);   // this slide is done, so no delay when the learner comes back to it
    }
    setDir(t > iRef.current ? 1 : -1); setI(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, slides]);

  // move on by itself (voice-guided mode, timers) but never before the Next delay has finished
  const advance = useCallback((ms, onlyAuto) => {
    clearTimeout(timer.current);
    const step = () => {
      if (onlyAuto && !autoRef.current) return;
      if (waitRef.current > 0) { timer.current = setTimeout(step, 300); return; }
      goTo(iRef.current + 1);
    };
    timer.current = setTimeout(step, ms);
  }, [goTo]);

  const narrate = useCallback((slide) => {
    nar.play(slide, {
      onEnd: () => {
        if (!autoRef.current || QUIZ.includes(slide.layout) || slide.layout === "thanks") return;
        advance(1400, true);
      },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo, advance, nar.play]);

  /* new slide: stop old voice, start the new one when Autoplay is on */
  useEffect(() => {
    clearTimeout(timer.current); nar.stop();
    if (!autoRef.current) return undefined;
    const t = setTimeout(() => narrate(slides[i]), 550);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const toggleVoice = () => {
    if (nar.state === "playing") { nar.pause(); if (autoRef.current) { autoRef.current = false; setAuto(false); clearTimeout(timer.current); } }  // pausing also stops voice-guided auto-advance
    else if (nar.state === "paused") nar.resume();
    else narrate(s);
  };
  const slideRate = speedOf(s);
  const shownRate = userRate || slideRate;
  const setSpeed = (n) => { overrideRef.current = n; rateRef.current = n || slideRate; setUserRate(n); setTimeout(nar.applyRate, 0); };
  const stepSpeed = (d) => {
    let k = 0; SPEEDS.forEach((v, j) => { if (Math.abs(v - shownRate) < Math.abs(SPEEDS[k] - shownRate)) k = j; });
    setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, k + d))]);
  };

  const pick = (k) => {
    setAnswers((a) => ({ ...a, [s.id]: k }));
    if (autoRef.current) {
      const ok = isRight(s, k);
      nar.play(s, { text: `${ok ? "Correct." : "Not quite."} ${s.explain || ""}`, onEnd: () => { advance(1200); } });
    }
  };

  const quizzes = slides.filter((x) => QUIZ.includes(x.layout));
  const localRight = quizzes.filter((x) => scoreSlide(x, answers[x.id]) === Number(ptsOf(x))).length;
  const localMark = passMark(slides, course);
  const totalPts = quizzes.reduce((a, x) => a + ptsOf(x), 0);
  const localEarned = Math.round(quizzes.reduce((a, x) => a + scoreSlide(x, answers[x.id]), 0) * 100) / 100;
  const right = server ? server.right : localRight;
  const mark = server ? server.mark : localMark;
  const earned = server ? server.earned : localEarned;
  const scorePct = server ? server.pct : totalPts ? Math.floor((localEarned * 100) / totalPts + 1e-6) : 100;
  const score = quizzes.length ? `${right}/${quizzes.length}` : "";
  const passed = server ? server.passed : !quizzes.length || localEarned * 100 >= localMark * totalPts - 1e-6;
  const perfect = !quizzes.length || right === quizzes.length;   // full marks: only then the celebration
  const result = { right, total: quizzes.length, pct: scorePct, mark, earned, pts: totalPts, secs: quizzes.reduce((a, x) => a + (x.qtime || 0), 0) };
  const send = () => {
    const key = JSON.stringify(answers);
    sentRef.current = key;
    setSync({ state: "saving", msg: "" });
    submitAttempt(course.id, answers, name)
      .then((r) => { if (sentRef.current !== key) return; setServer(r); setSync({ state: "saved", msg: "" }); })
      .catch((e) => { if (sentRef.current === key) setSync({ state: "error", msg: errorText(e) }); });
  };
  const atEnd = ["result", "thanks"].includes(slides[i].layout) || i === total - 1;
  useEffect(() => {
    if (practice || !atEnd || (quizzes.length && !Object.keys(answers).length)) return;
    if (sentRef.current !== JSON.stringify(answers)) send();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, answers, practice]);
  const retry = () => { sentRef.current = ""; setServer(null); setSync({ state: "idle", msg: "" }); setAnswers({}); setTimedOut({}); const q = slides.findIndex((x) => QUIZ.includes(x.layout)); if (q >= 0) goTo(q); };

  /* ---- question timer: set by the author in the editor (Timer button / Content tab) ---- */
  const qt = QUIZ.includes(s.layout) ? (s.qtime || 0) : 0;
  const answered = answers[s.id] != null;
  const cfgS = slides.find((x) => x.layout === "config");
  const showTimer = !cfgS || !cfgS.cfg || cfgS.cfg.showTimer !== false;
  const autoNext = !cfgS || !cfgS.cfg || cfgS.cfg.autoNext !== false;
  const blocked = (!!s.must || !!s.mandatory) && QUIZ.includes(s.layout) && !answered;
  blockedRef.current = blocked;
  answersRef.current = answers;

  /* ---- Next button delay: Next stays locked until the wait set in the editor has passed ---- */
  useEffect(() => {
    const d = s.delay || 0;
    if (!(d > 0) || clearedRef.current.has(s.id)) return undefined;
    const t0 = Date.now(), id = s.id;
    setDwait({ id, left: d });
    const iv = setInterval(() => {
      const l = Math.max(0, d - (Date.now() - t0) / 1000);
      if (l <= 0) { clearInterval(iv); clearedRef.current.add(id); setDwait({ id, left: 0 }); } else setDwait({ id, left: l });
    }, 200);
    return () => clearInterval(iv);
  }, [s.id, s.delay]);
  const waitLeft = (s.delay || 0) > 0 && !clearedRef.current.has(s.id) ? (dwait.id === s.id ? dwait.left : s.delay) : 0;
  const waiting = waitLeft > 0;
  waitRef.current = waitLeft;
  const locked = blocked || waiting;
  const showNav = s.nav !== false;
  timeUpRef.current = () => {
    const sl = slides[iRef.current];
    if (!sl || !QUIZ.includes(sl.layout)) return;
    const d = liveRef.current;
    let ans = sl.layout === "multi" ? [] : sl.layout === "short" ? "" : -1, how = "none";
    if (sl.layout === "multi" && Array.isArray(d) && d.length) { ans = d; how = "draft"; }
    else if (sl.layout === "short" && typeof d === "string" && d.trim()) { ans = d.trim(); how = "draft"; }
    setTimedOut((t) => ({ ...t, [sl.id]: how }));
    setAnswers((a) => (a[sl.id] != null ? a : { ...a, [sl.id]: ans }));
    clearTimeout(timer.current);
    if (autoRef.current) nar.play(sl, { text: `Time's up. ${sl.explain || ""}`, onEnd: () => { advance(1200); } });
    else { nar.stop(); if (autoNext) advance(2400); }
  };
  useEffect(() => {
    if (!qt || answered) return undefined;
    const t0 = Date.now();
    setTick({ id: s.id, left: qt });
    const iv = setInterval(() => {
      const l = Math.max(0, qt - (Date.now() - t0) / 1000);
      setTick({ id: s.id, left: l });
      if (l <= 0) { clearInterval(iv); timeUpRef.current && timeUpRef.current(); }
    }, 100);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id, qt, answered]);
  const leftNow = tick.id === s.id ? tick.left : qt;

  /* ---- Slide duration: the slide moves on by itself when the limit is reached ---- */
  limitUpRef.current = () => {
    const sl = slides[iRef.current];
    if (!sl) return;
    if (QUIZ.includes(sl.layout) && answersRef.current[sl.id] == null) { timeUpRef.current && timeUpRef.current(); if (!autoNext && !autoRef.current) advance(2400); }
    else advance(0);
  };
  useEffect(() => {
    const d = s.duration || 0;
    if (!(d > 0) || i >= total - 1) return undefined;
    const t0 = Date.now(), id = s.id;
    setLim({ id, left: d });
    const iv = setInterval(() => {
      const l = Math.max(0, d - (Date.now() - t0) / 1000);
      setLim({ id, left: l });
      if (l <= 0) { clearInterval(iv); limitUpRef.current && limitUpRef.current(); }
    }, 250);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id, s.duration]);
  const limLeft = lim.id === s.id ? lim.left : s.duration;

  useEffect(() => {
    const h = (e) => {
      if (e.target.closest && e.target.closest("input, textarea, select, video")) return;
      if (e.key === "ArrowRight") goTo(iRef.current + 1);
      else if (e.key === "ArrowLeft") goTo(iRef.current - 1);
      else if (e.key === " " && !(e.target.tagName === "BUTTON")) { e.preventDefault(); toggleVoice(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const fullscreen = () => { const el = root.current; if (!document.fullscreenElement) el?.requestFullscreen?.(); else document.exitFullscreen?.(); };
  const playing = nar.state === "playing";
  const caption = nar.err ? nar.err : nar.sents.length && nar.si >= 0 ? nar.sents[nar.si] : playing ? "Playing the recorded voice…" : nar.state === "paused" ? "Paused" : "Tap the speaker to listen to this slide";
  const vlabel = !s.voice || s.voice.mode === "none" ? "Read aloud" : s.voice.mode === "audio" ? "Recorded voice" : "Read aloud";

  /* Back / voice / Next now live inside the slide card. The voice pill shows only on slides that have a voice (or in voice-guided mode). */
  const showVoice = (!!s.voice && s.voice.mode !== "none") || auto;
  const dock = (
    <div className={`pv-dock${showVoice ? "" : " no-voice"}`}>
      <button className="pv-dnav" style={showNav ? undefined : { visibility: "hidden" }} disabled={i === 0 || !showNav} onClick={() => goTo(i - 1)} aria-label="Back"><Ic n="back" size={14} /> <span>Back</span></button>
      {showVoice && (
        <div className={`pv-dvoice${playing ? " on" : ""}`}>
          <div className="pv-dring" style={{ "--p": Math.round(nar.prog * 100) }}>
            <button className="pv-dplay" onClick={toggleVoice} aria-label={playing ? "Pause voice" : "Listen to this slide"} title={playing ? "Pause" : "Listen to this slide (Space)"}>
              <Ic n={playing ? "pause" : "speaker"} size={15} fill={playing} />
            </button>
          </div>
          <div className="pv-dcap"><b>{vlabel}</b><p key={nar.si}>{caption}</p></div>
          <span className="pv-dspd">
            <button className="pv-dchip" onClick={() => stepSpeed(-1)} disabled={shownRate <= SPEEDS[0]} title="Slower" aria-label="Slower voice">−</button>
            <button className="pv-dchip w" onClick={() => setSpeed(null)} title={userRate ? "Back to the course speed" : "Voice speed"} aria-label="Voice speed">{shownRate}×</button>
            <button className="pv-dchip" onClick={() => stepSpeed(1)} disabled={shownRate >= SPEEDS[SPEEDS.length - 1]} title="Faster" aria-label="Faster voice">+</button>
          </span>
        </div>
      )}
      {i === total - 1
        ? <button className="pv-dnav primary" disabled={locked} onClick={finish}><span>Finish</span> <Ic n="check" size={14} /></button>
        : <button className="pv-dnav primary" style={showNav ? undefined : { visibility: "hidden" }} disabled={locked || !showNav} title={blocked ? "Answer this question to continue" : waiting ? "Next unlocks when the timer ends" : undefined} onClick={() => goTo(i + 1)}><span>{blocked ? "Answer to continue" : waiting ? `Next in ${Math.ceil(waitLeft)}s` : "Next"}</span> <Ic n={waiting ? "lock" : "next"} size={14} /></button>}
    </div>
  );

  return (
    <div className="pv" ref={root}>
      <div className="pl-aurora"><i /><i /><i /></div>
      <header className="pv-top">
        <div className="pv-ttl"><button type="button" className="pv-ib pv-back" onClick={onClose} title="Back to courses" aria-label="Back to courses"><Ic n="back" size={16} /></button><span className="pv-logo">L</span><div><strong>{course.title}</strong><small>Slide {i + 1} of {total}</small></div></div>
        <div className="pv-steps" role="tablist" aria-label="Slides">
          {slides.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} title={x.title} className={k === i ? "on" : k < i ? "done" : ""} onClick={() => goTo(k)} />)}
        </div>
        <div className="pv-tools">
          <button className="pv-ib" onClick={fullscreen} title="Fullscreen"><Ic n="expand" size={15} /></button>
          <button className="pv-exit" onClick={onClose}><Ic n="exit" size={14} /> Exit</button>
        </div>
      </header>

      {s.duration > 0 && i < total - 1 && limLeft > 0 && <div role="timer" style={{ position: "fixed", top: 74, right: 18, zIndex: 20, display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 99, background: "#0f172acc", color: "#fff", fontSize: 12.5, fontWeight: 700 }}><Ic n="clock" size={13} /> {fmtT(Math.ceil(limLeft))} left on this slide</div>}
      {note && <div role="status" style={{ position: "fixed", left: "50%", bottom: 28, transform: "translateX(-50%)", zIndex: 30, padding: "9px 18px", borderRadius: 99, background: "#0f172a", color: "#fff", fontSize: 13.5, fontWeight: 600, boxShadow: "0 10px 30px #0004" }}>{note}</div>}
      <main className="pv-stage-wrap">
        <div className="pv-stage">
          <div key={s.id} className={`pv-slide-in ${dir > 0 ? "fwd" : "back"}`}>
            <Slide s={s} n={i + 1} total={total} course={course} title={course.title} name={name} pick={answers[s.id]} onPick={pick} score={score} passed={passed} perfect={perfect} result={result} onRetry={retry} onVideoPlay={nar.stop} dock={dock} qt={qt} left={leftNow} showTimer={showTimer} timedOut={timedOut[s.id]} liveRef={liveRef} certificate={server?.certificate} sync={practice ? { state: "practice" } : sync} onResend={send} />
          </div>
        </div>
      </main>

      <div className="pv-bar-prog"><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

/* =========================================================
   LANDING
   ========================================================= */
function HeroShield() {
  return (
    <svg viewBox="0 0 420 460" className="pl-shield" aria-hidden="true">
      <defs>
        <linearGradient id="ph-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#818cf8" /><stop offset=".55" stopColor="#6366f1" /><stop offset="1" stopColor="#4338ca" /></linearGradient>
        <radialGradient id="ph-g"><stop offset="0" stopColor="#6366f1" stopOpacity=".12" /><stop offset="1" stopColor="#6366f1" stopOpacity="0" /></radialGradient>
        <linearGradient id="ph-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset=".5" stopColor="#8b5cf6" /><stop offset="1" stopColor="#f472b6" /></linearGradient>
      </defs>
      <circle cx="210" cy="230" r="200" fill="url(#ph-g)" />
      <g style={{ transformOrigin: "210px 230px" }} className="pl-spin"><circle cx="210" cy="230" r="170" fill="none" stroke="url(#ph-r)" strokeWidth="1.6" strokeDasharray="3 10" opacity=".8" /></g>
      <g style={{ transformOrigin: "210px 230px" }} className="pl-spin r"><circle cx="210" cy="230" r="140" fill="none" stroke="url(#ph-r)" strokeWidth="2.2" strokeDasharray="80 50" strokeLinecap="round" opacity=".55" /></g>
      <g className="pv-fl">
        <path d="M210 90l92 34v78c0 66-42 108-92 128-50-20-92-62-92-128v-78z" fill="url(#ph-s)" />
        <path d="M210 90v240c50-20 92-62 92-128v-78z" fill="#fff" opacity=".16" />
        <rect x="186" y="196" width="48" height="42" rx="9" fill="#fff" />
        <path d="M195 196v-10a15 15 0 0130 0v10" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
        <circle cx="210" cy="217" r="6" fill="#4f46e5" />
      </g>
      <g fill="#8be9ff"><circle cx="70" cy="120" r="4"><animate attributeName="opacity" values=".2;1;.2" dur="2.4s" repeatCount="indefinite" /></circle><circle cx="360" cy="150" r="5"><animate attributeName="opacity" values=".2;1;.2" dur="3s" repeatCount="indefinite" /></circle><circle cx="340" cy="360" r="4"><animate attributeName="opacity" values=".2;1;.2" dur="2.7s" repeatCount="indefinite" /></circle><circle cx="80" cy="340" r="5"><animate attributeName="opacity" values=".2;1;.2" dur="3.3s" repeatCount="indefinite" /></circle></g>
    </svg>
  );
}

function Landing({ course, slides, onStart, onExit }) {
  const [name, setName] = useState("");
  const [auto, setAuto] = useState(false);
  const [trailer, setTrailer] = useState(false);
  const rateRef = useRef(1);
  const nar = useNarrator(rateRef);
  const quizzes = slides.filter((x) => QUIZ.includes(x.layout)).length;
  const voiced = slides.filter((x) => x.voice && x.voice.mode !== "none").length;
  const cat = (course.tag || "Course").split(" · ")[0];
  const talking = nar.state === "playing";

  const intro = () => {
    if (talking) return nar.stop();
    nar.play({ id: "intro", voice: { mode: "tts", lang: "en-IN" } }, { text: `${course.title}. ${course.desc}` });
  };
  const start = () => {
    if (!name.trim()) { document.getElementById("pl-name")?.focus(); return; } // name kattayam
    nar.stop();
    onStart(name.trim(), auto);
  };

  return (
    <div className="pl">
      <div className="pl-aurora"><i /><i /><i /></div>
      <i className="pl-grid" />
      {course.img && <div className="pl-photo" style={{ backgroundImage: `url(${course.img})` }} />}
      {Array.from({ length: 14 }, (_, k) => <i key={k} className="pl-dot" style={{ left: `${(k * 71) % 100}%`, animationDelay: `${(k % 7) * 1.1}s`, animationDuration: `${9 + (k % 5) * 2}s` }} />)}

      <div className="pl-wrap">
        <section className="pl-card">
          <div className="pl-top">
            <span className="pl-brand"><b>L</b> Lernevo Solutions</span>
            <span className="pl-badge"><i /> Preview mode</span>
          </div>
          <span className="pl-cat">{cat}</span>
          <h1>{course.title}</h1>
          <p className="pl-desc">{course.desc}</p>

          <div className="pl-stats">
            <div><Ic n="clock" size={17} /><b>{minsOf(course)}</b><small>minutes</small></div>
            <div><Ic n="layers" size={17} /><b>{slides.length}</b><small>slides</small></div>
            <div><Ic n="quiz" size={17} /><b>{quizzes}</b><small>questions</small></div>
            <div><Ic n="award" size={17} /><b>{passMark(slides)}%</b><small>to pass</small></div>
          </div>

          <div className={`pl-voice${talking ? " on" : ""}`}>
            <button className="pl-listen" onClick={intro} aria-label={talking ? "Stop intro" : "Listen to the intro"}>
              <Ic n={talking ? "pause" : "speaker"} size={19} fill={talking} />
            </button>
            <div className="pl-vtxt">
              <b>{talking ? "Reading the intro…" : "Listen to the intro"}</b>
              <small>{nar.err ? nar.err : voiced ? `${voiced} of ${slides.length} slides have a voice` : "Every slide can be read aloud"}</small>
            </div>
            <Wave on={talking} n={16} />
          </div>

          <div className="pl-row">
            <button className="pl-trailer" onClick={() => setTrailer(true)}><Ic n="play" size={12} fill /> Watch the 90-second intro</button>
            <label className="pl-switch" title="Reads every slide aloud and moves on by itself">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              <span className="pl-track"><i /></span>
              <span><b>Voice-guided mode</b><small>Auto-read &amp; auto-advance</small></span>
            </label>
          </div>

          <label className="pl-label" htmlFor="pl-name">Your name (for the certificate)</label>
          <div className="pl-input"><Ic n="user" size={17} /><input id="pl-name" placeholder="e.g. Aarav Sharma" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && start()} /></div>

          <div className="pl-actions">
            <button className="pl-start" onClick={start} disabled={!name.trim()} style={name.trim() ? undefined : { opacity: 0.5, cursor: "not-allowed" }}><Ic n="play" size={13} fill /> Start course</button>
            <button className="pl-exit" onClick={onExit}>Exit preview</button>
          </div>
        </section>

        <aside className="pl-visual">
          <div className="pl-medal"><HeroShield /></div>
          <h3>What you will get</h3>
          <p className="pl-sub">A short, friendly course you can finish at your own pace.</p>
          <ul className="pl-feats">
            <li><span><Ic n="speaker" size={18} /></span><div><b>Voice guided</b><small>Every slide is read aloud, hands-free.</small></div></li>
            <li><span><Ic n="quiz" size={18} /></span><div><b>Quick quizzes</b><small>Check what you learned as you go.</small></div></li>
            <li><span><Ic n="award" size={18} /></span><div><b>Certificate</b><small>Score {passMark(slides)}% or more and download yours.</small></div></li>
          </ul>
        </aside>
      </div>
      <p className="pl-foot">Participant preview · answers and results are stored in this browser only</p>
      {trailer && <VideoModal src={SAMPLE_VIDEO} title={course.title} onClose={() => setTrailer(false)} />}
    </div>
  );
}


/* =========================================================
   ROOT  —  landing first, then the voice-guided player
   ========================================================= */
export default function Preview({ course, onExit, onClose, onFinish, startSlide }) {
  const jump = typeof startSlide === "number";          // opened from the editor on a chosen slide
  const slides = useMemo(() => loadSlides(course), [course]);
  const saved = useMemo(() => { if (typeof startSlide === "number") return null; try { const v = JSON.parse(localStorage.getItem(`lernevo.progress.${course.id}`)); return v && typeof v.i === "number" && String(v.name || "").trim() && v.i > 0 && v.i < slides.length - 1 ? v : null; } catch (e) { return null; } }, [course.id, startSlide, slides]);
  const [stage, setStage] = useState(jump || saved ? "play" : "landing");
  const [learner, setLearner] = useState((saved && saved.name) || "");
  const [auto, setAuto] = useState(false);
  if (!slides.length) return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f6f8fd", fontFamily: "inherit" }}>
      <div style={{ textAlign: "center", maxWidth: 380, padding: 28, background: "#fff", borderRadius: 20, boxShadow: "0 18px 40px #1d2b4520" }}>
        <h2 style={{ margin: "0 0 8px", color: "#0f172a" }}>Nothing to preview yet</h2>
        <p style={{ margin: "0 0 18px", color: "#64748b", lineHeight: 1.6 }}>This content has no slides. Open the editor and add your first slide.</p>
        <button type="button" onClick={onClose || onExit} style={{ padding: "10px 20px", border: 0, borderRadius: 99, background: "#0ea5e9", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Back to the editor</button>
      </div>
    </div>
  );
  if (stage === "play")
    return <Player course={course} slides={slides} name={learner} startAuto={auto} startAt={jump ? startSlide : saved ? saved.i : 0} startAnswers={saved ? saved.answers : undefined} practice={typeof startSlide === "number"} onClose={onExit || onClose} onFinish={onFinish || (() => window.location.assign("/courses"))} />;
  return <Landing course={course} slides={slides} onExit={onExit} onStart={(n, a) => { setLearner(n); setAuto(a); setStage("play"); }} />;
}