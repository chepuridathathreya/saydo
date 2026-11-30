# SayDo

SayDo is a Telugu-first voice reminder prototype for Scaler’s Everyday access track. It uses React, Vite, the Web Speech API, an optional server-side LLM command parser, localStorage, and browser notifications.

> 🎙️ Most of the prompts used to build SayDo were spoken, not typed, using [Wispr Flow](https://wisprflow.ai) Pro.

## Run with Docker Compose (recommended)

No `.env` file or API keys are required. Running Docker Compose builds the app, installs `faster-whisper` and `ffmpeg`, downloads the local Whisper models into the image (`ukta-app/whisper-telugu-ct2` for Telugu and `Systran/faster-whisper-small` for English/Hindi/Tamil), and starts SayDo:

```bash
docker compose up --build
```

Then open `http://localhost:4173` in Chrome/Edge/Firefox (`localhost` is treated as a secure context so microphone access works).

## Run locally without Docker

Use Node.js 20.19 or newer. Run `npm install` and `npm run dev`, then open the localhost address printed by Vite. To test the compiled app, run `npm run build` and `npm run preview`. Both commands that serve the app include the API middleware. Hosting only the files in dist provides the browser-only experience.

To download the local Whisper models for a non-Docker setup:

```bash
python3 -m venv .venv
.venv/bin/pip install faster-whisper numpy
.venv/bin/python server/fetch_models.py models
```

Then copy `.env.example` to `.env.local` and point `SAYDO_LOCAL_PYTHON`, `SAYDO_LOCAL_MODEL`, and `SAYDO_LOCAL_TELUGU_MODEL` to `.venv/bin/python`, `models/whisper-small`, and `models/telugu-small`.

## Try a reminder

Choose Telugu, tap the microphone, and say “రేపు ఉదయం 8కి కరెంట్ బిల్లు కట్టాలి”. Review the title, day, and time. Say “అవును” or press Save reminder. With browser voice recognition, a complete new reminder also saves after the confirmation has been read and three seconds have passed without speech. Editing the draft pauses this timer. You can type into the same command box.

Switch to English to try “Remind me to buy milk tomorrow at 8 pm”, “Move milk to Friday”, “Mark milk as done”, or “Remove milk”. The list also supports manual completion, editing, and deletion. Five labelled sample tasks illustrate the list and do not trigger alerts.

## Connect speech and language models

Set model options in `.env.local` using `.env.example` as a reference, then restart Vite. Enter a server-side LLM key or a local chat-completions endpoint and model that supports JSON responses. When configured, the endpoint receives the transcript, local date and time, pending draft, and task names to resolve commands. Keys stay on the server. Without a configured or reachable endpoint, a limited local date-and-command parser handles common phrases.

On this Ubuntu setup, SayDo uses the faster-whisper interpreter and models from the live-subtitles project through SAYDO_LOCAL_PYTHON, SAYDO_LOCAL_MODEL, and SAYDO_LOCAL_TELUGU_MODEL. Tap the mic, speak, and tap the square to finish. The recorder also ends after 30 seconds. The local server uses ffmpeg and the selected CPU model to transcribe the clip. A complete new voice reminder auto-saves after three seconds. Tap Save reminder to save immediately, or select a field to pause and edit. Later dates appear in Upcoming and today’s reminders appear in Today. If the spoken time has already passed, the card shows the transcript and lets you keep the task in Today without an alert or schedule it for the same time tomorrow. If the preview blocks microphone access, the app also accepts a short audio file.

On installations without local models, for the optional Whisper fallback, point SAYDO_WHISPER_URL at a running OpenAI-compatible audio transcription endpoint serving a multilingual Whisper model and set its model name. If native recognition is missing, the mic records directly for Whisper. Following a recognition error, tap the mic again to use Whisper. Tap stop to send the recording. A native microphone permission denial offers typing instead.

## Demo environment

Use localhost on the demo computer or HTTPS on the phone. Browser microphone recognition and Telugu readback depend on browser and installed voice support. Use the notification bell to grant permission. Keep the page running for timed reminders. If you reopen it later, it surfaces overdue reminders. Tasks are stored in the current browser profile.
