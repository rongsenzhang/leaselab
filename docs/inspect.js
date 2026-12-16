import { rankBonus } from "./ranker.js";
// In-browser page search. No PDF data is sent to a service or persisted.
import { AnnotationMode, getDocument, GlobalWorkerOptions, Util } from "./vendor/pdf.min.mjs";
import { segment } from "./sections.js";

GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).href;
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_HITS = 80;
const TERM =
  /\b(?:break(?:[- ](?:date|clause|right|option|notice|premium|payment|fee)s?)?|(?:early )?terminat(?:ion|e|es|ed|ing)|determin(?:e|es|ed|ing|ation)|earl(?:y|ier) end)\b/gi;
const drawing = new WeakMap();

// PDF.js supplies explicit spaces and end-of-line flags, even for some split runs.
async function pageText(page) {
  const reader = page.streamTextContent().getReader();
  const runs = [];
  let text = "",
    newLine = false;
  function append(item) {
    const word = item.str
      ?.normalize("NFKC")
      .replace(/\s+/g, " ")
      .replace(/\u00ad/g, "");
    if (word?.trim()) {
      if (newLine && /[a-z][\u2010-]$/i.test(text) && /^[a-z]/i.test(word)) {
        text = text.slice(0, -1);
        runs[runs.length - 1].end--;
      } else if (text && (newLine || word.startsWith(" ")) && !text.endsWith(" ")) {
        text += " ";
      }
      const start = text.length;
      text += word.trimStart();
      runs.push({ item, start, end: text.length });
      newLine = false;
    } else if (word && text && !text.endsWith(" ")) {
      text += " ";
    }
    if (item.hasEOL) newLine = true;
  }
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    for (const item of value.items) {
      append(item);
      if (text.length > 2_000_000 || runs.length > 100_000) {
        await reader.cancel(new Error("Text limit exceeded"));
        throw new Error("This page exceeds the demo’s text limit.");
      }
    }
  }
  return { text: text.trimEnd(), runs };
}

// Ranges are UTF-16 string offsets in the same normalised text returned to callers.
function rangeBoxes(runs, text, start, end, cursor = 0) {
  const boxes = [];
  for (let i = cursor; i < runs.length && runs[i].start < end; i++) {
    const { item, start: a, end: b } = runs[i];
    if (b <= a || b <= start) continue;
    boxes.push({
      transform: item.transform,
      width: item.width,
      font: item.fontName,
      line: b - a <= 600 ? text.slice(a, b) : "",
      from: Math.max(0, (start - a) / (b - a)),
      to: Math.min(1, (end - a) / (b - a)),
    });
  }
  return boxes;
}

// Search ranking only. A date or notice term nearby does not validate an exit right.
function relevance(term, clip) {
  let score = /^break/i.test(term) ? 8 : /^determin/i.test(term) ? 0 : 2;
  if (/\b(?:tenant|landlord|lease)\b/i.test(clip)) score++;
  if (/\b(?:may|option|right|entitled)\b.{0,42}\b(?:end|terminate|determine|break)\b/i.test(clip)) score += 5;
  if (/\bnotice\b/i.test(clip) && /\b(?:months?|weeks?|days?)\b/i.test(clip)) score += 4;
  if (/\bbreak date\b.{0,25}\b(?:19|20)\d\d\b/i.test(clip)) score += 7;
  return score;
}

function candidates(page, text, runs, best, useLearned) {
  let cursor = 0,
    last = -Infinity,
    count = 0;
  for (const match of text.matchAll(TERM)) {
    const term = match[0],
      start = match.index,
      end = start + term.length;
    if (start - last < 75 && term.toLowerCase() === best.at(-1)?.hit.term.toLowerCase()) continue;
    const left = text.slice(Math.max(0, start - 112), start);
    const right = text.slice(end, end + 208);
    const clip = (
      (start > 112 ? left.replace(/^\S+/, "") : left) +
      term +
      (end + 208 < text.length ? right.replace(/\S+$/, "") : right)
    ).trim();
    const score = relevance(term, clip) + (useLearned ? rankBonus(clip) : 0);
    if (++count > 120) break;
    last = start;
    while (cursor < runs.length && runs[cursor].end <= start) cursor++;
    const boxes = rangeBoxes(runs, text, start, end, cursor);
    best.push({ hit: { page, text: clip, term }, boxes, score, start });
  }
  best.sort((a, b) => b.score - a.score);
  if (best.length > MAX_HITS) best.length = MAX_HITS;
}

// Text runs can use proportional fonts. Mark the approximate range without changing the PDF.
function highlight(ctx, viewport, boxes) {
  for (const box of boxes) {
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, box.transform);
    const height = Math.hypot(c, d),
      width = box.width * viewport.scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(b, a));
    // Fit measured character advances to the original PDF run width.
    ctx.font = '32px "' + box.font + '", serif';
    const measured = ctx.measureText(box.line).width;
    const offset = (fraction) =>
      measured > 0
        ? (width * ctx.measureText(box.line.slice(0, Math.round(fraction * box.line.length))).width) /
          measured
        : width * fraction;
    const left = offset(box.from),
      right = offset(box.to);
    ctx.fillStyle = "rgba(255, 192, 0, .42)";
    ctx.fillRect(left - 3, -0.9 * height, right - left + 6, 1.2 * height);
    ctx.restore();
  }
}

function checkSize(size) {
  if (!size || size > MAX_BYTES) throw new Error("Choose a non-empty PDF up to 64 MiB.");
}

// The Tesseract.js 7 worker protocol lets us terminate even during model loading.
// The assets are requested only by an explicit recover() call.
function englishOcr(signal) {
  const base = new URL("./vendor/ocr/", import.meta.url);
  const worker = new Worker(new URL("worker.min.js", base));
  let id = 0;
  function job(action, payload) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const jobId = String(++id);
      const timer = setTimeout(() => finish(null, new Error("OCR timed out. Try a smaller scan.")), 90000);
      const cancel = () => finish(null, signal.reason);
      function finish(value, error) {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        worker.onmessage = worker.onerror = null;
        if (error) reject(error);
        else resolve(value);
      }
      signal.addEventListener("abort", cancel, { once: true });
      worker.onerror = () => finish(null, new Error("The local OCR worker could not run."));
      worker.onmessage = ({ data }) => {
        if (data.jobId !== jobId || data.status === "progress") return;
        if (data.status === "resolve") finish(data.data);
        else finish(null, new Error("OCR failed. Check the local English OCR assets and try again."));
      };
      worker.postMessage({ workerId: "local", jobId, action, payload });
    });
  }
  return {
    async load() {
      const corePath = new URL("tesseract-core-lstm.js", base).href;
      await job("load", { options: { corePath, lstmOnly: true } });
      await job("loadLanguage", {
        langs: "eng",
        options: { langPath: base.href, gzip: false, cacheMethod: "none", lstmOnly: true },
      });
      await job("initialize", { langs: "eng", oem: 1, config: {} });
    },
    async read(canvas) {
      const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
      if (!blob) throw new Error("Cannot rasterise this page.");
      const image = new Uint8Array(await blob.arrayBuffer());
      const result = await job("recognize", {
        image,
        options: {},
        output: { tsv: true, text: false },
      });
      const words = [];
      let text = "",
        confidence = 0,
        lexical = 0;
      for (const line of (result.tsv || "").split("\n")) {
        const cols = line.split("\t");
        if (cols[0] !== "5" || !cols[11]?.trim()) continue;
        const [x, y, w, h, score] = cols.slice(6, 11).map(Number);
        const token = cols[11].normalize("NFKC").trim();
        if (text) text += " ";
        const start = text.length;
        text += token;
        confidence += score;
        if (/[a-z]{3}/i.test(token)) lexical++;
        words.push({
          start,
          end: text.length,
          x: x / canvas.width,
          y: y / canvas.height,
          w: w / canvas.width,
          h: h / canvas.height,
        });
      }
      // Drawings can yield hundreds of isolated marks with plausible scores.
      // Keep low-text pages unresolved instead of feeding noise to a reader.
      if (
        words.length < 3 ||
        !(confidence / words.length >= 35) ||
        lexical / words.length < 0.25 ||
        sparse(text)
      )
        return;
      return { text, words };
    },
    stop() {
      worker.terminate();
    },
  };
}

function sparse(text) {
  return text.replace(/[^a-z]/gi, "").length < 32;
}

function highlightOcr(ctx, words, start, end) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.fillStyle = "rgba(255, 192, 0, .42)";
  for (const word of words) {
    if (word.end <= start || word.start >= end) continue;
    ctx.fillRect(word.x * width - 2, word.y * height - 2, word.w * width + 4, word.h * height + 4);
  }
  ctx.restore();
}

export async function inspect(file, progress, useLearned = false) {
  checkSize(file.size);
  return read(new Uint8Array(await file.arrayBuffer()), progress, useLearned);
}

export async function openBytes(bytes, progress, useLearned = false) {
  if (!(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes))) {
    throw new TypeError("Expected PDF bytes as an ArrayBuffer or typed array.");
  }
  checkSize(bytes.byteLength);
  // PDF.js transfers its buffer to the worker. Keep the caller's bytes intact.
  const view = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
  return read(view.slice(), progress, useLearned);
}

async function read(data, progress, useLearned = false) {
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-")) {
    throw new Error("Cannot find a PDF header in this file.");
  }
  if (!globalThis.crypto?.subtle) throw new Error("Open this demo on localhost or HTTPS.");
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hash = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("");
  const task = getDocument({
    data,
    useWorkerFetch: false,
    disableWorkerRendering: true,
    useWasm: false,
    // Same-origin PDF.js JavaScript decoders for fax masks and JPEG 2000.
    wasmUrl: new URL("./vendor/ocr/", import.meta.url).href,
    enableXfa: false,
    useSystemFonts: true,
    disableAutoFetch: true,
    maxImageSize: 16_777_216,
    canvasMaxAreaInBytes: 64 * 1024 * 1024,
  });
  const best = [],
    pageTexts = [],
    ocrPages = [];
  const missing = new Set(),
    ocrWords = new Map();
  let closed = false,
    ongoing;
  async function destroy() {
    if (closed) return;
    closed = true;
    ongoing?.abort();
    ocrWords.clear();
    missing.clear();
    best.length = 0;
    pageTexts.length = 0;
    await task.destroy();
  }
  try {
    const pdf = await task.promise;
    const pages = pdf.numPages;
    if (pages > 1500) throw new Error("Choose a PDF with at most 1,500 pages.");
    let characters = 0;
    for (let p = 1; p <= pages; p++) {
      const page = await pdf.getPage(p);
      try {
        const { text, runs } = await pageText(page);
        characters += text.length;
        if (characters > 32_000_000) throw new Error("Choose a smaller document for local review.");
        pageTexts.push(text);
        // Scans sometimes have a searchable footer or an electronic signature ID.
        if (sparse(text)) missing.add(p);
        candidates(p, text, runs, best, useLearned);
      } finally {
        page.cleanup();
      }
      progress?.(p, pages);
    }
    // Registry and certified copies can have a searchable footer on every
    // raster page. Preserve the original text until a fuller OCR pass succeeds.
    const footers = new Map();
    for (const [index, text] of pageTexts.entries()) {
      if (text.length > 200 || missing.has(index + 1)) continue;
      const line = text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
      if (
        !/\b(?:official copy|certified copy|signed electronically|envelope id|electronically signed|notes page)\b/.test(
          line,
        )
      )
        continue;
      if (!footers.has(line)) footers.set(line, []);
      footers.get(line).push(index + 1);
    }
    for (const group of footers.values()) {
      if (group.length >= 2) for (const p of group) missing.add(p);
    }
    const hits = best.map((row) => row.hit);
    const sections = [];
    function refreshSections() {
      sections.splice(0, sections.length, ...segment(pageTexts));
      for (const section of sections) {
        const inside = (p) => p >= section.start && p <= section.end;
        if (ocrPages.some(inside) || missing.size > 160 || [...missing].some(inside)) {
          section.confidence = "review";
          section.reason += " Check OCR and any sparse pages against the original.";
        }
      }
    }
    refreshSections();

    async function recover(progress, signal) {
      if (closed) throw new Error("This PDF has been closed.");
      if (ongoing) throw new Error("OCR is already running.");
      signal?.throwIfAborted();
      if (!missing.size) return [];
      if (missing.size > 160) {
        throw new RangeError(
          "OCR supports at most 160 sparse pages. Select one lease in a smaller PDF. Unread pages remain unresolved.",
        );
      }
      const controller = new AbortController();
      const cancel = () => controller.abort();
      const updates = new Map();
      ongoing = controller;
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        const total = missing.size,
          queue = [...missing];
        let done = 0;
        progress?.(done, total);
        controller.signal.throwIfAborted();
        async function worker() {
          const canvas = document.createElement("canvas");
          const ocr = englishOcr(controller.signal);
          try {
            await ocr.load();
            while (queue.length) {
              controller.signal.throwIfAborted();
              const page = queue.shift();
              await render({ page }, canvas);
              controller.signal.throwIfAborted();
              const scanned = await ocr.read(canvas);
              if (scanned && scanned.text.length > pageTexts[page - 1].length) updates.set(page, scanned);
              progress?.(++done, total);
            }
          } finally {
            ocr.stop();
            canvas.width = canvas.height = 0;
          }
        }
        const workers = Math.min(total, 4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
        await Promise.all(Array.from({ length: workers }, worker));
        // Commit together. Cancellation leaves all prior evidence intact.
        controller.signal.throwIfAborted();
        for (const [page, { text, words }] of [...updates].sort((a, b) => a[0] - b[0])) {
          pageTexts[page - 1] = text;
          ocrWords.set(page, words);
          missing.delete(page);
          ocrPages.push(page);
          for (let i = best.length - 1; i >= 0; i--) if (best[i].hit.page === page) best.splice(i, 1);
          candidates(page, text, [], best, useLearned);
        }
        ocrPages.sort((a, b) => a - b);
        hits.splice(0, hits.length, ...best.map((row) => row.hit));
        refreshSections();
        return [...updates.keys()].sort((a, b) => a - b);
      } finally {
        controller.abort();
        ongoing = undefined;
        signal?.removeEventListener("abort", cancel);
      }
    }

    function span(page, start, end) {
      if (closed) throw new Error("This PDF has been closed.");
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        page > pages ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end <= start ||
        end > pageTexts[page - 1].length
      ) {
        throw new RangeError("Invalid PDF text range.");
      }
      const text = pageTexts[page - 1].slice(start, end);
      return { page, start, end, text, term: text };
    }

    async function render(hit, canvas) {
      if (closed) throw new Error("This PDF has been closed.");
      if (!Number.isInteger(hit?.page) || hit.page < 1 || hit.page > pages) {
        throw new RangeError("Unknown page.");
      }
      const prior = drawing.get(canvas);
      prior?.job?.cancel();
      const ticket = {};
      drawing.set(canvas, ticket);
      let page;
      try {
        page = await pdf.getPage(hit.page);
        if (closed || drawing.get(canvas) !== ticket) return;
        let selected;
        const words = ocrWords.get(hit.page);
        if (hit.start !== undefined && hit.end !== undefined && !hit.sourceBoxes) {
          // Recreate only this page's geometry. A long filing need not retain
          // hundreds of thousands of position records in the browser.
          const { text, runs } = words ? { text: pageTexts[hit.page - 1] } : await pageText(page);
          if (closed || drawing.get(canvas) !== ticket) return;
          if (text !== pageTexts[hit.page - 1] || span(hit.page, hit.start, hit.end).text !== hit.text) {
            throw new Error("The selected passage no longer matches this page.");
          }
          if (!words) selected = rangeBoxes(runs, text, hit.start, hit.end);
        }
        const size = page.getViewport({ scale: 1 });
        const scale = Math.min(2.5, 2200 / Math.max(size.width, size.height));
        const viewport = page.getViewport({ scale });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d", { alpha: false });
        ticket.job = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          annotationMode: AnnotationMode.DISABLE,
        });
        await ticket.job.promise;
        if (closed || drawing.get(canvas) !== ticket) return;
        const row =
          best.find((r) => r.hit === hit) ??
          best.find((r) => r.hit.page === hit.page && r.hit.term === hit.term && r.hit.text === hit.text);
        if (Array.isArray(hit.sourceBoxes)) {
          // PyMuPDF locates unrotated words from the top left of the crop
          // box. Convert to PDF coordinates before applying viewport rotation.
          const [left, , , top] = page.view;
          ctx.save();
          ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = "rgba(255, 218, 49, .62)";
          for (const [l, t, r, b] of hit.sourceBoxes) {
            const [a, c0, c, d, e, f] = viewport.transform;
            const fromSource = (px, py) => {
              const x = left + px / page.userUnit,
                y = top - py / page.userUnit;
              return [a * x + c * y + e, c0 * x + d * y + f];
            };
            const [x, y] = fromSource(l, t),
              [u, v] = fromSource(r, b);
            ctx.fillRect(Math.min(x, u) - 1, Math.min(y, v) - 1, Math.abs(u - x) + 2, Math.abs(v - y) + 2);
          }
          ctx.restore();
        } else if (words && (hit.start !== undefined || row)) {
          const start = hit.start ?? row.start;
          highlightOcr(ctx, words, start, hit.end ?? start + row.hit.term.length);
        } else if (selected) highlight(ctx, viewport, selected);
        else if (row) highlight(ctx, viewport, row.boxes);
      } catch (error) {
        if (!closed && drawing.get(canvas) === ticket && error.name !== "RenderingCancelledException")
          throw error;
      } finally {
        if (drawing.get(canvas) === ticket) drawing.delete(canvas);
        page?.cleanup();
      }
    }
    return {
      pages,
      hash,
      hits,
      pageTexts,
      sections,
      span,
      render,
      recover,
      ocrPages,
      destroy,
      get imagePages() {
        return missing.size;
      },
      get sparsePages() {
        return [...missing];
      },
    };
  } catch (error) {
    await destroy();
    throw error;
  }
}
