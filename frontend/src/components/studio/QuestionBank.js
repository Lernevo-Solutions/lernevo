import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Download, Plus, Search, Trash2, Upload, X } from "lucide-react";
import "./QuestionBank.css";
import { createQuestions, updateQuestion, deleteQuestion, errorText } from "../../api";
import { syncQuestions } from "./studioSync";

const TYPES = ["Multiple Choice", "Multiple Answer", "True / False", "Short Answer", "Rearrange", "Matching Pairs", "Drag & Drop"];
const SEED = [
  { id: "q1", type: TYPES[0], marks: "0.5", category: "DATA PROTECTION", question: "Which of these is sensitive personal data?", options: ["A medical certificate", "A generic job description", "An office floor plan", "A public price list"], correct: [0] },
  { id: "q2", type: TYPES[1], marks: "2", category: "DATA PROTECTION", question: "Select every valid lawful basis.", options: ["Consent", "Contract", "Convenience", "Legal obligation"], correct: [0, 1, 3] },
  { id: "q3", type: TYPES[2], marks: "1", category: "DATA PROTECTION", question: "It is fine to use personal email for work documents if the file is small.", options: ["True", "False"], correct: [1] },
  { id: "q4", type: TYPES[3], marks: "2", category: "DATA PROTECTION", question: "What should you do first when you suspect a data breach?", answer: "Report it to the Data Protection team" },
  { id: "q5", type: TYPES[4], marks: "3", category: "DATA PROTECTION", question: "Put the breach response steps in the right order.", options: ["Report to the Data Protection team", "Contain the incident", "Assessment and notification decision", "Record what happened"], correct: [0, 1, 2, 3] },
  { id: "q6", type: TYPES[5], marks: "3", category: "DATA PROTECTION", question: "Match each term to its meaning.", pairs: [["Data minimisation", "Collect only what you need"], ["Storage limitation", "Delete when no longer needed"], ["Accuracy", "Keep records correct"]] },
  { id: "q7", type: "Drag & Drop", marks: "1", category: "DATA PROTECTION", question: "Drag the correct answer: which principle says you should collect only the data you need?", options: ["Data minimisation", "Storage limitation", "Accuracy", "Integrity"], correct: [0] },
];
const migrateType = (q) => q?.type === "Drag & Drop Order" ? { ...q, type: "Rearrange" } : q;
const readQuestions = () => { try { const saved = localStorage.getItem("lernevo-question-bank"); return saved ? JSON.parse(saved).map(migrateType) : SEED; } catch { return SEED; } };
const COURSE_STORAGE_KEY = "content-studio-courses";
const FALLBACK_COURSES = [
  { id: 1, title: "Data Protection Essentials" },
  { id: 2, title: "Product Knowledge: The Lernevo Pulse Suite" },
  { id: 4, title: "Phishing Awareness: Spot the Fake" },
  { id: 3, title: "New Joiner Onboarding" },
];
const readCourses = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(COURSE_STORAGE_KEY));
    return Array.isArray(stored) && stored.length ? stored.map((course) => Array.isArray(course.bankQuestions) ? { ...course, bankQuestions: course.bankQuestions.map(migrateType) } : course) : FALLBACK_COURSES;
  } catch { return FALLBACK_COURSES; }
};

// ===== Bulk upload: file reading and question extraction =====
// Bulk question import: reads TXT / PDF / DOCX / XLSX / CSV and turns it into question-bank items.

const ACCEPTED_FILES = ".txt,.text,.md,.pdf,.docx,.xlsx,.csv,.tsv";
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const TYPE_ALIASES = {
  multiplechoice: "Multiple Choice", mcq: "Multiple Choice", singlechoice: "Multiple Choice",
  multipleanswer: "Multiple Answer", multipleanswers: "Multiple Answer", multiselect: "Multiple Answer", msq: "Multiple Answer",
  truefalse: "True / False", tf: "True / False", trueorfalse: "True / False",
  shortanswer: "Short Answer", short: "Short Answer", fillintheblank: "Short Answer",
  rearrange: "Rearrange", order: "Rearrange", ordering: "Rearrange", sequence: "Rearrange",
  matchingpairs: "Matching Pairs", matching: "Matching Pairs", match: "Matching Pairs", matchthefollowing: "Matching Pairs",
  draganddrop: "Drag & Drop", dragdrop: "Drag & Drop",
};
const normalizeType = (value) => TYPE_ALIASES[String(value || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "")] || "";

const LETTERS = "ABCDEFGHIJ";
const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const PAIR_SPLIT = /\s*(?:->|=>|→|=|\|)\s*/;

const QUESTION_LINE = /^(?:(?:Q|Question)\s*\d*\s*[.):\-]|\d{1,4}\s*[.)])\s*(.*)$/i;
const OPTION_LINE = /^([*✓✔]\s*)?(?:\(([A-Ja-j])\)|([A-Ja-j])\s*[.)])\s*(.+)$/;
const BULLET_LINE = /^([*✓✔•\-])\s+(.+)$/;
const FIELD_LINE = /^(correct answers?|answers?|ans|key|type|marks?|points?|category|topic|explanation|description|hint)\s*[:\-–]\s*(.*)$/i;
const CORRECT_MARK = /\s*(?:\*|✓|✔|\(correct\)|\[correct\])\s*$/i;

function newDraft(text = "") {
  return { question: text, options: [], answerText: "", type: "", marks: "", category: "", explanation: "", description: "", extra: [] };
}

// "A) one   B) two   C) three" on a single line (common in PDFs) -> one option per line
function splitInlineOptions(line) {
  if (!/^\*?\s*\(?[Aa][.)]\s*\S/.test(line)) return [line];
  return line.split(/\s+(?=\*?\(?[B-Jb-j]\)\s*\S)/);
}

function addOption(draft, raw, marked) {
  let text = clean(raw);
  let isCorrect = marked;
  if (CORRECT_MARK.test(text)) { text = text.replace(CORRECT_MARK, ""); isCorrect = true; }
  if (text) draft.options.push({ text, correct: isCorrect });
}

function parseText(source) {
  const lines = String(source || "").replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n");
  const drafts = [];
  let draft = null;
  let last = "";
  let blank = false;
  const push = () => { if (draft && draft.question) drafts.push(draft); draft = null; last = ""; };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) { blank = true; continue; }
    for (const line of splitInlineOptions(trimmed)) {
      const field = line.match(FIELD_LINE);
      const option = line.match(OPTION_LINE);
      const questionStart = line.match(QUESTION_LINE);
      const bullet = line.match(BULLET_LINE);
      // a numbered line after a blank line, once items exist, starts the next question
      const nextQuestion = blank && Boolean(questionStart) && draft && draft.options.length > 0;
      const isPair = draft && draft.type === "Matching Pairs" && PAIR_SPLIT.test(line) && !field && !nextQuestion;
      const isOrderItem = draft && draft.type === "Rearrange" && /^\d{1,2}\s*[.)]/.test(line) && !nextQuestion;

      if (field && draft) {
        const key = field[1].toLowerCase();
        const value = clean(field[2]);
        if (/answer|ans|key/.test(key)) { draft.answerText = value; last = "answer"; }
        else if (key === "type") { draft.type = normalizeType(value); last = ""; }
        else if (/mark|point/.test(key)) { draft.marks = value; last = ""; }
        else if (/category|topic/.test(key)) { draft.category = value; last = ""; }
        else if (key === "explanation") { draft.explanation = value; last = "explanation"; }
        else { draft.description = value; last = ""; }
      } else if (isPair) {
        addOption(draft, line.replace(/^(?:\d{1,2}|[A-Ja-j])\s*[.)]\s*|^[•\-]\s+/, ""), false);
        last = "option";
      } else if (isOrderItem) {
        addOption(draft, line.replace(/^\d{1,2}\s*[.)]\s*/, ""), false);
        last = "option";
      } else if (questionStart) {
        push();
        draft = newDraft(clean(questionStart[1]));
        // allow "1." alone on a line with the text on the next one
        if (!draft.question) { draft.pending = true; draft.question = " "; }
        last = "question";
      } else if (option && draft) {
        addOption(draft, option[4], Boolean(option[1]));
        last = "option";
      } else if (bullet && draft) {
        addOption(draft, bullet[2], /[*✓✔]/.test(bullet[1]));
        last = "option";
      } else if (!draft || (blank && (last === "option" || last === "answer" || last === "explanation" || last === ""))) {
        // un-numbered question starting a new block
        push();
        draft = newDraft(line);
        last = "question";
      } else if (last === "question") {
        draft.question = clean(`${draft.question} ${line}`);
      } else if (last === "option" && draft.options.length) {
        const previous = draft.options[draft.options.length - 1];
        previous.text = clean(`${previous.text} ${line}`);
        if (CORRECT_MARK.test(previous.text)) { previous.text = previous.text.replace(CORRECT_MARK, ""); previous.correct = true; }
      } else if (last === "explanation") {
        draft.explanation = clean(`${draft.explanation} ${line}`);
      } else {
        draft.extra.push(line);
      }
      blank = false;
    }
  }
  push();
  return drafts.map(finalize);
}

// Resolve "B", "A, C", "True" or the option text itself into option indexes
function resolveAnswer(answerText, options) {
  const text = clean(answerText).replace(/[.]$/, "");
  if (!text) return [];
  const find = (token) => {
    const value = clean(token).toLowerCase();
    const byText = options.findIndex((option) => option.toLowerCase() === value);
    if (byText >= 0) return byText;
    const letter = value.match(/^(?:option\s*)?\(?([a-j])\)?[.)]?$/);
    if (letter) { const index = LETTERS.indexOf(letter[1].toUpperCase()); return index < options.length ? index : -1; }
    const prefixed = value.match(/^\(?([a-j])[.)]\s*(.+)$/);
    if (prefixed) return options.findIndex((option) => option.toLowerCase() === prefixed[2]);
    return -1;
  };
  const whole = find(text);
  if (whole >= 0) return [whole];
  let tokens = text.split(/\s*(?:,|;|\||&|\band\b)\s*/i).filter(Boolean);
  if (tokens.length === 1 && /^[a-j](\s+[a-j])+$/i.test(text)) tokens = text.split(/\s+/);
  const found = tokens.map(find);
  return found.some((index) => index < 0) ? [] : [...new Set(found)].sort((a, b) => a - b);
}

function finalize(draft) {
  const question = clean(draft.question);
  let options = draft.options.map((option) => option.text);
  let correct = draft.options.map((option, i) => (option.correct ? i : -1)).filter((i) => i >= 0);
  let type = draft.type;
  const answerText = clean(draft.answerText);
  const isTF = (list) => list.length === 2 && list.map((item) => item.toLowerCase()).sort().join() === "false,true";

  if (!type) {
    if (!options.length) type = /^(true|false)\.?$/i.test(answerText) ? "True / False" : "Short Answer";
    else if (isTF(options)) type = "True / False";
    else if (options.every((item) => /(->|=>|→)/.test(item))) type = "Matching Pairs";
    else type = (correct.length || resolveAnswer(answerText, options).length) > 1 ? "Multiple Answer" : "Multiple Choice";
  }
  if (type === "True / False") {
    if (isTF(options)) correct = correct.map((i) => (options[i].toLowerCase() === "true" ? 0 : 1));
    else correct = [];
    options = ["True", "False"];
  }
  if (!correct.length && !["Short Answer", "Matching Pairs", "Rearrange"].includes(type)) correct = resolveAnswer(answerText, options);

  const marks = parseFloat(draft.marks);
  const item = {
    type, question, marks: String(Number.isFinite(marks) && marks >= 0 ? marks : 1),
    category: clean(draft.category).toUpperCase(),
    description: clean(draft.description), explanation: clean(draft.explanation),
  };
  let error = "";
  if (!question) error = "Question text is missing.";
  if (type === "Short Answer") {
    item.answer = answerText;
    if (!answerText) error = error || "No answer found.";
  } else if (type === "Matching Pairs") {
    item.pairs = options.map((option) => { const parts = option.split(PAIR_SPLIT); return [clean(parts[0]), clean(parts.slice(1).join(" "))]; }).filter(([a, b]) => a && b);
    if (!item.pairs.length || item.pairs.length !== options.length) error = error || "Write each pair as: Term -> Meaning.";
  } else if (type === "Rearrange") {
    // An answer such as "C, A, B" gives the right order; otherwise the listed order is the right one
    if (answerText) {
      const order = answerText.split(/\s*(?:,|;|>|-)\s*/).map((token) => LETTERS.indexOf(token.toUpperCase()));
      if (order.length === options.length && new Set(order).size === order.length && order.every((i) => i >= 0 && i < options.length)) options = order.map((i) => options[i]);
      else error = error || "Order answer does not match the items.";
    }
    item.options = options; item.correct = options.map((_, i) => i);
    if (options.length < 2) error = error || "Add at least two items.";
  } else {
    item.options = options; item.correct = correct;
    if (options.length < 2) error = error || "Add at least two options.";
    else if (!correct.length) error = error || "Correct answer not found.";
    else if (type !== "Multiple Answer" && correct.length > 1) error = error || "This type allows only one correct answer.";
  }
  if (draft.extra.length) error = error || `Unrecognised text: "${draft.extra[0].slice(0, 60)}"`;
  return { item, error };
}

// ---------- Spreadsheet (XLSX / CSV) ----------

function parseDelimited(text, delimiter) {
  const source = text.replace(/^\uFEFF/, "");
  const sep = delimiter || (source.split("\n")[0].includes("\t") ? "\t" : ",");
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === sep) { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

function parseRows(rows) {
  const keyOf = (value) => clean(value).toLowerCase().replace(/[^a-z0-9]/g, "");
  const headerIndex = rows.findIndex((row) => row.some((cell) => ["question", "questiontitle", "questiontext"].includes(keyOf(cell))));
  if (headerIndex < 0) throw new Error('No "Question" column found. Please use the template headings.');
  const header = rows[headerIndex].map(keyOf);
  const column = (...names) => header.findIndex((name) => names.includes(name));
  const cols = {
    question: column("question", "questiontitle", "questiontext"),
    type: column("type", "questiontype"),
    answer: column("answer", "answers", "correctanswer", "correctanswers", "correct"),
    marks: column("marks", "mark", "points"),
    category: column("category", "topic"),
    explanation: column("explanation"),
    description: column("description", "hint"),
  };
  const optionCols = header.map((name, i) => (/^(option|choice|item|pair)([a-j]|\d{1,2})$|^[a-j]$/.test(name) ? i : -1)).filter((i) => i >= 0);
  return rows.slice(headerIndex + 1)
    .filter((row) => row.some((cell) => clean(cell)))
    .map((row) => {
      const get = (i) => (i >= 0 ? clean(row[i]) : "");
      const draft = newDraft(get(cols.question));
      draft.type = normalizeType(get(cols.type));
      draft.answerText = get(cols.answer);
      draft.marks = get(cols.marks);
      draft.category = get(cols.category);
      draft.explanation = get(cols.explanation);
      draft.description = get(cols.description);
      optionCols.forEach((i) => addOption(draft, get(i), false));
      return finalize(draft);
    });
}

// ---------- File readers (heavy libraries are loaded only when needed) ----------

async function readPdf(file) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf");
  await import("pdfjs-dist/legacy/build/pdf.worker.entry");
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const output = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    let line = "", lastY = null, lastHeight = 0, lastEnd = 0;
    for (const part of content.items) {
      if (!part.str) continue;
      const x = part.transform[4], y = part.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        output.push(line);
        if (Math.abs(lastY - y) > (lastHeight || 10) * 1.8) output.push("");
        line = "";
      } else if (line && x - lastEnd > 1.5 && !/\s$/.test(line)) line += " ";
      line += part.str;
      lastY = y; lastHeight = part.height || lastHeight; lastEnd = x + part.width;
    }
    output.push(line);
  }
  const text = output.join("\n");
  if (!text.trim()) throw new Error("No text found. This looks like a scanned / image PDF, which cannot be read.");
  return text;
}

async function readDocx(file) {
  const mammoth = await import("mammoth");
  const api = mammoth.default || mammoth;
  const { value } = await api.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = new DOMParser().parseFromString(value, "text/html");
  // Word auto-numbering is not part of the text, so rebuild it from the list structure
  const lines = [];
  const walk = (node, depth) => {
    Array.from(node.children).forEach((child) => {
      const tag = child.tagName;
      if (tag === "OL" || tag === "UL") walk(child, depth + 1);
      else if (tag === "LI") {
        const own = Array.from(child.childNodes).filter((n) => !["OL", "UL"].includes(n.nodeName)).map((n) => n.textContent).join("").trim();
        const hasChildList = Array.from(child.children).some((n) => ["OL", "UL"].includes(n.tagName));
        if (own) {
          const alreadyLabelled = QUESTION_LINE.test(own) || OPTION_LINE.test(own) || FIELD_LINE.test(own);
          if (alreadyLabelled) lines.push(own);
          else lines.push(depth > 1 ? `- ${own}` : hasChildList || /\?$/.test(own) ? `Q: ${own}` : `- ${own}`);
        }
        walk(child, depth);
      } else if (tag === "TABLE") {
        child.querySelectorAll("tr").forEach((tr) => lines.push(Array.from(tr.children).map((td) => td.textContent.trim()).join(" ")));
      } else {
        child.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
        lines.push(child.textContent.trim() || "");
      }
    });
  };
  walk(doc.body, 0);
  return lines.join("\n");
}

async function readPlain(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Notepad can save as UTF-16 ("Unicode")
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes);
}

async function readXlsx(file) {
  const excel = await import("exceljs");
  const ExcelJS = excel.default || excel;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const cellText = (value) => {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value !== "object") return String(value);
    if (value.richText) return value.richText.map((part) => part.text).join("");
    if ("result" in value) return cellText(value.result);
    return cellText(value.text);
  };
  const rows = [];
  workbook.worksheets[0]?.eachRow((row) => rows.push(Array.from({ length: row.cellCount }, (_, i) => cellText(row.getCell(i + 1).value))));
  return rows;
}

async function extractQuestions(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error("File is larger than 10 MB.");
  const extension = file.name.split(".").pop().toLowerCase();
  if (extension === "xlsx") {
    return parseRows(await readXlsx(file));
  }
  if (extension === "csv" || extension === "tsv") return parseRows(parseDelimited(await readPlain(file), extension === "tsv" ? "\t" : ","));
  if (extension === "pdf") return parseText(await readPdf(file));
  if (extension === "docx") return parseText(await readDocx(file));
  if (["txt", "text", "md"].includes(extension)) return parseText(await readPlain(file));
  if (extension === "xls" || extension === "doc") throw new Error(`Old .${extension} files are not supported. Save as .${extension}x and upload again.`);
  throw new Error("Unsupported file type.");
}

// ---------- Templates ----------

const TEXT_TEMPLATE = `1. Which of these is sensitive personal data?
A) A medical certificate *
B) A generic job description
C) An office floor plan
D) A public price list
Marks: 1
Category: Data Protection

2. Select every valid lawful basis.
A) Consent
B) Contract
C) Convenience
D) Legal obligation
Answer: A, B, D
Marks: 2

3. It is fine to use personal email for work documents.
Answer: False

4. What should you do first when you suspect a data breach?
Answer: Report it to the Data Protection team

5. Put the breach response steps in the right order.
Type: Rearrange
A) Report the incident
B) Contain the incident
C) Assess and decide on notification
D) Record what happened

6. Match each term to its meaning.
Type: Matching Pairs
Data minimisation -> Collect only what you need
Storage limitation -> Delete when no longer needed

7. Which principle says you should collect only the data you need?
Type: Drag & Drop
A) Data minimisation *
B) Storage limitation
C) Accuracy
`;

const CSV_TEMPLATE = `\uFEFFType,Question,Option A,Option B,Option C,Option D,Answer,Marks,Category,Explanation
Multiple Choice,Which of these is sensitive personal data?,A medical certificate,A job description,A floor plan,A price list,A,1,Data Protection,
Multiple Answer,Select every valid lawful basis.,Consent,Contract,Convenience,Legal obligation,"A,B,D",2,Data Protection,
True / False,It is fine to use personal email for work documents.,,,,,False,1,Data Protection,
Short Answer,What should you do first when you suspect a breach?,,,,,Report it,2,Data Protection,
Rearrange,Put the steps in order.,Report,Contain,Assess,Record,,3,Data Protection,
Matching Pairs,Match each term to its meaning.,Accuracy -> Keep records correct,Storage limitation -> Delete when not needed,,,,2,Data Protection,
Drag & Drop,Which principle limits data collection?,Data minimisation,Accuracy,Integrity,,A,1,Data Protection,
`;

// ===== Bulk upload: modal =====
const keyOf = (text) => String(text || "").toLowerCase().replace(/\s+/g, " ").trim();

const download = (name, content, mime) => {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function answerSummary(item) {
  if (item.type === "Short Answer") return item.answer;
  if (item.type === "Matching Pairs") return (item.pairs || []).map(([a, b]) => `${a} → ${b}`).join("; ");
  if (item.type === "Rearrange") return (item.options || []).join(" → ");
  return (item.correct || []).map((i) => item.options[i]).join(", ");
}

function BulkUpload({ existing, onClose, onImport }) {
  const [rows, setRows] = useState([]);
  const [pasted, setPasted] = useState("");
  const [category, setCategory] = useState("DATA PROTECTION");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [dragging, setDragging] = useState(false);

  const toRows = (results, source) => {
    const seen = new Set(existing.map((q) => keyOf(q.question)));
    return results.map(({ item, error }, index) => {
      const duplicate = seen.has(keyOf(item.question));
      seen.add(keyOf(item.question));
      return { key: `${Date.now()}-${source}-${index}`, item, error, duplicate, source, selected: !error && !duplicate };
    });
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || busy) return;
    setBusy(true);
    setErrors([]);
    const found = [], failed = [];
    for (const file of files) {
      try {
        const results = await extractQuestions(file);
        if (!results.length) failed.push(`${file.name}: no questions found.`);
        found.push(...results);
      } catch (error) {
        failed.push(`${file.name}: ${error.message || "could not be read."}`);
      }
    }
    setRows(toRows(found, "file"));
    setErrors(failed);
    setBusy(false);
  };

  const readPasted = () => {
    const results = parseText(pasted);
    setRows(toRows(results, "paste"));
    setErrors(results.length ? [] : ["No questions found in the pasted text."]);
  };

  const selected = rows.filter((row) => row.selected);
  const problems = rows.filter((row) => row.error).length;

  const importSelected = () => {
    const stamp = Date.now();
    const fallback = category.trim().toUpperCase() || "GENERAL";
    onImport(selected.map(({ item }, index) => ({
      ...item,
      id: `q-${stamp}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      category: item.category || fallback,
      branching: { correct: "Continue to next slide", incorrect: "Continue to next slide" },
      mandatory: true,
    })));
  };

  return <div className="qb-modal qb-edit-modal" role="dialog" aria-modal="true" aria-labelledby="qb-bulk-title">
    <header className="qb-modal-header"><h2 id="qb-bulk-title">Bulk upload questions</h2><button className="qb-icon" type="button" aria-label="Close" onClick={onClose}><X size={19}/></button></header>
    <div className="qb-edit-body">
      {!rows.length ? <>
        <label className={`qb-drop ${dragging ? "is-over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}>
          <Upload size={26}/>
          <strong>{busy ? "Reading files..." : "Drop files here or click to choose"}</strong>
          <span>Notepad (.txt), PDF, Word (.docx), Excel (.xlsx), CSV · up to 10 MB each</span>
          <input type="file" multiple accept={ACCEPTED_FILES} disabled={busy} onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <div className="qb-templates">
          <button className="qb-secondary" type="button" onClick={() => download("question-template.txt", TEXT_TEMPLATE, "text/plain")}><Download size={16}/>Text template</button>
          <button className="qb-secondary" type="button" onClick={() => download("question-template.csv", CSV_TEMPLATE, "text/csv")}><Download size={16}/>Excel (CSV) template</button>
        </div>
        <section className="qb-edit-section">
          <h3>Or paste questions</h3>
          <textarea rows="7" aria-label="Paste questions" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={"1. Question text?\nA) First option\nB) Second option *\n\n2. Another question?\nAnswer: True"} />
          <p className="qb-edit-help">Mark the correct option with * or add a line like "Answer: B".</p>
          <button className="qb-add-option" type="button" disabled={!pasted.trim() || busy} onClick={readPasted}>Extract questions</button>
        </section>
      </> : <>
        <div className="qb-import-summary">
          <span><strong>{rows.length}</strong> found · <strong>{selected.length}</strong> selected{problems > 0 && <> · <strong>{problems}</strong> need fixing</>}</span>
          <button className="qb-text-button" type="button" onClick={() => { setRows([]); setErrors([]); }}>Upload another</button>
        </div>
        <label className="qb-course-label qb-import-category">Category (for questions without one)<input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
        <ul className="qb-import-list">{rows.map((row, index) => <li key={row.key} className={row.error ? "has-error" : ""}>
          <label>
            <input type="checkbox" checked={row.selected} disabled={Boolean(row.error)} onChange={(e) => setRows((old) => old.map((r) => r.key === row.key ? { ...r, selected: e.target.checked } : r))} />
            <span>
              <strong>{index + 1}. {row.item.question || "(no question text)"}</strong>
              <small>{row.item.type} · {row.item.marks} {Number(row.item.marks) === 1 ? "mark" : "marks"}</small>
              {!row.error && <small className="qb-import-answer">Answer: {answerSummary(row.item)}</small>}
              {row.error && <small className="qb-form-error">{row.error}</small>}
              {row.duplicate && <small className="qb-import-dup">Same question already exists. Tick to add anyway.</small>}
            </span>
          </label>
        </li>)}</ul>
      </>}
      {errors.map((message) => <p className="qb-form-error" role="alert" key={message}>{message}</p>)}
    </div>
    <footer className="qb-modal-footer"><button className="qb-secondary" type="button" onClick={onClose}>Cancel</button><button className="qb-primary" type="button" disabled={!selected.length} onClick={importSelected}>Import {selected.length || ""} {selected.length === 1 ? "question" : "questions"}</button></footer>
  </div>;
}

// ===== Question bank =====
function QuestionForm({ initial, onClose, onSave }) {
  const [type, setType] = useState(initial?.type || TYPES[0]);
  const [question, setQuestion] = useState(initial?.question || "");
  const [marks, setMarks] = useState(initial?.marks || "1");
  const [category, setCategory] = useState(initial?.category || "DATA PROTECTION");
  const [options, setOptions] = useState(initial?.options || ["", "", "", ""]);
  const [answer, setAnswer] = useState(initial?.answer || "");
  const [correct, setCorrect] = useState(initial?.correct || []);
  const [pairs, setPairs] = useState(initial?.pairs || [["", ""], ["", ""], ["", ""]]);
  const [description, setDescription] = useState(initial?.description || "");
  const [explanation, setExplanation] = useState(initial?.explanation || "");
  const [correctBranch, setCorrectBranch] = useState(initial?.branching?.correct || "Continue to next slide");
  const [incorrectBranch, setIncorrectBranch] = useState(initial?.branching?.incorrect || "Continue to next slide");
  const [mandatory, setMandatory] = useState(initial?.mandatory ?? true);
  const [formError, setFormError] = useState("");
  const [draggedOption, setDraggedOption] = useState(null);
  const [zoneOver, setZoneOver] = useState(false);
  const [defaultMark] = useState(() => { const n = initial?.correct?.length; const m = Number(initial?.marks); return initial?.type === "Multiple Answer" && n && m > 0 ? Math.round(m / n * 100) / 100 : 0.5; });
  const [optionMarks, setOptionMarks] = useState(Array.isArray(initial?.optionMarks) ? initial.optionMarks.map(String) : []);
  const partialOn = type === "Multiple Answer";
  const markOf = (i) => Number(optionMarks[i] ?? defaultMark) || 0;
  const partialTotal = Math.round(correct.reduce((sum, i) => sum + markOf(i), 0) * 100) / 100;
  const changeOption = (i, value) => setOptions((old) => old.map((item, index) => index === i ? value : item));
  const toggleCorrect = (i, checked) => {
    setFormError("");
    setCorrect((old) => type !== "Multiple Answer" ? (checked ? [i] : []) : checked ? [...old, i] : old.filter((n) => n !== i));
  };
  const deleteOption = (i) => {
    setOptions((old) => old.filter((_, index) => index !== i));
    setCorrect((old) => old.filter((index) => index !== i).map((index) => index > i ? index - 1 : index));
    setOptionMarks((old) => old.filter((_, index) => index !== i));
  };
  const reorderOption = (from, to) => setOptions((old) => {
    if (from === to || from < 0 || to < 0 || from >= old.length || to >= old.length) return old;
    const updated = [...old];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);
    return updated;
  });
  const changeType = (nextType) => {
    setFormError("");
    if (nextType === "True / False") {
      setOptions(["True", "False"]);
      if (type !== "True / False") setCorrect([]);
    } else if (type === "True / False") {
      setCorrect([]);
    }
    if (nextType === "Short Answer" && type !== "Short Answer") {
      const selectedText = options.filter((_, index) => correct.includes(index)).join(", ");
      if (selectedText) setAnswer(selectedText);
    }
    if (type === "Rearrange" && nextType !== "Rearrange") setCorrect([]);
    if ((nextType === "Multiple Choice" || nextType === "Drag & Drop") && type === "Multiple Answer") setCorrect((old) => old.slice(0, 1));
    if (nextType === "Multiple Answer" && (type === "Multiple Choice" || type === "Drag & Drop")) setCorrect((old) => old.slice(0, 1));
    setType(nextType);
  };
  const submit = (event) => {
    event.preventDefault();
    const cleanOptions = options.map((item) => item.trim()).filter(Boolean);
    const cleanPairs = pairs.map(([left, right]) => [left.trim(), right.trim()]).filter(([left, right]) => left && right);
    const savedOptionMarks = partialOn ? options.map((item, index) => item.trim() ? (correct.includes(index) ? markOf(index) : 0) : null).filter((value) => value !== null) : undefined;
    const savedOptions = type === "Short Answer" || type === "Matching Pairs" ? undefined : cleanOptions;
    const savedCorrect = type === "Rearrange" ? cleanOptions.map((_, i) => i) : correct.map((index) => options.slice(0, index + 1).filter((option) => option.trim()).length - 1).filter((index) => index >= 0 && index < cleanOptions.length);
    if (["Multiple Choice", "Multiple Answer", "True / False", "Drag & Drop"].includes(type) && savedCorrect.length === 0) {
      setFormError("Select at least one correct answer before saving.");
      return;
    }
    if (partialOn && partialTotal <= 0) {
      setFormError("Give marks to each correct answer before saving.");
      return;
    }
    if (type === "Rearrange" && cleanOptions.length === 0) {
      setFormError("Add at least one item to set the order.");
      return;
    }
    if (type === "Matching Pairs" && cleanPairs.length === 0) {
      setFormError("Add at least one complete matching pair before saving.");
      return;
    }
    setFormError("");
    onSave({ ...(initial || {}), id: initial?.id || `q-${Date.now()}`, type, question: question.trim(), marks: partialOn ? String(partialTotal) : marks, optionMarks: savedOptionMarks, category: category.trim().toUpperCase(), description: description.trim(), explanation: explanation.trim(), branching: { correct: correctBranch, incorrect: incorrectBranch }, mandatory, ...(type === "Short Answer" ? { answer } : type === "Matching Pairs" ? { pairs: cleanPairs } : { options: savedOptions, correct: type === "Rearrange" ? cleanOptions.map((_, i) => i) : savedCorrect }) });
  };
  const branches = ["Continue to next slide", "Go to previous slide", "End course"];
  return <form className="qb-modal qb-edit-modal" role="dialog" aria-modal="true" aria-labelledby="qb-edit-modal-title" onSubmit={submit}>
    <header className="qb-modal-header"><h2 id="qb-edit-modal-title">{initial ? "Edit bank question" : "New question"}</h2><button className="qb-icon" type="button" aria-label="Close" onClick={onClose}><X size={19}/></button></header>
    <div className="qb-edit-body">
      <section className="qb-edit-section"><h3>Question</h3><div className="qb-edit-type-row"><label>Question type<select value={type} onChange={(e) => changeType(e.target.value)}>{TYPES.map((item) => <option key={item}>{item}</option>)}</select></label><label>Marks<input type="number" min="0" step="0.5" value={partialOn ? partialTotal : marks} readOnly={partialOn} title={partialOn ? "Total of the marks given to each correct answer" : undefined} onChange={(e) => setMarks(e.target.value)} /></label></div><label>Question title<textarea required value={question} onChange={(e) => setQuestion(e.target.value)} rows="2" /></label><label>Description (optional)<input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="A helpful hint for the learner" /></label><label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} /></label></section>
      {type !== "Short Answer" && <section className="qb-edit-section">
        <h3>{type === "True / False" ? "True or False" : type === "Matching Pairs" ? "Matching pairs" : type === "Rearrange" ? "Items to rearrange" : type === "Drag & Drop" ? "Draggable options" : "Answer options"}</h3>
        
        {type === "Multiple Choice" && <button className="qb-multi-marks-btn" type="button" onClick={() => changeType("Multiple Answer")}>Need 2 or more correct answers with separate marks (0.5 + 0.5)? Click here</button>}
        <p className="qb-edit-help">{type === "Multiple Choice" ? "Click the circle to mark the correct answer." : type === "Multiple Answer" ? "Tick every correct answer, then set the marks for each one (e.g. 0.5 + 0.5). Total marks add up automatically." : type === "Drag & Drop" ? "Add the draggable options, then drag the correct one into the answer box." : type === "Rearrange" ? "List the items in the correct order — learners rearrange them into place." : type === "Matching Pairs" ? "Learners match each left item to the right one." : "Choose whether the statement is true or false."}</p>
        {type === "Matching Pairs" ? <div className="qb-edit-options">{pairs.map(([left, right], i) => <div className="qb-option-edit qb-pair-edit" key={i}>
          <input aria-label={`Term ${i + 1}`} value={left} onChange={(e) => setPairs((old) => old.map((pair, index) => index === i ? [e.target.value, pair[1]] : pair))} placeholder="Term" />
          <input aria-label={`Meaning ${i + 1}`} value={right} onChange={(e) => setPairs((old) => old.map((pair, index) => index === i ? [pair[0], e.target.value] : pair))} placeholder="Meaning" />
          <button className="qb-delete" type="button" aria-label={`Delete pair ${i + 1}`} onClick={() => setPairs((old) => old.filter((_, index) => index !== i))}><Trash2 size={16}/></button>
        </div>)}</div> : type === "Rearrange" ? <div className="qb-edit-options qb-order-list-edit">{options.map((item, i) => <div className={`qb-order-edit-row ${draggedOption === i ? "is-dragging" : ""}`} key={i} draggable onDragStart={() => setDraggedOption(i)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (draggedOption !== null) reorderOption(draggedOption, i); setDraggedOption(null); }} onDragEnd={() => setDraggedOption(null)}>
          <span className="qb-order-number">{i + 1}</span>
          <input aria-label={`Ordered item ${i + 1}`} value={item} onChange={(e) => changeOption(i, e.target.value)} placeholder={`Item ${i + 1}`} />
          <button className="qb-delete" type="button" aria-label={`Delete item ${i + 1}`} onClick={() => deleteOption(i)}><Trash2 size={16}/></button>
        </div>)}</div> : type === "Drag & Drop" ? <div className="qb-edit-options qb-dnd-edit">
          <div className={`qb-dnd-zone qb-dnd-zone-edit ${zoneOver ? "is-over" : ""} ${correct.length ? "is-set" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setZoneOver(true); }} onDragLeave={() => setZoneOver(false)}
            onDrop={(e) => { e.preventDefault(); setZoneOver(false); if (draggedOption !== null) { setFormError(""); setCorrect([draggedOption]); } setDraggedOption(null); }}>
            {correct.length ? <><span>{options[correct[0]] || "(empty option)"} ✓</span><button className="qb-text-button" type="button" onClick={() => setCorrect([])}>Clear</button></> : "Drag the correct answer here"}
          </div>
          {options.map((item, i) => <div className={`qb-dnd-edit-row ${draggedOption === i ? "is-dragging" : ""} ${correct.includes(i) ? "is-correct" : ""}`} key={i} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); setDraggedOption(i); }} onDragEnd={() => { setDraggedOption(null); setZoneOver(false); }}>
            <span className="qb-dnd-grip" aria-hidden="true">⋮⋮</span>
            <input aria-label={`Draggable option ${i + 1}`} value={item} onChange={(e) => changeOption(i, e.target.value)} placeholder={`Option ${i + 1}`} />
            <button className="qb-delete" type="button" aria-label={`Delete option ${i + 1}`} onClick={() => deleteOption(i)}><Trash2 size={16}/></button>
          </div>)}
        </div> : <div className={`qb-edit-options ${type === "True / False" ? "qb-true-false-options" : ""}`}>{options.map((item, i) => <div className="qb-option-edit" key={i}>
          <input aria-label={`Correct answer ${i + 1}`} type={type === "Multiple Answer" ? "checkbox" : "radio"} name="correct" checked={correct.includes(i)} onChange={(e) => toggleCorrect(i, e.target.checked)} />
          {type === "True / False" ? <span className="qb-tf-label">{item}</span> : <input value={item} onChange={(e) => changeOption(i, e.target.value)} placeholder={`Option ${i + 1}`} />}
          {partialOn && correct.includes(i) && <input className="qb-option-marks" aria-label={`Marks for option ${i + 1}`} type="number" min="0" step="0.5" value={optionMarks[i] ?? defaultMark} onChange={(e) => setOptionMarks((old) => { const next = [...old]; next[i] = e.target.value; return next; })} />}
          {type !== "True / False" && <button className="qb-delete" type="button" aria-label={`Delete option ${i + 1}`} onClick={() => deleteOption(i)}><Trash2 size={16}/></button>}
        </div>)}</div>}
        {type !== "True / False" && <button className="qb-add-option" type="button" onClick={() => type === "Matching Pairs" ? setPairs((old) => [...old, ["", ""]]) : setOptions((old) => [...old, ""])}><Plus size={16}/>{type === "Matching Pairs" ? "Add pair" : type === "Rearrange" ? "Add item" : "Add option"}</button>}
        {formError && <p className="qb-form-error" role="alert">{formError}</p>}
      </section>}
      {type === "Short Answer" && <section className="qb-edit-section"><h3>Expected answer</h3><label>Accepted answer<input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Enter the expected answer" /></label></section>}
      <section className="qb-edit-section"><h3>Explanation</h3><p className="qb-edit-help">Shown in the answer review after the quiz.</p><textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows="3" /></section>
      <section className="qb-edit-section"><h3>Branching (optional)</h3><p className="qb-edit-help">Send learners to a different slide based on their answer.</p><div className="qb-edit-type-row"><label>If correct, go to<select value={correctBranch} onChange={(e) => setCorrectBranch(e.target.value)}>{branches.map((item) => <option key={item}>{item}</option>)}</select></label><label>If incorrect, go to<select value={incorrectBranch} onChange={(e) => setIncorrectBranch(e.target.value)}>{branches.map((item) => <option key={item}>{item}</option>)}</select></label></div><label className="qb-mandatory"><span><strong>Mandatory answer</strong><small>Learner cannot continue without answering.</small></span><input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} /></label></section>
    </div>
    <footer className="qb-modal-footer"><button className="qb-secondary" type="button" onClick={onClose}>Cancel</button><button className="qb-primary" type="submit">Save question</button></footer>
  </form>;
}

function DragDropPreview({ item }) {
  const [dropped, setDropped] = useState(null);
  const [over, setOver] = useState(false);
  const options = item.options || [];
  const drop = (index) => { setDropped(index); setOver(false); };
  const state = dropped === null ? "" : item.correct?.includes(dropped) ? "is-right" : "is-wrong";
  return <div className="qb-dnd-preview">
    <div className={`qb-dnd-zone ${over ? "is-over" : ""} ${state}`} style={over ? { borderColor: "#2563eb" } : state === "is-right" ? { borderColor: "#16a34a", background: "#f0fdf4" } : state === "is-wrong" ? { borderColor: "#dc2626", background: "#fef2f2" } : undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); const n = Number(e.dataTransfer.getData("text/plain")); if (!Number.isNaN(n)) drop(n); }}
      onClick={() => dropped !== null && setDropped(null)}>
      {dropped === null ? "Drop the correct answer here" : `${options[dropped]} ${state === "is-right" ? "✓" : "✗ (click to try again)"}`}
    </div>
    <div className="qb-dnd-chips">{options.map((option, i) => <span key={`${option}-${i}`} draggable className={`qb-dnd-chip ${item.correct?.includes(i) ? "is-correct" : ""}`} style={{ cursor: "grab" }} onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; }} onClick={() => drop(i)}>{option}</span>)}</div>
  </div>;
}

function QuestionContent({ item }) {
  if (item.type === "Short Answer") return <div className="qb-answer-placeholder"><i /> <span>{item.answer || "Expected answer"}</span></div>;
  if (item.type === "Matching Pairs") return <ul className="qb-content-list">{(item.pairs || []).map(([left, right]) => <li key={`${left}-${right}`}><i className="qb-dot" />{left} <span className="qb-match-arrow">→</span> {right}</li>)}</ul>;
  if (item.type === "Drag & Drop") return <DragDropPreview item={item} />;
  return <ul className={`qb-content-list ${item.type === "Rearrange" ? "qb-order-list" : ""}`}>{(item.options || []).map((option, i) => <li key={`${option}-${i}`}><i className={`qb-dot ${item.correct?.includes(i) ? "is-correct" : ""}`} />{option}{item.optionMarks && item.correct?.includes(i) && <span className="qb-opt-marks-tag">+{item.optionMarks[i]}</span>}</li>)}</ul>;
}

export default function QuestionBank() {
  const [questions, setQuestions] = useState(readQuestions);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All types");
  const [editing, setEditing] = useState(null);
  const [addToCourse, setAddToCourse] = useState(null);
  const [courses, setCourses] = useState(readCourses);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [notice, setNotice] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  useEffect(() => {
    syncQuestions()
      .then(({ list, failed }) => {
        setQuestions(list);
        setCourses(readCourses());
        if (failed) setNotice(`${failed} question(s) could not be uploaded. They are still in this browser.`);
      })
      .catch((e) => setNotice(`Could not load from server: ${errorText(e)}`));
  }, []);
  const save = async (draft) => {
    let next;
    try {
      const saved = editing ? await updateQuestion(draft.id, draft) : await createQuestions(draft);
      next = { ...draft, ...saved };
    } catch (e) {
      window.alert(`Question was not saved: ${errorText(e)}`);
      return;
    }
    const updated = editing ? questions.map((q) => q.id === next.id ? next : q) : [...questions, next];
    setQuestions(updated);
    try {
      localStorage.setItem("lernevo-question-bank", JSON.stringify(updated));
      if (editing) {
        const storedCourses = JSON.parse(localStorage.getItem(COURSE_STORAGE_KEY) || "null");
        if (Array.isArray(storedCourses)) {
          const updatedCourses = storedCourses.map((course) => ({ ...course, bankQuestions: (course.bankQuestions || []).map((question) => question.id === next.id ? { ...question, ...next } : question) }));
          localStorage.setItem(COURSE_STORAGE_KEY, JSON.stringify(updatedCourses));
          setCourses(updatedCourses);
        }
      }
    } catch { /* Keep the edited question available for this session if storage is unavailable. */ }
    setEditing(null);
  };
  const importMany = async (drafts) => {
    let items;
    try {
      items = await createQuestions(drafts);
    } catch (e) {
      window.alert(`Import failed, nothing was saved: ${errorText(e)}`);
      return;
    }
    const updated = [...questions, ...items];
    setQuestions(updated);
    let stored = true;
    try { localStorage.setItem("lernevo-question-bank", JSON.stringify(updated)); } catch { stored = false; }
    setBulkOpen(false);
    setFilter("All types");
    setQuery("");
    const count = `${items.length} ${items.length === 1 ? "question" : "questions"}`;
    setNotice(stored ? `Imported ${count}.` : `Imported ${count} for this session only. Browser storage is full or unavailable.`);
    window.setTimeout(() => setNotice(""), 3500);
  };
  const filtered = useMemo(() => questions.filter((item) => (filter === "All types" || item.type === filter) && `${item.question} ${item.category} ${item.type}`.toLowerCase().includes(query.toLowerCase())), [questions, filter, query]);
  const remove = async (item) => { if (!window.confirm("Delete this question from your bank?")) return; if (!String(item.id).startsWith("q")) { try { await deleteQuestion(item.id); } catch (e) { window.alert(`Not deleted: ${errorText(e)}`); return; } } const updated = questions.filter((q) => q.id !== item.id); setQuestions(updated); localStorage.setItem("lernevo-question-bank", JSON.stringify(updated)); };
  const openCourseModal = (item) => {
    const availableCourses = readCourses();
    setCourses(availableCourses);
    setSelectedCourseId(String(availableCourses[0]?.id ?? ""));
    setAddToCourse(item);
  };
  const add = (event) => {
    event.preventDefault();
    if (!addToCourse) return;
    const selectedCourse = courses.find((course) => String(course.id) === selectedCourseId);
    if (!selectedCourse) return;
    const courseBank = Array.isArray(selectedCourse.bankQuestions) ? selectedCourse.bankQuestions : [];
    // "already added" only counts while the question is still a slide in that course's editor
    let inEditor = true;
    try {
      const deckKey = `lernevo.edit.${selectedCourse.id}`;
      const deck = JSON.parse(localStorage.getItem(deckKey));
      if (deck && !Array.isArray(deck) && Array.isArray(deck.slides)) {
        inEditor = deck.slides.some((slide) => slide.bankId === addToCourse.id);
        if (!inEditor) localStorage.setItem(deckKey, JSON.stringify({ ...deck, bankSeen: (deck.bankSeen || []).filter((i) => i !== addToCourse.id), bankGone: (deck.bankGone || []).filter((i) => i !== addToCourse.id) }));
      }
    } catch { /* ignore */ }
    const alreadyAdded = courseBank.some((item) => item.id === addToCourse.id) && inEditor;
    const updatedCourse = { ...selectedCourse, bankQuestions: courseBank.some((item) => item.id === addToCourse.id) ? courseBank : [...courseBank, { ...addToCourse }] };
    const updatedCourses = courses.map((course) => String(course.id) === selectedCourseId ? updatedCourse : course);
    const updatedQuestion = { ...addToCourse, courseIds: [...new Set([...(addToCourse.courseIds || []).map(String), selectedCourseId])] };
    const updatedQuestions = questions.map((item) => item.id === addToCourse.id ? updatedQuestion : item);
    setCourses(updatedCourses);
    setQuestions(updatedQuestions);
    try {
      localStorage.setItem(COURSE_STORAGE_KEY, JSON.stringify(updatedCourses));
      localStorage.setItem("lernevo-question-bank", JSON.stringify(updatedQuestions));
    } catch { /* Keep the association for this session when browser storage is unavailable. */ }
    setAddToCourse(null);
    setNotice(alreadyAdded ? `This question is already in ${selectedCourse.title || selectedCourse.name}.` : `Added to ${selectedCourse.title || selectedCourse.name}.`);
    window.setTimeout(() => setNotice(""), 2600);
  };
  return <main className="qb-page">
    <div className="qb-header"><div><h1>Question bank</h1><p>{questions.length} reusable questions · save once, use across every course.</p></div><div className="qb-header-actions"><button className="qb-secondary qb-new" onClick={() => setBulkOpen(true)}><Upload size={18}/>Bulk upload</button><button className="qb-primary qb-new" onClick={() => setEditing(false)}><Plus size={19}/>New question</button></div></div>
    <div className="qb-toolbar"><label className="qb-search"><Search size={19}/><input aria-label="Search questions" placeholder="Search questions..." value={query} onChange={(e) => setQuery(e.target.value)} />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={16}/></button>}</label><div className="qb-filters" role="tablist" aria-label="Filter by question type"><button role="tab" aria-selected={filter === "All types"} className={filter === "All types" ? "is-selected" : ""} onClick={() => setFilter("All types")}>All types</button>{TYPES.map((type) => <button role="tab" aria-selected={filter === type} className={filter === type ? "is-selected" : ""} key={type} onClick={() => setFilter(type)}>{type}</button>)}</div></div>
    {filtered.length ? <div className="qb-grid">{filtered.map((item) => <article className="qb-card" key={item.id}><div className="qb-meta"><span className="qb-type">{item.type}</span><span className="qb-marks">{item.marks} {Number(item.marks) === 1 ? "mark" : "marks"}</span><span className="qb-category">{item.category}</span><button className="qb-delete" aria-label={`Delete: ${item.question}`} onClick={() => remove(item)}><Trash2 size={16}/></button></div><h2>{item.question}</h2><QuestionContent item={item}/><div className="qb-actions"><button className="qb-primary qb-add" onClick={() => openCourseModal(item)}>Add to course <ArrowRight size={19}/></button><button className="qb-secondary" onClick={() => setEditing(item)}>Edit</button></div></article>)}</div> : <div className="qb-empty"><Search size={23}/><strong>No questions found</strong><span>Try another search or question type.</span></div>}
    <p className="qb-note">Questions live in this browser. In the editor you can also save any course question straight to the bank.</p>
    {notice && <div className="qb-notice" role="status" style={{ position: "fixed", bottom: 28, left: "50%", right: "auto", top: "auto", transform: "translateX(-50%)", zIndex: 1000, textAlign: "center", padding: "16px 28px", borderRadius: 12, background: "#111827", color: "#fff", boxShadow: "0 10px 30px rgba(0,0,0,.3)", fontWeight: 600 }}>{notice}</div>}
    {editing !== null && <div className="qb-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}><QuestionForm key={editing?.id || "new-question"} initial={editing || null} onClose={() => setEditing(null)} onSave={save}/></div>}
    {bulkOpen && <div className="qb-overlay" role="presentation"><BulkUpload existing={questions} onClose={() => setBulkOpen(false)} onImport={importMany}/></div>}
    {addToCourse && <div className="qb-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAddToCourse(null)}><form className="qb-modal qb-course-modal" role="dialog" aria-modal="true" aria-labelledby="qb-course-modal-title" onSubmit={add}><header className="qb-modal-header"><h2 id="qb-course-modal-title">Add to a course</h2><button className="qb-icon" type="button" aria-label="Close" onClick={() => setAddToCourse(null)}><X size={19}/></button></header><p className="qb-selected-question">{addToCourse.question}</p><label className="qb-course-label">Course<select value={selectedCourseId} onChange={(event) => setSelectedCourseId(event.target.value)} required>{courses.map((course) => <option key={course.id} value={String(course.id)}>{course.title || course.name}</option>)}</select></label><footer className="qb-modal-footer"><button className="qb-secondary" type="button" onClick={() => setAddToCourse(null)}>Cancel</button><button className="qb-primary" type="submit">Add to course <ArrowRight size={17}/></button></footer></form></div>}
  </main>;
}