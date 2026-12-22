import { useEffect, useRef, useState } from "react";
import { SlideView, norm, BRAND0 } from "./Edit";
import { launchCourse } from "./PublishCourse";

// Test launch page: published course-a backend-la irundhu eduthu play pannum
export default function LaunchTest() {
  const [id, setId] = useState(new URLSearchParams(window.location.search).get("id") || localStorage.getItem("last_published_course_id") || "");
  const [data, setData] = useState(null);
  const [idx, setIdx] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const audio = useRef(null);

  useEffect(() => {
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  const launch = async () => {
    setErr(""); setBusy(true);
    try { setData(await launchCourse(id.trim())); setIdx(0); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const slide = data?.slides[idx];
  useEffect(() => { if (slide?.audioUrl && audio.current) audio.current.play().catch(() => {}); }, [slide?.id, slide?.audioUrl]);

  if (!data) {
    return (
      <div style={{ maxWidth: 520, margin: "80px auto", padding: 24, fontFamily: "Inter, sans-serif" }}>
        <h2>Launch a published course</h2>
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Course id (publish pannapo varum id)"
          style={{ width: "100%", padding: 10, margin: "12px 0", boxSizing: "border-box" }} />
        <button onClick={launch} disabled={!id.trim() || busy} style={{ padding: "10px 22px", fontSize: 16, cursor: "pointer" }}>
          {busy ? "Loading…" : "Launch"}
        </button>
        {err && <p style={{ color: "#c0392b" }}>{err}</p>}
      </div>
    );
  }

  const brand = { ...BRAND0, ...(data.brand || {}) };
  const look = slide.ownBrand ? norm(slide) : { ...norm(slide), bg: brand.bg, fg: brand.fg, font: brand.font, accent: brand.accent || "" };
  const scale = Math.max(0.3, Math.min((size.w - 40) / 960, (size.h - 130) / 540));
  const go = (d) => setIdx((i) => Math.min(data.slides.length - 1, Math.max(0, i + d)));

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0f1115", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Inter, sans-serif" }}>
      <div style={{ width: "100%", display: "flex", justifyContent: "space-between", padding: "10px 20px", boxSizing: "border-box" }}>
        <b>{data.meta?.title} <small style={{ opacity: 0.6 }}>· v published</small></b>
        <button onClick={() => { setData(null); }} style={{ cursor: "pointer" }}>Exit</button>
      </div>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <SlideView key={slide.id} s={look} n={idx + 1} title={data.meta?.title} edit={false} upd={() => {}} scale={scale} go={go} hasPrev={idx > 0} hasNext={idx < data.slides.length - 1} />
      </div>
      {slide.audioUrl && <audio key={slide.id} ref={audio} src={slide.audioUrl} controls style={{ marginBottom: 6 }} />}
      <div style={{ padding: 12 }}>
        <button onClick={() => go(-1)} disabled={idx === 0}>Back</button>
        <span style={{ margin: "0 16px" }}>{idx + 1} / {data.slides.length}</span>
        <button onClick={() => go(1)} disabled={idx === data.slides.length - 1}>Next</button>
      </div>
    </div>
  );
}