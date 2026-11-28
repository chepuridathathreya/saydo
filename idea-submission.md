# SayDo: To-Do List via Voice

## 1. The Idea

**The problem:**
Most of us don't forget tasks because we're lazy. We forget them because writing them down is a hassle. A thought like "I need to email the professor" or "buy milk" shows up while we're walking, cooking, driving or in the middle of something else. To save it, we have to unlock the phone, open a to-do app, tap "add", type the task, and maybe set a date. By then the thought is gone, or we tell ourselves we'll do it later and never do. So tasks stay in our heads, we get stressed, and we miss deadlines.

**Who has it, where and how often:**
Almost everyone has this problem, but it hurts most for:
- Students juggling assignments, exams and club work
- Working people who are always in meetings or on the move
- Busy parents and people with hands full (cooking, driving, carrying things)
- People who find typing slow or difficult, such as those with dyslexia or visual impairment

It happens many times a day. Every time a new task pops into our head, we face the same annoying typing step. Most people have probably lost at least a few small tasks every week this way.

**The voice-first product:**
A to-do list app you control with your voice. You say, "Remind me to submit the physics record tomorrow at 5 pm," and the app:
1. Listens and converts speech to text.
2. Understands the task, date and time by itself.
3. Adds the task to your list and sets a reminder.

You can also say "mark the milk task as done", "what's on my list today?" or "move my meeting to Friday". No typing, no forms. The screen only shows your list, and you could speak a whole list in ten seconds. If the app misunderstands, you can fix it quickly with a tap.

**Why voice comes first:**
Speaking is the fastest and most natural way we communicate. We talk at about 130 words per minute but type at maybe 40 on a phone. Voice also works when our hands and eyes are busy, which is exactly when we think of tasks. If capturing a task takes two seconds, people will actually do it, and that's what makes a to-do app useful. Most apps treat voice as an extra feature hidden somewhere. I want to flip that: voice is the main way to use the app, typing is the backup.

---

## 2. Prompt for the AI App Builder

Build a working web app prototype called **"SayDo"**, a to-do list that you control mainly with your voice. It should work on a phone browser first and also on desktop. Keep the design clean, with big buttons and large text.

**Users**
- Students who need to remember assignments and exams
- Busy working people and parents who have their hands full (cooking, driving, walking)
- People who find typing slow or hard
- Many users in India who mix English with Hindi, Tamil, Telugu etc. in one sentence (like "kal 5 baje physics record submit karna hai")

**Main screen**
- The task list, split into Today, Upcoming and Done
- One very large microphone button at the bottom center
- A small text box under it as a backup for typing
- A live transcript line that shows what the app is hearing while the user speaks

**Voice flow, step by step**
1. The user taps the mic. The button pulses and shows "Listening…".
2. The browser's Web Speech API converts speech to text and shows it live on screen.
3. When the user pauses for about 1.5 seconds, the app stops listening and shows "Thinking…".
4. The text is sent to an AI model, which returns structured JSON: intent (add, complete, delete, reschedule, list), task title, date, time, priority.
5. The app shows a confirmation card with the task, date and time. Example: "Submit physics record, tomorrow 5:00 PM".
6. The app speaks back using text-to-speech: "Got it. Submit physics record, tomorrow at 5 PM. Should I save it?"
7. The user says "yes" or just waits 3 seconds and it auto-saves. Saying "no" or "change time to 6" edits the card.
8. The task appears in the list and a reminder is set.

**Commands it must understand**
- Add: "Remind me to buy milk tonight"
- Complete: "Mark milk as done"
- Reschedule: "Move my meeting to Friday"
- Delete: "Remove the gym task"
- Ask: "What's on my list today?" (the app reads the tasks out loud)

**What the app says back**
Short, friendly and clear, never more than two sentences. Examples:
- "Added. Buy milk, today at 8 PM."
- "You have 3 tasks today. First, submit physics record at 5 PM."
- "Done. I marked milk as complete."
- Always use the same language the user spoke in.

**Handling noise, accents and mixed languages**
- **Noise:** Turn on the browser's noise suppression and echo cancellation. If the speech confidence is low or the text makes no sense, don't save anything. Say: "I couldn't catch that clearly. Could you say it again?" and show the typing box.
- **Accents:** Always show the confirmation card before saving, so mistakes are caught. Let the user tap any word on the card to fix it. Let the user pick their accent or region (for example English-India) in settings.
- **Mixed languages:** Allow the user to choose one or more languages (English, Hindi, Tamil, Telugu). The AI model should understand code-mixed sentences like Hinglish and extract the task correctly. Save the task in the user's own words, and reply in the language they used most.
- **Fallbacks:** If voice fails twice in a row, automatically switch to the text box. If the mic permission is denied, show a simple message explaining how to enable it.
- **Unclear dates:** If the user says only "remind me to call mom," ask: "When should I remind you?" instead of guessing.

**Technical notes**
- Use React, the Web Speech API for speech-to-text and text-to-speech, and an LLM API for understanding commands.
- Save tasks in localStorage so no login is needed for the prototype.
- Use browser notifications for reminders.
- Include 5 sample tasks so the app doesn't look empty on first open.

**Goal of the prototype:** a person should be able to add a task in under 5 seconds just by speaking, with no typing.

---

## 3. Impact

**Who benefits:**
The first people to benefit are students and busy working people, because they get new tasks all day and have no free hand or time to type. Parents and people cooking or travelling also benefit, since their hands and eyes are busy. The biggest gain is for people who find typing hard, such as those with dyslexia, low vision or limited English typing skills. Because the app understands mixed languages like Hinglish, it also helps people who normally feel left out by English-only apps.

**What changes for them:**
Today, a task either gets typed after a lot of effort or gets forgotten. If my idea works, saving a task takes about 3 seconds and one sentence. People stop carrying a long list of "don't forget" items in their head, so they feel calmer. They miss fewer deadlines, remember small things like buying something or calling someone, and don't have to stop what they're doing. Over time, the to-do list becomes a habit instead of something people download and delete after a week.

**How we'd know it's working:**
1. **Time to add a task:** under 5 seconds by voice, compared with 20 to 30 seconds by typing.
2. **Accuracy:** at least 90% of tasks saved correctly on the first try, including with accents, noise and mixed languages. Measured by how often users have to edit the confirmation card.
3. **Daily use:** tasks added per person per day, and whether they still use the app after 2 to 4 weeks (retention).
4. **Missed tasks:** a quick survey, "how many tasks did you forget this week?", before and after using the app.
5. **Voice vs typing:** if most tasks are added by voice and not through the backup text box, voice-first is the right choice.
6. **User feedback:** comments like "I use it while cooking" or "it understood my Hindi and English mix".
