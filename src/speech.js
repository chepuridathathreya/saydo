export function speak(message, locale, after) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    after?.();
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = locale;
  const voice = speechSynthesis
    .getVoices()
    .find((v) => v.lang.startsWith(locale.slice(0, 2)));
  if (voice) utterance.voice = voice;
  let finished = false,
    fallback;
  function finish() {
    if (!finished) {
      finished = true;
      clearTimeout(fallback);
      after?.();
    }
  }
  utterance.onend = finish;
  utterance.onerror = finish;
  // Some Linux browsers never emit onend/onerror when no TTS voice is available.
  fallback = setTimeout(finish, 8000);
  speechSynthesis.speak(utterance);
}

export function recognize(locale, callbacks) {
  const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Engine) return null;
  const engine = new Engine();
  let transcript = "",
    confidence = 1,
    timer,
    stopping = false,
    failed = false,
    cancelled = false;
  engine.lang = locale;
  engine.continuous = true;
  engine.interimResults = true;
  function stop() {
    clearTimeout(timer);
    if (cancelled || failed || stopping) return;
    stopping = true;
    engine.stop();
  }
  engine.onstart = callbacks.started;
  engine.onspeechstart = () => {
    clearTimeout(timer);
    callbacks.activity();
  };
  engine.onspeechend = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, 1500);
  };
  engine.onresult = (e) => {
    callbacks.activity();
    const results = Array.from(e.results);
    transcript = results
      .map((r) => r[0].transcript)
      .join(" ")
      .trim();
    confidence = results.at(-1)[0].confidence;
    callbacks.live(transcript);
    clearTimeout(timer);
    if (results.at(-1)?.isFinal) timer = setTimeout(stop, 1500);
  };
  engine.onerror = (e) => {
    clearTimeout(timer);
    failed = true;
    if (!cancelled) callbacks.error(e.error);
  };
  engine.onend = () => {
    clearTimeout(timer);
    if (cancelled || failed) return;
    if (transcript && !(confidence > 0 && confidence < 0.45))
      callbacks.result(transcript);
    else callbacks.error(transcript ? "unclear" : "empty-result");
  };
  engine.start();
  return {
    stop,
    cancel: () => {
      cancelled = true;
      clearTimeout(timer);
      engine.abort();
    },
  };
}

export async function transcribeClip(clip, locale) {
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": clip.type, "X-Language": locale.slice(0, 2) },
    body: clip,
  });
  if (!response.ok) throw new Error("Transcription failed");
  const { text } = await response.json();
  return text?.trim() || "";
}

export async function recordWhisper(locale, callbacks) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new DOMException("Recording unavailable", "NotSupportedError");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { noiseSuppression: true, echoCancellation: true },
  });
  let recorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch (error) {
    stream.getTracks().forEach((t) => t.stop());
    throw error;
  }
  let chunks = [],
    cancelled = false;
  const release = () => stream.getTracks().forEach((t) => t.stop());
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.onstop = async () => {
    clearTimeout(timeout);
    release();
    if (cancelled) return;
    callbacks.thinking();
    try {
      const text = await transcribeClip(
        new Blob(chunks, { type: recorder.mimeType }),
        locale,
      );
      if (!cancelled && text) callbacks.result(text);
      else if (!cancelled) callbacks.error("no-speech");
    } catch {
      if (!cancelled) callbacks.error("transcription-failed");
    }
  };
  function stop() {
    if (recorder.state === "recording") recorder.stop();
  }
  try {
    recorder.start();
  } catch (error) {
    release();
    throw error;
  }
  const timeout = setTimeout(stop, 30000);
  return {
    stop,
    cancel: () => {
      cancelled = true;
      stop();
      release();
    },
  };
}
