import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Mic,
  Send,
  Check,
  Trash2,
  Bell,
  ChevronDown,
  Volume2,
  VolumeX,
  Clock3,
  Sun,
  CalendarDays,
  CheckCheck,
  Pencil,
  Square,
  Languages,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/noto-sans-telugu";
import { day, locales, parseLocal, samples, validSchedule } from "./commands";
import { speak, recognize, recordWhisper, transcribeClip } from "./speech";
import "./style.css";

const key = "saydo.reminders.v1";
const examples = {
  te: "రేపు ఉదయం 8కి కరెంట్ బిల్లు కట్టాలి",
  en: "Remind me to pay the electricity bill tomorrow at 8 am",
  hi: "कल सुबह 8 बजे बिजली का बिल भरना है",
  ta: "நாளை காலை 8 மணிக்கு மின் கட்டணம் செலுத்த வேண்டும்",
};
const names = ["తెలుగు", "English", "हिन्दी", "தமிழ்"];
function loadTasks() {
  try {
    const raw = localStorage.getItem(key);
    return raw === null
      ? samples()
      : JSON.parse(raw).filter(
          (t) =>
            t.id &&
            typeof t.title === "string" &&
            validSchedule(t.date, t.time),
        );
  } catch {
    return [];
  }
}
function App() {
  const [tasks, updateView] = useState(loadTasks),
    [locale, setLocale] = useState("te-IN"),
    [sound, setSound] = useState(true);
  const [tab, setTab] = useState("today"),
    [draft, setDraft] = useState(null),
    [status, setStatus] = useState(""),
    [phase, setPhase] = useState("idle");
  const [input, setInput] = useState(""),
    [features, setFeatures] = useState({ loading: true }),
    [alerts, setAlerts] = useState([]),
    [clock, setClock] = useState(() => new Date());
  const [permission, setPermission] = useState(
    window.Notification?.permission || "unsupported",
  );
  const [autoPending, setAutoPending] = useState(false);
  const savedRow = useRef(null);
  const [offerClip, setOfferClip] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const mic = useRef(null),
    autotimer = useRef(null),
    serial = useRef(0),
    fallback = useRef(false),
    failures = useRef(0),
    field = useRef(null);
  const current = useRef({});
  current.current = { draft, tasks, locale, sound, features };
  const te = locale === "te-IN",
    tr = (english, telugu) => (te ? telugu : english);
  const reviewPanel = useRef(null);
  const today = day(clock);
  function clearAuto() {
    clearTimeout(autotimer.current);
    setAutoPending(false);
  }
  function interrupt() {
    ++serial.current;
    clearAuto();
    mic.current?.cancel();
    mic.current = null;
    window.speechSynthesis?.cancel();
    setPhase("idle");
  }
  function say(message, language = locale) {
    setStatus(message);
    if (sound) speak(message, language);
  }
  useEffect(() => {
    fetch("/api/features")
      .then((r) => r.json())
      .then(setFeatures)
      .catch(() => setFeatures({}));
    try {
      // Embedded previews can deny access to the serviceWorker property itself.
      navigator.serviceWorker?.register("/sw.js").catch(() => {});
    } catch {}
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => {
      clearInterval(tick);
      clearAuto();
      mic.current?.cancel();
    };
  }, []);
  useEffect(() => {
    function sync(event) {
      if (event.key === key) updateView(loadTasks());
    }
    window.addEventListener("storage", sync);
    try {
      if (localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify(current.current.tasks));
    } catch {
      setSaveError(true);
    }
    return () => window.removeEventListener("storage", sync);
  }, []);
  function setTasks(change) {
    let next;
    try {
      next = change(
        localStorage.getItem(key) === null
          ? current.current.tasks
          : loadTasks(),
      );
      localStorage.setItem(key, JSON.stringify(next));
      setSaveError(false);
    } catch {
      next ??= change(current.current.tasks);
      setSaveError(true);
    }
    current.current.tasks = next;
    updateView(next);
  }
  useEffect(() => {
    const due = current.current.tasks.filter(
      (t) =>
        !t.done &&
        !t.sample &&
        !t.fired &&
        new Date(t.date + "T" + t.time) <= clock,
    );
    if (!due.length) return;
    const ids = new Set(due.map((t) => t.id));
    setTasks((old) =>
      old.map((t) => (ids.has(t.id) ? { ...t, fired: true } : t)),
    );
    setAlerts((old) => [...old, ...due.map((t) => t.title)]);
    if (current.current.sound && !mic.current)
      speak(due.map((t) => t.title).join(". "), current.current.locale);
    if (window.Notification?.permission === "granted")
      for (const t of due) {
        (async () => {
          try {
            const reg = await navigator.serviceWorker?.getRegistration();
            const opts = { body: t.title, tag: t.id };
            if (reg?.active) await reg.showNotification("SayDo", opts);
            else new Notification("SayDo", opts);
          } catch {}
        })();
      }
  }, [clock]);
  async function notifications() {
    if (!window.Notification)
      return setStatus(
        tr(
          "Use this page for reminder alerts.",
          "రిమైండర్ల కోసం ఈ పేజీ తెరిచి ఉంచండి.",
        ),
      );
    try {
      const p = await Notification.requestPermission();
      setPermission(p);
      setStatus(
        p === "granted"
          ? tr(
              "Notifications enabled. Keep SayDo open.",
              "నోటిఫికేషన్లు ప్రారంభమయ్యాయి. SayDo తెరిచి ఉంచండి.",
            )
          : tr(
              "Allow notifications in browser settings.",
              "బ్రౌజర్ సెట్టింగ్స్‌లో నోటిఫికేషన్లను అనుమతించండి.",
            ),
      );
    } catch {
      setStatus(
        tr(
          "Use in-page alerts on this browser.",
          "ఈ బ్రౌజర్‌లో పేజీలోనే రిమైండర్ కనిపిస్తుంది.",
        ),
      );
    }
  }
  const group = (t) =>
    t.done ? "done" : t.date <= today ? "today" : "upcoming";
  const visible = tasks
    .filter((t) => group(t) === tab)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  useEffect(() => {
    if (savedRow.current) {
      document
        .getElementById("reminder-" + savedRow.current)
        ?.scrollIntoView({ block: "nearest" });
      savedRow.current = null;
    }
  }, [tasks, tab]);

  function format(t, lang = locale) {
    if (!validSchedule(t.date, t.time)) return "";
    return new Intl.DateTimeFormat(lang, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(t.date + "T" + t.time));
  }
  function save(d, keepPast = false) {
    if (!d?.title?.trim())
      return setStatus(tr("Enter a task.", "పని పేరు చెప్పండి."));
    const scheduled = ["add", "reschedule"].includes(d.intent);
    if (
      scheduled &&
      (!validSchedule(d.date, d.time) ||
        (!keepPast && new Date(d.date + "T" + d.time) <= new Date()))
    )
      return say(
        tr(
          "Choose a future day and time.",
          "భవిష్యత్తులో ఒక తేదీ, సమయం ఎంచుకోండి.",
        ),
      );
    interrupt();
    if (d.intent === "delete")
      setTasks((old) => old.filter((t) => t.id !== d.id));
    else if (d.intent === "complete")
      setTasks((old) =>
        old.map((t) => (t.id === d.id ? { ...t, done: true } : t)),
      );
    else {
      const item = {
        id:
          d.id ||
          (crypto.randomUUID?.() ??
            Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")),
        title: d.title.trim(),
        date: d.date,
        time: d.time,
        priority: d.priority || "normal",
        done: false,
        sample: false,
        fired: keepPast && new Date(d.date + "T" + d.time) <= new Date(),
      };
      setTasks((old) =>
        d.id ? old.map((t) => (t.id === d.id ? item : t)) : [...old, item],
      );
      savedRow.current = item.id;
      setTab(group(item));
    }
    setDraft(null);
    setInput("");
    say(response(d.language || locale, "saved"), d.language || locale);
  }
  function cancel() {
    interrupt();
    setDraft(null);
    setInput("");
    setStatus(tr("Cancelled.", "రద్దు చేశాం."));
  }
  function edit(d) {
    clearAuto();
    setDraft(d);
  }
  function response(lang, kind) {
    const lines = {
      te: [
        "సేవ్ చేశాం.",
        "సరేనా?",
        "ఏ రోజు, ఏ సమయానికి గుర్తు చేయాలి?",
        "ఈ రోజు పనులు లేవు.",
      ],
      en: [
        "Done.",
        "Is that right?",
        "Which day and time should I use?",
        "No tasks today.",
      ],
      hi: [
        "हो गया।",
        "क्या यह सही है?",
        "किस दिन और कितने बजे याद दिलाऊँ?",
        "आज कोई काम नहीं है।",
      ],
      ta: [
        "முடிந்தது.",
        "சரியா?",
        "எந்த நாள், எத்தனை மணிக்கு நினைவூட்ட வேண்டும்?",
        "இன்று பணிகள் இல்லை.",
      ],
    };
    return (lines[lang.slice(0, 2)] || lines.en)[
      ["saved", "confirm", "missing", "empty"].indexOf(kind)
    ];
  }
  function review(d, voice) {
    setDraft(d);
    setPhase("idle");
    const lang = d.language || locale,
      scheduled = ["add", "reschedule"].includes(d.intent);
    const ready = !scheduled || validSchedule(d.date, d.time);
    const isPast =
      scheduled && ready && new Date(d.date + "T" + d.time) <= new Date();
    const question = isPast
      ? tr(
          "That time has passed. Keep it in Today or choose a later time.",
          "ఆ సమయం గడిచింది. ఈరోజు జాబితాలో ఉంచండి లేదా సమయం మార్చండి.",
        )
      : !ready && d.date && !d.time
        ? {
            "te-IN": "ఎన్ని గంటలకు గుర్తు చేయాలి?",
            "en-IN": "What time should I remind you?",
            "hi-IN": "कितने बजे याद दिलाऊँ?",
            "ta-IN": "எத்தனை மணிக்கு நினைவூட்ட வேண்டும்?",
          }[lang]
        : response(lang, ready ? "confirm" : "missing");
    const msg = [
      d.intent === "delete"
        ? tr("Delete", "తొలగించు")
        : d.intent === "complete"
          ? tr("Complete", "పూర్తి చేయి")
          : "",
      d.title,
      scheduled ? format(d, lang) : "",
      question,
    ]
      .filter(Boolean)
      .join(" · ");
    setStatus(msg);
    const version = serial.current;
    if (voice === "recording") {
      if (
        d.intent === "add" &&
        ready &&
        new Date(d.date + "T" + d.time) > new Date()
      ) {
        setAutoPending(true);
        autotimer.current = setTimeout(() => {
          if (serial.current === version) save(d);
        }, 3000);
      }
      if (sound) speak(msg, lang);
      return;
    }
    function follow() {
      if (
        serial.current !== version ||
        !voice ||
        features.localWhisper ||
        fallback.current
      )
        return;
      listen(d, ready && d.intent === "add");
    }
    if (sound) speak(msg, lang, follow);
    else follow();
  }
  async function command(raw, voice = false, pendingAdd = null) {
    const phrase = raw.trim();
    if (!phrase) return;
    let previous = current.current.draft;
    if (pendingAdd && previous === pendingAdd) {
      const next = parseLocal(phrase);
      const independent =
        next.intent === "add" &&
        next.title &&
        next.title !== previous.title &&
        validSchedule(next.date, next.time) &&
        !/^(?:change|instead|make it|actually|no\b)/i.test(phrase);
      if (
        independent &&
        new Date(previous.date + "T" + previous.time) > new Date()
      ) {
        save(previous);
        previous = null;
      }
    }
    interrupt();
    const version = serial.current;
    if (
      previous &&
      /^(yes|save|confirm|అవును|సరే|हाँ|ஆம்)[.!।]?$/iu.test(phrase)
    )
      return save(previous);
    if (previous && /^(no|cancel|లేదు|వద్దు|नहीं|இல்லை)[.!।]?$/iu.test(phrase))
      return cancel();
    setPhase("thinking");
    setInput(phrase);
    let action,
      ai = false;
    if (features.llm) {
      try {
        const res = await fetch("/api/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phrase,
            locale,
            today: day(),
            localTime: new Date().toTimeString().slice(0, 5),
            draft: previous,
            tasks: tasks.slice(-50).map((t) => t.title.slice(0, 120)),
          }),
        });
        if (!res.ok) throw Error();
        action = await res.json();
        if (
          ![
            "add",
            "complete",
            "delete",
            "reschedule",
            "list",
            "unclear",
          ].includes(action.intent) ||
          typeof action.title !== "string"
        )
          throw Error();
        ai = true;
      } catch {}
    }
    if (version !== serial.current) return;
    if (!ai) {
      action = parseLocal(phrase);
      if (previous?.time && /^[ap]\s*\.?\s*m\.?[.!?]?$/i.test(phrase)) {
        const [hour, minute] = previous.time.split(":");
        action.time =
          String((Number(hour) % 12) + (/^p/i.test(phrase) ? 12 : 0)).padStart(
            2,
            "0",
          ) +
          ":" +
          minute;
      }
      if (
        previous &&
        !action.date &&
        !action.time &&
        /^\d{1,2}(?:\s*(?:am|pm))?$/i.test(phrase)
      )
        action = parseLocal("at " + phrase);
    }
    setPhase("idle");
    setInput("");
    const lang = locales.includes(action.language)
      ? action.language
      : /[ఀ-౿]/u.test(phrase)
        ? "te-IN"
        : /[ऀ-ॿ]/u.test(phrase)
          ? "hi-IN"
          : /[஀-௿]/u.test(phrase)
            ? "ta-IN"
            : /[a-z]/i.test(phrase)
              ? "en-IN"
              : locale;
    if (action.intent === "unclear")
      return say(tr("Please say that again.", "మళ్ళీ చెప్పండి."));
    if (previous) {
      if (!ai && !action.date && !action.time)
        return say(
          tr(
            "Say the new day or time, or edit the fields below.",
            "కొత్త తేదీ లేదా సమయం చెప్పండి, లేదా కింద మార్చండి.",
          ),
        );
      return review(
        {
          ...previous,
          title: ai && action.title ? action.title : previous.title,
          date: action.date || previous.date,
          time: action.time || previous.time,
          language: lang,
        },
        voice,
      );
    }
    if (action.intent === "list") {
      setTab("today");
      const listed = tasks.filter((t) => !t.done && t.date === today);
      return say(
        listed.map((t) => t.title + " " + t.time).join(", ") ||
          response(lang, "empty"),
        lang,
      );
    }
    if (action.intent !== "add") {
      const query = action.title.toLocaleLowerCase().trim();
      const matches = tasks.filter(
        (t) =>
          (!t.done || action.intent === "delete") &&
          query &&
          t.title.toLocaleLowerCase().includes(query),
      );
      if (matches.length !== 1)
        return say(
          tr(
            "Use the task’s full name, or select it in the list.",
            "పని పూర్తి పేరు చెప్పండి లేదా జాబితాలో ఎంచుకోండి.",
          ),
        );
      const t = matches[0];
      return review(
        {
          ...t,
          intent: action.intent,
          date: action.date || t.date,
          time: action.time || t.time,
          language: lang,
        },
        voice,
      );
    }
    if (!action.title.trim())
      return say(tr("What should I remind you about?", "ఏ పని గుర్తు చేయాలి?"));
    review(
      { ...action, language: lang, transcript: voice ? phrase : "" },
      voice,
    );
  }
  async function listen(d = null, auto = false) {
    const pendingAdd = autoPending && !d ? current.current.draft : null;
    interrupt();
    const version = serial.current;
    const active = () => version === serial.current;
    let recording = false;
    const cb = {
      started: () => {
        if (!active()) return;
        setPhase("listening");
        if (auto)
          autotimer.current = setTimeout(() => {
            if (active()) save(d);
          }, 3000);
      },
      activity: clearAuto,
      live: (text) => {
        if (active()) setInput(text);
      },
      thinking: () => {
        if (active()) setPhase("thinking");
      },
      result: (text) => {
        if (active()) {
          mic.current = null;
          failures.current = 0;
          command(text, recording ? "recording" : "browser", pendingAdd);
        }
      },
      error: (reason) => {
        if (!active()) return;
        mic.current = null;
        setPhase("idle");
        clearAuto();
        failures.current++;
        setOfferClip(
          features.localWhisper &&
            [
              "not-allowed",
              "mic-unavailable",
              "audio-capture",
              "aborted",
            ].includes(reason),
        );
        const messages = {
          "not-allowed": tr(
            "Microphone access was blocked. Open SayDo in your browser and allow the microphone in site settings.",
            "మైక్ అనుమతి లేదు. బ్రౌజర్‌లో SayDo తెరిచి సైట్ సెట్టింగ్స్‌లో మైక్ అనుమతించండి.",
          ),
          "audio-capture": tr(
            "The browser couldn’t open your microphone. Check the input device in Sound settings.",
            "మైక్ తెరవలేకపోయాం. సౌండ్ సెట్టింగ్స్‌లో ఇన్‌పుట్ పరికరాన్ని చూడండి.",
          ),
          "transcription-failed": tr(
            "Recording finished, but transcription failed. Please try another short recording.",
            "రికార్డింగ్ పూర్తయింది, కానీ మాటలను టెక్స్ట్‌గా మార్చలేకపోయాం. మరోసారి ప్రయత్నించండి.",
          ),
          "mic-unavailable": tr(
            "This preview cannot access a microphone. Open the local SayDo address in a browser window and allow microphone access.",
            "ఈ ప్రివ్యూలో మైక్ అందుబాటులో లేదు. SayDo చిరునామాను బ్రౌజర్‌లో తెరిచి మైక్ అనుమతించండి.",
          ),
          network: tr(
            "The speech service could not be reached. If you’re in VS Code, open this address in Chrome and try again.",
            "స్పీచ్ సేవకు కనెక్ట్ కాలేదు. VS Code వాడుతుంటే ఈ చిరునామాను Chrome లో తెరవండి.",
          ),
          "service-not-allowed": tr(
            "This browser blocked the speech service. Open this address in an external browser.",
            "ఈ బ్రౌజర్ స్పీచ్ సేవను అనుమతించలేదు. ఈ చిరునామాను వేరే బ్రౌజర్‌లో తెరవండి.",
          ),
          "language-not-supported": tr(
            "This speech service does not support the selected language. Try another browser or keyboard dictation.",
            "ఈ స్పీచ్ సేవలో ఎంచుకున్న భాష అందుబాటులో లేదు. వేరే బ్రౌజర్ లేదా కీబోర్డ్ మైక్ వాడండి.",
          ),
          "no-speech": tr(
            "No speech was detected. Check your input device and speak when Listening appears.",
            "మాటలు వినిపించలేదు. మీ మైక్ ఎంచుకుని వింటున్నాను అని కనిపించగానే మాట్లాడండి.",
          ),
          "empty-result": tr(
            "The browser ended listening before returning any words. Try this address in an external browser.",
            "మాటలు అందకముందే బ్రౌజర్ మైక్ ఆపింది. ఈ చిరునామాను వేరే బ్రౌజర్‌లో తెరవండి.",
          ),
          unclear: tr(
            "Couldn’t hear clearly. Speak again or type below.",
            "స్పష్టంగా వినిపించలేదు. మళ్ళీ చెప్పండి లేదా టైప్ చేయండి.",
          ),
        };
        let message =
          messages[reason] ||
          tr(
            "Voice input stopped. Try again or type below.",
            "మైక్ ఆగింది. మళ్ళీ ప్రయత్నించండి లేదా టైప్ చేయండి.",
          );
        if (
          features.whisper &&
          !features.localWhisper &&
          !fallback.current &&
          reason !== "not-allowed"
        ) {
          fallback.current = true;
          message +=
            " " +
            tr(
              "Tap the mic again to record with Whisper.",
              "Whisper వాడటానికి మైక్ మళ్ళీ నొక్కండి.",
            );
        }
        setStatus(message);
        if (failures.current >= 2 || reason === "not-allowed")
          field.current?.focus();
      },
    };
    setInput("");
    setPhase("opening");
    setStatus("");
    try {
      let handle =
        !features.localWhisper && !fallback.current && recognize(locale, cb);
      if (!handle && features.whisper) {
        recording = true;
        setStatus(tr("Speak, then tap stop.", "చెప్పిన తర్వాత ఆపు నొక్కండి."));
        handle = await recordWhisper(locale, cb);
        if (active()) {
          setPhase("listening");
          setOfferClip(false);
        }
      }
      if (!active()) {
        handle?.cancel();
        return;
      }
      if (!handle) {
        setPhase("idle");
        setStatus(
          tr(
            "Voice input is unavailable here. Type below or use keyboard dictation.",
            "ఈ బ్రౌజర్‌లో మైక్ అందుబాటులో లేదు. కింద టైప్ చేయండి లేదా కీబోర్డ్ మైక్ వాడండి.",
          ),
        );
        field.current?.focus();
        return;
      }
      mic.current = handle;
    } catch (e) {
      cb.error(
        {
          NotSupportedError: "mic-unavailable",
          NotAllowedError: "not-allowed",
          SecurityError: "not-allowed",
          NotFoundError: "audio-capture",
          NotReadableError: "audio-capture",
        }[e.name] || "aborted",
      );
    }
  }
  async function readClip(event) {
    const clip = event.target.files?.[0];
    event.target.value = "";
    if (!clip) return;
    if (clip.size > 8000000)
      return setStatus(
        tr("Choose a clip under 8 MB.", "8 MB లోపు ఆడియో ఎంచుకోండి."),
      );
    interrupt();
    const version = serial.current;
    setPhase("thinking");
    try {
      const text = await transcribeClip(clip, locale);
      if (serial.current !== version) return;
      if (text) return command(text, "recording");
      setStatus(
        tr(
          "No speech was detected in this clip.",
          "ఈ ఆడియోలో మాటలు వినిపించలేదు.",
        ),
      );
    } catch {
      if (serial.current === version)
        setStatus(
          tr(
            "Couldn’t read this clip. Try a WAV or WebM recording.",
            "ఆడియో చదవలేకపోయాం. WAV లేదా WebM ఫైల్ ఎంచుకోండి.",
          ),
        );
    }
    if (serial.current === version) setPhase("idle");
  }
  const tabInfo = [
    ["today", Sun, tr("Today", "ఈరోజు")],
    ["upcoming", CalendarDays, tr("Upcoming", "రాబోయేవి")],
    ["done", CheckCheck, tr("Done", "పూర్తయినవి")],
  ];
  const pastDraft =
    draft &&
    ["add", "reschedule"].includes(draft.intent) &&
    validSchedule(draft.date, draft.time) &&
    new Date(draft.date + "T" + draft.time) <= clock;
  const reviewKey = draft ? [draft.intent, draft.id].join("/") : "";
  useEffect(() => {
    if (reviewKey) reviewPanel.current?.scrollIntoView({ block: "nearest" });
  }, [reviewKey]);
  const example = examples[locale.slice(0, 2)];
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <span className="logo">
              <AudioLines />
            </span>
            SayDo
          </div>
          <div className="settings">
            <label className="language">
              <Languages size={18} />
              <select
                aria-label="Voice language"
                value={locale}
                onChange={(e) => {
                  interrupt();
                  setLocale(e.target.value);
                  document.documentElement.lang = e.target.value;
                  setStatus("");
                  fallback.current = false;
                }}
              >
                {locales.map((l, i) => (
                  <option key={l} value={l}>
                    {names[i]}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <button
              className="icon"
              aria-label={
                sound ? "Mute spoken replies" : "Enable spoken replies"
              }
              aria-pressed={sound}
              onClick={() => {
                if (sound) window.speechSynthesis?.cancel();
                setSound(!sound);
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="intro">
          <div className="date">
            <span />
            {new Intl.DateTimeFormat(locale, {
              weekday: "long",
              month: "long",
              day: "numeric",
            }).format(clock)}
          </div>
          <h1>{tr("My reminders", "నా రిమైండర్లు")}</h1>
        </div>
        {alerts.length > 0 && (
          <div className="alert" role="alert">
            <Bell />
            {alerts.join(" · ")}
            <button onClick={() => setAlerts([])}>
              {tr("Dismiss", "సరే")}
            </button>
          </div>
        )}
        <div className="workspace">
          <section className="studio">
            <div className="studioTop">
              <span className="smallLogo">
                <AudioLines />
              </span>
              <span>SayDo Voice</span>
            </div>
            <h2>{tr("What’s on your mind?", "ఏ పని గుర్తు చేయాలి?")}</h2>
            <button
              className="example"
              onClick={() => {
                interrupt();
                setDraft(null);
                setInput(example);
                field.current?.focus();
              }}
            >
              {tr("Try saying", "ఇలా చెప్పండి")}
              <br />“{example}”
            </button>
            <div className="micWrap">
              <div className="wave" aria-hidden="true">
                {Array.from({ length: 49 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      height: 8 + Math.abs(Math.sin(i * 1.7)) * 28 + "px",
                    }}
                  />
                ))}
              </div>
              <button
                className={"mic " + phase}
                disabled={
                  features.loading ||
                  phase === "thinking" ||
                  phase === "opening"
                }
                aria-label={
                  phase === "listening" ? "Stop listening" : "Start microphone"
                }
                onClick={() =>
                  phase === "listening" ? mic.current?.stop() : listen()
                }
              >
                {phase === "listening" ? <Square /> : <Mic />}
              </button>
            </div>
            <strong className="micLabel">
              {phase === "listening"
                ? tr("Listening…", "వింటున్నాను…")
                : phase === "opening"
                  ? tr("Opening microphone…", "మైక్ తెరుస్తున్నాం…")
                  : phase === "thinking"
                    ? tr("Thinking…", "ఆలోచిస్తున్నాను…")
                    : tr("Tap to speak", "మాట్లాడటానికి నొక్కండి")}
            </strong>
            <p className="micFeedback" role="status">
              {status}
            </p>
            {offerClip && (
              <label className="clipUpload">
                {tr(
                  "Use a voice clip (up to 30 seconds)",
                  "ఆడియో ఫైల్ ఎంచుకోండి (30 సెకన్ల వరకు)",
                )}
                <input
                  type="file"
                  accept=".wav,.webm,.ogg,.mp3,.m4a,.mp4"
                  onChange={readClip}
                  disabled={phase === "thinking"}
                />
              </label>
            )}
            <form
              className="entry"
              onSubmit={(e) => {
                e.preventDefault();
                command(input);
              }}
            >
              <input
                ref={field}
                aria-label="Command"
                placeholder={tr(
                  "Or type a reminder…",
                  "లేదా ఇక్కడ టైప్ చేయండి…",
                )}
                value={input}
                onChange={(e) => {
                  interrupt();
                  setInput(e.target.value);
                }}
              />
              <button
                disabled={!input.trim() || phase === "thinking"}
                aria-label="Send command"
              >
                <Send size={18} />
              </button>
            </form>
          </section>
          <section className="agenda">
            <div className="agendaTitle">
              <h2>{tr("Task list", "పనుల జాబితా")}</h2>
              <button
                className="icon notify"
                title={tr("Browser notifications", "నోటిఫికేషన్లు")}
                aria-label="Browser notifications"
                aria-pressed={permission === "granted"}
                onClick={notifications}
              >
                <Bell size={20} />
              </button>
            </div>
            <div className="tabs">
              {tabInfo.map(([id, Icon, label]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                >
                  <Icon size={16} />
                  {label}{" "}
                  <small>{tasks.filter((t) => group(t) === id).length}</small>
                </button>
              ))}
            </div>
            <div className="rows">
              {visible.map((t) => (
                <article key={t.id} id={"reminder-" + t.id}>
                  <button
                    className={"check " + (t.done ? "checked" : "")}
                    aria-label={(t.done ? "Reopen " : "Complete ") + t.title}
                    onClick={() =>
                      setTasks((old) =>
                        old.map((item) =>
                          item.id === t.id
                            ? { ...item, done: !item.done }
                            : item,
                        ),
                      )
                    }
                  >
                    {t.done && <Check size={15} />}
                  </button>
                  <div className="task">
                    <strong>{t.title}</strong>
                    <div>
                      <Clock3 size={14} />
                      {format(t)}
                      {t.sample && <small>{tr("Sample", "నమూనా")}</small>}
                    </div>
                  </div>
                  <div className="actions">
                    <button
                      aria-label={"Edit " + t.title}
                      disabled={t.done}
                      onClick={() => {
                        interrupt();
                        review({ ...t, intent: "reschedule" }, false);
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      aria-label={"Delete " + t.title}
                      onClick={() => {
                        interrupt();
                        review({ ...t, intent: "delete" }, false);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              ))}
              {!visible.length && (
                <p className="empty">
                  {tr("No reminders here yet.", "ఇక్కడ ఇంకా రిమైండర్లు లేవు.")}
                </p>
              )}
            </div>
            <p className="foot">
              <Bell size={15} />
              {tr(
                "Keep SayDo open to receive reminders.",
                "రిమైండర్ల కోసం SayDo తెరిచి ఉంచండి.",
              )}
            </p>
          </section>
        </div>
        {draft && (
          <section className="review" ref={reviewPanel} onFocus={clearAuto}>
            <h2>
              {draft.intent === "delete"
                ? tr("Delete reminder?", "రిమైండర్ తొలగించాలా?")
                : draft.intent === "complete"
                  ? tr("Mark complete?", "పూర్తయినట్లు గుర్తించాలా?")
                  : tr("Check your reminder", "రిమైండర్ సరిచూసుకోండి")}
            </h2>
            {draft.transcript && (
              <p>
                {tr("Heard", "విన్నది")} “{draft.transcript}”
              </p>
            )}
            {["add", "reschedule"].includes(draft.intent) ? (
              <div className="fields">
                {[
                  ["title", "text", tr("Task", "పని")],
                  ["date", "date", tr("Day", "తేదీ")],
                  ["time", "time", tr("Time", "సమయం")],
                ].map(([k, type, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      type={type}
                      value={draft[k] || ""}
                      onChange={(e) => {
                        interrupt();
                        edit({ ...draft, [k]: e.target.value });
                      }}
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p>{draft.title}</p>
            )}
            {autoPending && (
              <p role="status">
                {tr(
                  "Saving in 3 seconds. Select a field to edit or Cancel to discard.",
                  "3 సెకన్లలో సేవ్ అవుతుంది. మార్చడానికి ఫీల్డ్ ఎంచుకోండి లేదా రద్దు నొక్కండి.",
                )}
              </p>
            )}
            {["add", "reschedule"].includes(draft.intent) &&
              !validSchedule(draft.date, draft.time) && (
                <p>
                  {tr(
                    "Choose a future date and time to save this reminder.",
                    "సేవ్ చేయడానికి భవిష్యత్తులో ఒక తేదీ, సమయం ఎంచుకోండి.",
                  )}
                </p>
              )}
            {pastDraft && (
              <p>
                {format(draft)} ·{" "}
                {tr(
                  "That time has passed. You can keep this task in Today without an alert or schedule it for tomorrow.",
                  "ఈ సమయం గడిచింది. అలర్ట్ లేకుండా ఈరోజు జాబితాలో ఉంచండి లేదా రేపటికి మార్చండి.",
                )}
              </p>
            )}
            <div className="buttons">
              <button onClick={() => save(draft, Boolean(pastDraft))}>
                <Check size={17} />
                {pastDraft
                  ? tr("Keep in Today", "ఈరోజు జాబితాలో ఉంచు")
                  : draft.intent === "delete"
                    ? tr("Delete reminder", "రిమైండర్ తొలగించు")
                    : draft.intent === "add"
                      ? tr("Save reminder", "రిమైండర్ సేవ్ చేయి")
                      : tr("Confirm", "నిర్ధారించు")}
              </button>
              {pastDraft && (
                <button
                  onClick={() => save({ ...draft, date: day(new Date(), 1) })}
                >
                  {tr("Tomorrow", "రేపు")} · {draft.time}
                </button>
              )}
              <button onClick={cancel}>{tr("Cancel", "రద్దు")}</button>
              <button
                aria-label="Speak a correction"
                onClick={() =>
                  phase === "listening" ? mic.current?.stop() : listen(draft)
                }
              >
                <Mic size={17} />
                {tr("Speak", "చెప్పండి")}
              </button>
            </div>
          </section>
        )}

        {saveError && (
          <p role="alert">
            Browser storage is unavailable. Changes will last for this session.
          </p>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
