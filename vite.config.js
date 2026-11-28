import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";

const EXT_BY_MIME = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/mp4": "mp4",
  "video/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/wave": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
};

class PayloadTooLargeError extends Error {}

async function body(req, max) {
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > max)
    throw new PayloadTooLargeError("Request too large");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new PayloadTooLargeError("Request too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function isSameOriginPost(req) {
  if (req.method !== "POST") return false;
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin") return false;
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (!host || !origin) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function hasValidAudioHeader(buf, mime) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (mime === "audio/webm" || mime === "video/webm")
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if (mime === "audio/ogg") return buf.subarray(0, 4).toString("ascii") === "OggS";
  if (mime === "audio/wav" || mime === "audio/wave" || mime === "audio/x-wav")
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WAVE"
    );
  if (mime === "audio/mp4" || mime === "video/mp4" || mime === "audio/x-m4a")
    return buf.subarray(4, 8).toString("ascii") === "ftyp";
  if (mime === "audio/mpeg")
    return (
      buf.subarray(0, 3).toString("ascii") === "ID3" ||
      (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
    );
  return false;
}

export function safeUpstreamUrl(raw, hasKey) {
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol === "https:") return parsed.toString();
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    parsed.hostname,
  );
  if (parsed.protocol === "http:" && isLoopback) return parsed.toString();
  return null;
}

export function createRateLimiter(maxRequests = 30, windowMs = 60_000) {
  const hits = new Map();
  return (ip, now = Date.now()) => {
    const key = ip || "unknown";
    if (hits.size > 1000) {
      for (const [entryIp, times] of hits) {
        if (!times.length || now - times.at(-1) > windowMs) hits.delete(entryIp);
      }
    }
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

function securityHeaders(isPreview) {
  return (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "microphone=(self)");
    if (isPreview) {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      );
    }
    next();
  };
}

export function api(env) {
  const python = env.SAYDO_LOCAL_PYTHON;
  const model = env.SAYDO_LOCAL_MODEL;
  const teluguModel = env.SAYDO_LOCAL_TELUGU_MODEL;
  const localWhisper = Boolean(
    python &&
      model &&
      existsSync(python) &&
      existsSync(resolve(model, "model.bin")),
  );
  let transcribing = false;
  const allowIp = createRateLimiter(30, 60_000);

  async function transcribeLocal(audio, language) {
    const selected =
      language === "te" &&
      teluguModel &&
      existsSync(resolve(teluguModel, "model.bin"))
        ? teluguModel
        : model;
    return new Promise((accept, reject) => {
      const child = execFile(
        resolve(python),
        ["-B", resolve("server/transcribe.py"), resolve(selected), language],
        { timeout: 60000, maxBuffer: 256000 },
        (error, stdout) => (error ? reject(error) : accept(stdout)),
      );
      child.stdin.on("error", reject);
      child.stdin.end(audio);
    });
  }

  const key = env.SAYDO_LLM_KEY;
  const llm = safeUpstreamUrl(
    env.SAYDO_LLM_URL || "https://api.openai.com/v1/chat/completions",
    Boolean(key),
  );
  const llmEnabled = Boolean(
    llm && (key || (env.SAYDO_LLM_URL && !llm.includes("api.openai.com"))),
  );
  const whisperUpstream = safeUpstreamUrl(
    env.SAYDO_WHISPER_URL,
    Boolean(env.SAYDO_WHISPER_KEY),
  );

  return async (req, res, next) => {
    const path = req.url?.split("?")[0];
    if (!["/api/features", "/api/command", "/api/transcribe"].includes(path))
      return next();
    function send(status, data) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    try {
      if (path === "/api/features")
        return send(200, {
          llm: llmEnabled,
          whisper: localWhisper || Boolean(whisperUpstream),
          localWhisper,
        });
      if (!isSameOriginPost(req)) return send(403, {});
      if (!allowIp(req.socket?.remoteAddress))
        return send(429, { error: "Too many requests" });
      if (path === "/api/transcribe") {
        if (!localWhisper && !whisperUpstream) return send(503, {});
        const type = req.headers["content-type"]?.split(";")[0]?.trim();
        if (!EXT_BY_MIME[type]) return send(415, {});
        const requestedLanguage = req.headers["x-language"];
        const language = ["en", "te", "hi", "ta"].includes(requestedLanguage)
          ? requestedLanguage
          : "te";
        if (localWhisper) {
          if (transcribing)
            return send(429, { error: "Transcription in progress" });
          transcribing = true;
          try {
            const audio = await body(req, 8_000_000);
            if (!hasValidAudioHeader(audio, type)) return send(415, {});
            return send(
              200,
              JSON.parse(await transcribeLocal(audio, language)),
            );
          } finally {
            transcribing = false;
          }
        }
        const audio = await body(req, 8_000_000);
        if (!hasValidAudioHeader(audio, type)) return send(415, {});
        const form = new FormData();
        form.set(
          "file",
          new Blob([audio], { type }),
          "speech." + EXT_BY_MIME[type],
        );
        form.set("model", env.SAYDO_WHISPER_MODEL || "whisper-1");
        form.set("language", language);
        const response = await fetch(whisperUpstream, {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(45000),
          headers: env.SAYDO_WHISPER_KEY
            ? { Authorization: "Bearer " + env.SAYDO_WHISPER_KEY }
            : {},
        });
        if (!response.ok) return send(502, {});
        return send(200, { text: (await response.json()).text });
      }
      if (!llmEnabled) return send(503, {});
      const context = JSON.parse((await body(req, 32000)).toString());
      const response = await fetch(llm, {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          ...(key ? { Authorization: "Bearer " + key } : {}),
        },
        body: JSON.stringify({
          model: env.SAYDO_LLM_MODEL || "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "Parse one spoken reminder command. Return JSON with intent (add, complete, delete, reschedule, list, unclear), title (task without scheduling words in original language, or the matching existing title), date (local YYYY-MM-DD), time (HH:mm), priority (normal/high), language (te-IN/en-IN/hi-IN/ta-IN). Missing values are empty strings. Do not guess missing dates or times. Resolve relative dates against today. If a draft is present, apply the spoken correction to the draft and return the whole updated draft. Use unclear for unintelligible speech.",
            },
            { role: "user", content: JSON.stringify(context) },
          ],
        }),
      });
      if (!response.ok) return send(502, {});
      send(200, JSON.parse((await response.json()).choices[0].message.content));
    } catch (error) {
      if (error instanceof PayloadTooLargeError)
        return send(413, { error: "Payload too large" });
      send(502, { error: "Speech service unavailable" });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv(mode, process.cwd(), "SAYDO_"),
    ...process.env,
  };
  const handler = api(env);
  const allowedHosts = env.SAYDO_ALLOWED_HOSTS
    ? env.SAYDO_ALLOWED_HOSTS.split(",")
        .map((h) => h.trim())
        .filter(Boolean)
    : undefined;
  return {
    preview: allowedHosts ? { allowedHosts } : undefined,
    plugins: [
      {
        name: "saydo-api",
        configureServer(server) {
          server.middlewares.use(securityHeaders(false));
          server.middlewares.use(handler);
        },
        configurePreviewServer(server) {
          server.middlewares.use(securityHeaders(true));
          server.middlewares.use(handler);
        },
      },
    ],
  };
});
