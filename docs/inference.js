// Only the model is downloaded. Document text never forms part of a network request.
export let WEIGHTS =
  "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf";
export let DIGEST = "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a";
export let BYTES = 396705472;
const small = { WEIGHTS, BYTES, DIGEST, label: "Qwen3-0.6B" };
const medium = {
  WEIGHTS:
    "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf",
  BYTES: 1107409472,
  DIGEST: "b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897",
  label: "Qwen3-1.7B",
};
let label = small.label;
const verified = new Map();
export function switchModel(id) {
  const spec = id === "medium" ? medium : small;
  return serial(async () => {
    if (spec.DIGEST === DIGEST) return;
    const old = runtime;
    runtime = null;
    await old?.exit().catch(noop);
    if (localWeights) verified.set(DIGEST, localWeights);
    ({ WEIGHTS, BYTES, DIGEST, label } = spec);
    localWeights = verified.get(DIGEST) ?? null;
  });
}
const STORE = "lease-lab-qwen-v3";
const key = () => new URL("./weights/" + DIGEST, import.meta.url).href;
const check = (signal) => {
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
};
let runtime = null;
let pending = Promise.resolve();
let localWeights = null;
const noop = () => {};
const now = () => performance.now();

async function verify(blob, signal) {
  if (blob?.size !== BYTES) return false;
  check(signal);
  const buf = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");
  check(signal);
  return hash === DIGEST;
}

async function storage() {
  try {
    return await caches.open(STORE);
  } catch {
    return null;
  }
}
export async function availability() {
  if (runtime) return "ready";
  if (localWeights) return "memory";
  try {
    const c = await storage();
    return c && (await c.match(key())) ? "cached" : "new";
  } catch {
    return "new";
  }
}
export async function importWeights(blob) {
  const expected = DIGEST;
  if (!(await verify(blob)) || expected !== DIGEST)
    throw new Error("Model does not match the expected Qwen3 file.");
  localWeights = blob;
}
async function getWeights(progress, signal) {
  if (localWeights) return [localWeights, "verified in this tab"];
  const cache = await storage();
  let saved;
  try {
    saved = await cache?.match(key());
  } catch {}
  if (saved) {
    progress("Verifying cached model…");
    const blob = await saved.blob();
    if (await verify(blob, signal)) {
      localWeights = blob;
      return [blob, "browser cache"];
    }
    await cache.delete(key()).catch(noop);
  }
  progress("Requesting the model from Hugging Face…", 0);
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  let timeout;
  const arm = () => {
    clearTimeout(timeout);
    timeout = setTimeout(cancel, 90000);
  };
  let blob;
  try {
    arm();
    const result = await fetch(WEIGHTS, {
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: stop.signal,
    });
    if (!result.ok || !result.body) throw new Error("Model download returned " + result.status);
    // Keep one browser-managed stream. A Blob built from thousands of parts
    // can verify successfully yet fail when llama.cpp reads slices in a worker.
    let bytes = 0,
      last = 0;
    const stream = result.body.pipeThrough(new TransformStream({
      transform(value, controller) {
        check(signal);
        arm();
        bytes += value.byteLength;
        if (bytes > BYTES) {
          cancel();
          throw new Error("Model size mismatch.");
        }
        controller.enqueue(value);
        if (now() - last > 120 || bytes === BYTES) {
          last = now();
          progress(
            "Downloading Qwen · " + Math.round(bytes / 1e6) + " / " + Math.round(BYTES / 1e6) + " MB",
            bytes / BYTES,
          );
        }
      },
    }));
    blob = await new Response(stream).blob();
  } catch (e) {
    check(signal);
    throw new Error("Could not download Qwen. Check the connection or supply the verified model file below.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
  progress("Checking the model checksum…");
  if (!(await verify(blob, signal))) throw new Error("Incomplete or unrecognised model file. Please retry.");
  try {
    if (cache)
      await cache.put(key(), new Response(blob, { headers: { "Content-Type": "application/octet-stream" } }));
  } catch {}
  // Private windows can reject persistent storage. Reuse the immutable weights
  // in this tab even after releasing the worker and all document context.
  localWeights = blob;
  return [blob, "download"];
}
async function start(progress, signal) {
  if (runtime) return "in memory";
  const { Wllama } = await import("./vendor/wllama/wllama.js");
  check(signal);
  const [weights, origin] = await getWeights(progress, signal);
  check(signal);
  progress("Starting Qwen3 on this device…");
  const url = (file) => new URL("./vendor/wllama/" + file, import.meta.url).href;
  const w = new Wllama(
    { default: url("wllama.wasm") },
    { suppressNativeLog: true, logger: { debug: noop, log: noop, warn: noop, error: noop } },
  );
  w.setCompat({ wasm: url("compat.wasm") });
  try {
    await w.loadModel([weights], {
      n_threads: 1,
      n_gpu_layers: 0,
      n_ctx: 3072,
      n_batch: 256,
      n_ubatch: 128,
      n_parallel: 1,
    });
    check(signal);
    runtime = w;
    return origin;
  } catch (e) {
    await w.exit().catch(noop);
    check(signal);
    throw new Error("Could not start WebAssembly. Try a recent desktop browser with more free memory.");
  }
}
function serial(fn) {
  const next = pending.then(fn, fn);
  pending = next.catch(noop);
  return next;
}
// Release the worker and any prompt KV state when the document closes.
export function release() {
  return serial(async () => {
    const old = runtime;
    runtime = null;
    await old?.exit().catch(noop);
  });
}
export function runQwen(request, progress = noop, signal) {
  return serial(async () => {
    check(signal);
    const started = now();
    const origin = await start(progress, signal);
    check(signal);
    const init = now();
    let { prompt, grammar } = request;
    if (label === medium.label) {
      const fields = ["right", "notice", "timing", "payment", "conditions"];
      const user =
        "Find the ordinary " +
        request.role +
        " right to terminate a lease, the notice period, the break date, the fee and conditions. Each row is a proposed field followed by the excerpt. Return the ID in square brackets if correct for this field, 0 if not supported. Never treat a deposit or rent as the fee.\n" +
        request.rows
          .map(
            (x) =>
              "[" + x.id + "] " + x.field + " " + x.quote.replace(/[<>\u0000-\u001f]/g, " ").slice(0, 450),
          )
          .join("\n");
      prompt =
        "<|im_start|>system\nReturn evidence IDs as a JSON object in this order: right, notice, timing, payment, conditions. No other text.<|im_end|>\n<|im_start|>user\n" +
        user +
        "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n";
      grammar =
        "root ::= " +
        fields
          .map(
            (f, i) =>
              JSON.stringify((i ? "," : "{") + JSON.stringify(f) + ":") +
              " (" +
              [...request.rows.filter((x) => x.field === f).map((x) => x.id), 0]
                .map((id) => JSON.stringify(String(id)))
                .join(" | ") +
              ")",
          )
          .join(" ") +
        " " +
        JSON.stringify("}");
    }
    const tokens = await runtime.tokenize(prompt, { addSpecial: false, parseSpecial: true });
    if (tokens.length > 2920)
      throw new Error("This group of clauses is too long. Review the page boundaries.");
    progress("Reading " + tokens.length + " prompt tokens · " + label + " on this device…");
    const answer = await runtime.createCompletion({
      prompt,
      grammar,
      temperature: 0,
      seed: 418,
      stop: ["<|im_end|>"],
      max_tokens: 128,
      abortSignal: signal,
    });
    check(signal);
    const result = answer.choices[0];
    if (result.finish_reason === "length")
      throw new Error("Qwen returned an incomplete answer. Inspect the passages.");
    return {
      raw: result.text,
      meta: {
        model: label + " · Q4_K_M",
        engine: "llama.cpp / WebAssembly",
        digest: DIGEST,
        origin,
        loadMs: Math.round(init - started),
        inferenceMs: Math.round(now() - init),
        promptTokens: answer.usage.prompt_tokens,
        outputTokens: answer.usage.completion_tokens,
      },
    };
  });
}
