import api from "../../api"; // AuthPage-la use panra same api (token header adhulaye varum)

// cover image "blob:" URL server-ku puriyadhu, so data URL-a maathurom
const toDataUrl = async (url) => {
  if (!url || !url.startsWith("blob:")) return url;
  const blob = await (await fetch(url)).blob();
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
};

const readBlob = (key) => new Promise((res, rej) => {
  const open = indexedDB.open("lernevo.audio", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("a");
  open.onerror = () => rej(open.error);
  open.onsuccess = () => {
    const q = open.result.transaction("a").objectStore("a").get(key);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  };
});

async function call(url, method = "get", body) {
  try {
    const res = await api({ url, method, data: body, headers: body instanceof FormData ? { "Content-Type": "multipart/form-data" } : undefined });
    return res.data;
  } catch (e) {
    const d = e.response?.data;
    throw new Error(d?.detail || (Array.isArray(d) ? d[0] : "") || e.message || "Request failed");
  }
}

// 1 -> a, 2 -> b ... 27 -> aa
const letter = (n) => (n > 26 ? letter(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(97 + ((n - 1) % 26));

// already published course-a overwrite pannaama, "name a", "name b" nu puthu copy
async function asNewCopy(course) {
  const rows = await listCourses();
  const old = rows.find((r) => String(r.client_id) === String(course.id) && r.status === "Published");
  if (!old) return { course }; // first publish: same name
  const base = old.meta?.baseTitle && course.title === old.title ? old.meta.baseTitle : course.title;
  const failed = rows.find((r) => r.status !== "Published" && r.meta?.sourceId === course.id); // pona thadava paathi-la ninna copy
  const taken = new Set(rows.filter((r) => r !== failed).map((r) => r.title));
  let n = 1;
  while (taken.has(`${base} ${letter(n)}`)) n += 1;
  const id = failed ? Number(failed.client_id) : Date.now();
  return { sourceId: old.id, course: { ...course, id, title: `${base} ${letter(n)}`, baseTitle: base, sourceId: course.id } };
}

// draft-a server-la save pannum. ore order-la poga queue
let queue = Promise.resolve();
export function saveDraft(course, slides, brand) {
  const run = queue.then(async () => {
    const meta = { ...course, img: await toDataUrl(course.img) };
    return call("/courses/", "post", { client_id: course.id, title: course.title, meta, content: { v: 2, slides, brand } }); // { id }
  });
  queue = run.catch(() => {});
  return run;
}

export async function publishCourse(original, slides, brand) {
  await queue; // pending draft save mudiyattum
  const { course, sourceId } = await asNewCopy(original);
  const meta = { ...course, img: await toDataUrl(course.img) };
  const { id } = await call("/courses/", "post", { client_id: course.id, source_id: sourceId, title: course.title, meta, content: { v: 2, slides, brand } });
  for (const s of slides) {
    const files = [];
    if (s.vfile) files.push(["video", await readBlob(`v:${s.id}`), s.vfile]);
    if (s.voice?.mode === "audio" && s.voice.has) {
      const blob = await readBlob(s.id);
      const ext = blob?.type.includes("mp4") ? "m4a" : blob?.type.includes("mpeg") ? "mp3" : blob?.type.includes("wav") ? "wav" : blob?.type.includes("ogg") ? "ogg" : "webm";
      files.push(["audio", blob, `voice.${ext}`]);
    }
    for (const [kind, blob, name] of files) {
      if (!blob) continue; // backend will report the missing file
      const form = new FormData();
      form.append("slide_id", s.id);
      form.append("kind", kind);
      form.append("file", blob, name);
      await call(`/courses/${id}/assets/`, "post", form);
    }
  }
  const result = await call(`/courses/${id}/publish/`, "post"); // { id }
  localStorage.setItem("last_published_course_id", result.id); // LaunchTest default-a edukum
  return { ...result, clientId: course.id, title: course.title, baseTitle: course.baseTitle, copied: Boolean(sourceId) };
}

// server-la save aana courses (status-oda)
export const listCourses = () => call("/courses/");

// oru published course-a mattum delete pannum
export const deleteCourse = (id) => call(`/courses/${id}/`, "delete");

// Launch: returns slides with real file URLs, ready for the player
export async function launchCourse(id) {
  const { base_url, manifest } = await call(`/courses/${id}/launch/`);
  const fix = (v) =>
    typeof v === "string" ? (v.startsWith("asset:") ? base_url + v.slice(6) : v)
    : Array.isArray(v) ? v.map(fix)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))
    : v;
  const { slides, brand } = fix(manifest.content);
  return {
    meta: fix(manifest.meta),
    brand,
    slides: slides.map((s) => {
      const video = manifest.assets[`video:${s.id}`];
      const audio = manifest.assets[`audio:${s.id}`];
      return { ...s, ...(video && { video: base_url + video, vfile: "" }), ...(audio && { audioUrl: base_url + audio }) };
    }),
  };
}