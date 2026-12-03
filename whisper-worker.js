// Trascrizione offline con Whisper (gira sul telefono, nessun server).
// Il modello viene scaricato la prima volta e poi resta salvato nel browser.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/transformers.min.js";

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL = "Xenova/whisper-base";
let asr = null;

async function load() {
  if (asr) return asr;
  const files = {};
  asr = await pipeline("automatic-speech-recognition", MODEL, {
    dtype: "q8",
    device: "wasm",
    progress_callback: p => {
      if (p.status === "progress" && p.file) {
        files[p.file] = { loaded: p.loaded || 0, total: p.total || 0 };
        let loaded = 0, total = 0;
        for (const f in files) { loaded += files[f].loaded; total += files[f].total; }
        self.postMessage({ type: "progress", loaded, total });
      }
    }
  });
  return asr;
}

self.onmessage = async e => {
  const { type, id, audio } = e.data;
  try {
    if (type === "load") {
      await load();
      self.postMessage({ type: "ready", id });
    } else if (type === "run") {
      const fn = await load();
      self.postMessage({ type: "working", id });
      const out = await fn(audio, { language: "italian", task: "transcribe", chunk_length_s: 30, stride_length_s: 5 });
      self.postMessage({ type: "result", id, text: (out && out.text || "").trim() });
    }
  } catch (err) {
    self.postMessage({ type: "error", id, message: String(err && err.message || err) });
  }
};
