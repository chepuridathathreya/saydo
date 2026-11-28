import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import {
  api,
  createRateLimiter,
  hasValidAudioHeader,
  isSameOriginPost,
  safeUpstreamUrl,
} from "../vite.config.js";

function mockRes() {
  const res = {
    status: 0,
    headers: {},
    body: "",
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    end(data) {
      this.body = data ? JSON.parse(data) : null;
    },
  };
  return res;
}

test("isSameOriginPost blocks missing, cross-origin, malformed Origin, and cross-site fetches", () => {
  assert.equal(
    isSameOriginPost({
      method: "POST",
      headers: { host: "localhost:4173", origin: "http://localhost:4173" },
    }),
    true,
  );
  assert.equal(
    isSameOriginPost({
      method: "POST",
      headers: { host: "localhost:4173" },
    }),
    false,
  );
  assert.equal(
    isSameOriginPost({
      method: "POST",
      headers: { host: "localhost:4173", origin: "https://evil.example" },
    }),
    false,
  );
  assert.equal(
    isSameOriginPost({
      method: "POST",
      headers: { host: "localhost:4173", origin: "not a url" },
    }),
    false,
  );
  assert.equal(
    isSameOriginPost({
      method: "POST",
      headers: {
        host: "localhost:4173",
        origin: "http://localhost:4173",
        "sec-fetch-site": "cross-site",
      },
    }),
    false,
  );
});

test("hasValidAudioHeader validates container magic bytes and rejects arbitrary files", () => {
  const wav = Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt ", "binary");
  const webm = Buffer.from([
    0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
  const ogg = Buffer.from("OggS\x00\x02\x00\x00\x00\x00\x00\x00", "binary");
  const mp4 = Buffer.from("\x00\x00\x00\x20ftypisom\x00\x00", "binary");
  const fake = Buffer.from("<html><script>alert(1)</script></html>");

  assert.equal(hasValidAudioHeader(wav, "audio/wav"), true);
  assert.equal(hasValidAudioHeader(webm, "audio/webm"), true);
  assert.equal(hasValidAudioHeader(ogg, "audio/ogg"), true);
  assert.equal(hasValidAudioHeader(mp4, "audio/mp4"), true);
  assert.equal(hasValidAudioHeader(fake, "audio/wav"), false);
  assert.equal(hasValidAudioHeader(fake, "audio/webm"), false);
});

test("safeUpstreamUrl allows https and loopback http, rejects plaintext remote http", () => {
  assert.equal(
    safeUpstreamUrl("https://api.openai.com/v1/chat/completions", true),
    "https://api.openai.com/v1/chat/completions",
  );
  assert.equal(
    safeUpstreamUrl("http://127.0.0.1:11434/v1/chat/completions", false),
    "http://127.0.0.1:11434/v1/chat/completions",
  );
  assert.equal(
    safeUpstreamUrl("http://remote-server.example/v1/chat/completions", true),
    null,
  );
  assert.equal(safeUpstreamUrl("file:///etc/passwd", false), null);
});

test("createRateLimiter enforces per-IP limits", () => {
  const allow = createRateLimiter(2, 1000);
  assert.equal(allow("10.0.0.1", 100), true);
  assert.equal(allow("10.0.0.1", 200), true);
  assert.equal(allow("10.0.0.1", 300), false);
  assert.equal(allow("10.0.0.2", 300), true);
  assert.equal(allow("10.0.0.1", 1300), true);
});

test("api middleware rejects oversized /api/command bodies with 413 and missing Origin with 403", async () => {
  const handler = api({ SAYDO_LLM_KEY: "test-key" });

  const noOriginReq = Readable.from([Buffer.from("{}")]);
  noOriginReq.method = "POST";
  noOriginReq.url = "/api/command";
  noOriginReq.headers = { host: "localhost:4173" };
  noOriginReq.socket = { remoteAddress: "127.0.0.1" };
  const res403 = mockRes();
  await handler(noOriginReq, res403, () => {});
  assert.equal(res403.status, 403);

  const bigReq = Readable.from([Buffer.alloc(40000, "a")]);
  bigReq.method = "POST";
  bigReq.url = "/api/command";
  bigReq.headers = {
    host: "localhost:4173",
    origin: "http://localhost:4173",
    "content-length": "40000",
  };
  bigReq.socket = { remoteAddress: "127.0.0.1" };
  const res413 = mockRes();
  await handler(bigReq, res413, () => {});
  assert.equal(res413.status, 413);
});
