// Loads from the backend. Items that exist only in this browser are uploaded once.
import { fetchQuestions, createQuestions, fetchTemplates, createTemplate } from "../../api";

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ } };

// a single shared promise, so a double mount never uploads twice
const once = (fn) => { let p = null; return () => p || (p = fn().finally(() => { p = null; })); };

/* the server gives new IDs: point the courses and editor decks to them */
function remapIds(ids) {
  const swap = (v) => ids[v] || v;
  const courses = read("content-studio-courses", null);
  if (Array.isArray(courses)) {
    write("content-studio-courses", courses.map((c) => (c.bankQuestions ? { ...c, bankQuestions: c.bankQuestions.map((q) => ({ ...q, id: swap(q.id) })) } : c)));
  }
  Object.keys(localStorage).filter((k) => k.startsWith("lernevo.edit.")).forEach((k) => {
    const deck = read(k, null);
    if (!deck || !Array.isArray(deck.slides)) return;
    write(k, {
      ...deck,
      slides: deck.slides.map((s) => (s.bankId ? { ...s, bankId: swap(s.bankId) } : s)),
      bankSeen: (deck.bankSeen || []).map(swap),
      bankGone: (deck.bankGone || []).map(swap),
    });
  });
}

export const syncQuestions = once(async () => {
  const server = await fetchQuestions();
  const cached = read("lernevo-question-bank", []);
  const localOnly = cached.filter((q) => String(q.id).startsWith("q-"));
  const ids = {}, failed = [];
  for (const q of localOnly) {
    try { const made = await createQuestions(q); ids[q.id] = made.id; server.push({ ...q, ...made }); }
    catch { failed.push(q); }
  }
  if (Object.keys(ids).length) remapIds(ids);
  // courseIds is kept only in the browser, so carry it over
  const list = server.map((q) => {
    const old = cached.find((c) => c.id === q.id);
    return old?.courseIds ? { ...q, courseIds: old.courseIds } : q;
  }).concat(failed);
  write("lernevo-question-bank", list);
  return { list, failed: failed.length };
});

export const syncTemplates = (key) => once(async () => {
  const server = await fetchTemplates();
  const localOnly = read(key, []).filter((t) => /^custom-\d{13}$/.test(t.id));
  const failed = [];
  for (const t of localOnly) {
    try { server.unshift(await createTemplate(t)); } catch { failed.push(t); }
  }
  const list = failed.concat(server);
  write(key, list);
  return { list, failed: failed.length };
});