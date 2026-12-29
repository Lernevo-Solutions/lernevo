import { useState } from "react";
import { BRAND0 } from "./Edit";
import Preview from "./Preview"; // the real learner player: answering, marks, certificate
import { launchCourse } from "./PublishCourse";

// Test launch page: published course-a backend-la irundhu eduthu play pannum
export default function LaunchTest() {
  const [id, setId] = useState(new URLSearchParams(window.location.search).get("id") || localStorage.getItem("last_published_course_id") || "");
  const [course, setCourse] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const launch = async () => {
    setErr(""); setBusy(true);
    try {
      const { meta, slides, brand } = await launchCourse(id.trim());
      setCourse({ ...meta, id: id.trim(), published: true, slides, brand: { ...BRAND0, ...(brand || {}) } });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (course) {
    const exit = () => setCourse(null);
    return <Preview course={course} onExit={exit} onClose={exit} onFinish={exit} />;
  }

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