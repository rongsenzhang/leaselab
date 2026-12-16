// In-browser page search. No PDF data is sent to a service or persisted.
import { AnnotationMode, getDocument, GlobalWorkerOptions, Util } from "./vendor/pdf.min.mjs";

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
    } else if (word && !text.endsWith(" ")) {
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
  return { text, runs };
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

function candidates(page, text, runs, best) {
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
    const score = relevance(term, clip);
    if (++count > 120) break;
    last = start;
    const boxes = [];
    while (cursor < runs.length && runs[cursor].end <= start) cursor++;
    for (let i = cursor; i < runs.length && runs[i].start < end; i++) {
      const { item, start: a, end: b } = runs[i];
      if (b <= a) continue;
      boxes.push({
        transform: item.transform,
        width: item.width,
        font: item.fontName,
        line: b - a <= 600 ? text.slice(a, b) : "",
        from: Math.max(0, (start - a) / (b - a)),
        to: Math.min(1, (end - a) / (b - a)),
      });
    }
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

export async function inspect(file, progress) {
  checkSize(file.size);
  return read(new Uint8Array(await file.arrayBuffer()), progress);
}

export async function openBytes(bytes, progress) {
  if (!(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes))) {
    throw new TypeError("Expected PDF bytes as an ArrayBuffer or typed array.");
  }
  checkSize(bytes.byteLength);
  // PDF.js transfers its buffer to the worker. Keep the caller's bytes intact.
  const view = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
  return read(view.slice(), progress);
}

async function read(data, progress) {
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
    enableXfa: false,
    useSystemFonts: true,
    disableAutoFetch: true,
    maxImageSize: 16_777_216,
    canvasMaxAreaInBytes: 64 * 1024 * 1024,
  });
  const best = [];
  let closed = false;
  async function destroy() {
    if (closed) return;
    closed = true;
    best.length = 0;
    await task.destroy();
  }
  try {
    const pdf = await task.promise;
    const pages = pdf.numPages;
    if (pages > 1500) throw new Error("Choose a PDF with at most 1,500 pages.");
    let imagePages = 0;
    for (let p = 1; p <= pages; p++) {
      const page = await pdf.getPage(p);
      try {
        const { text, runs } = await pageText(page);
        // This also flags blank pages and image pages containing only a printed number.
        if (!/[a-z]{2}/i.test(text)) imagePages++;
        candidates(p, text, runs, best);
      } finally {
        page.cleanup();
      }
      progress?.(p, pages);
    }
    const hits = best.map((row) => row.hit);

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
        } else if (row) highlight(ctx, viewport, row.boxes);
      } catch (error) {
        if (!closed && drawing.get(canvas) === ticket && error.name !== "RenderingCancelledException")
          throw error;
      } finally {
        if (drawing.get(canvas) === ticket) drawing.delete(canvas);
        page?.cleanup();
      }
    }
    return { pages, hash, hits, imagePages, render, destroy };
  } catch (error) {
    await destroy();
    throw error;
  }
}
