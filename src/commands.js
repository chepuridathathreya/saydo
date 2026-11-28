export const locales = ["te-IN", "en-IN", "hi-IN", "ta-IN"];
export function day(date = new Date(), offset = 0) {
  const d = new Date(date);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const week = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const teluguWeek = [
  "ఆదివార",
  "సోమవార",
  "మంగళవార",
  "బుధవార",
  "గురువార",
  "శుక్రవార",
  "శనివార",
];
const numbers = [
  "పన్నెండు",
  "పదకొండు",
  "పది",
  "తొమ్మిది",
  "ఎనిమిది",
  "ఏడు",
  "ఆరు",
  "ఐదు",
  "నాలుగు",
  "మూడు",
  "రెండు",
  "ఒకటి",
];
const hourWords = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];
function normalizeClockWords(text) {
  // Recognizers commonly spell the hour and punctuate each letter of AM/PM.
  const normalized = text
    .replace(
      /(?<![a-z])([ap])\s*\.?\s*m\b\.?/gi,
      (_, letter) => letter.toLowerCase() + "m",
    )
    .replace(
      /(\d)\s*(పీ\.?\s*ఎం|ఏ\.?\s*ఎం)/gu,
      (_, hour, marker) => hour + (marker.startsWith("పీ") ? " pm" : " am"),
    );
  return normalized.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?=\s*(?:am|pm)\b)/gi,
    (word) => String(hourWords.indexOf(word.toLowerCase()) + 1),
  );
}
export function parseLocal(input, now = new Date()) {
  let text = normalizeClockWords(input)
    .trim()
    .replace(/[.?!।]+$/u, "")
    .replace(/[౦-౯]/gu, (c) => String(c.charCodeAt(0) - 0xc66));
  let intent = "add",
    date = "",
    time = "";
  if (
    /what.*(today|list)|list.*today|ఈరోజు.*(ఏమి|ఏం|పనులు)|ఈ రోజు.*పనులు/i.test(
      text,
    )
  )
    intent = "list";
  else if (/^(delete|remove)\s|తొలగించు|తీసేయి/i.test(text)) intent = "delete";
  else if (/^mark\s|^complete\s|as done|పూర్తయింది|పూర్తి చేశాను/i.test(text))
    intent = "complete";
  else if (/^(move|reschedule)\s|మార్చు/i.test(text)) intent = "reschedule";
  text = text.replace(
    /^(?:change (?:the )?time to|make (?:it|that))\s+/i,
    "at ",
  );
  const relative =
    /(day after tomorrow|tomorrow|today|tonight|ఎల్లుండి|రేపు|ఈ\s?రోజు|कल|आज|நாளை|இன்று|\bkal\b)/i.exec(
      text,
    );
  if (relative) {
    date = day(
      now,
      /ఎల్లుండి|day after/i.test(relative[0])
        ? 2
        : /రేపు|tomorrow|kal|कल|நாளை/i.test(relative[0])
          ? 1
          : 0,
    );
    text = text.replace(relative[0], " ");
    if (/tonight/i.test(relative[0])) time = "20:00";
  } else {
    const patterns = week.map(
      (name, index) =>
        new RegExp(
          "(?:(?:on |to )?\\b" +
            name +
            "\\b|" +
            teluguWeek[index] +
            "(?:ానికి|ం|ము|ాన)?)",
          "i",
        ),
    );
    const weekday = patterns.findIndex((pattern) => pattern.test(text));
    if (weekday >= 0) {
      date = day(now, (weekday - now.getDay() + 7) % 7 || 7);
      text = text.replace(patterns[weekday], " ");
    }
  }
  text = text.replace(
    /(పన్నెండు|పదకొండు|పది|తొమ్మిది|ఎనిమిది|ఏడు|ఆరు|ఐదు|నాలుగు|మూడు|రెండు|ఒకటి)(?=\s*(?:గంట|కి|కు))/gu,
    (n) => String(12 - numbers.indexOf(n)),
  );
  const part =
    /(सुबह|शाम|रात|காலை|மாலை|ఉదయం|పొద్దున|సాయంత్రం|రాత్రి|మధ్యాహ్నం|morning|evening|afternoon)/i.exec(
      text,
    );
  if (part) text = text.replace(new RegExp("(?:in the )?" + part[0], "i"), " ");
  const clock =
    /(?:\bat\s+)(\d{1,2})(?::(\d{2}))?\s*(am|pm)?|(?<!\d)(\d{1,2})(?::(\d{2}))?\s*(am\b|pm\b|గంటలకు|గంటలకి|గంటకు|కి|కు|बजे|மணிக்கு|baje)|(?<!\d)(\d{1,2}):(\d{2})(?!\d)/i.exec(
      text,
    );
  if (clock) {
    let hour = Number(clock[1] ?? clock[4] ?? clock[7]),
      min = Number(clock[2] ?? clock[5] ?? clock[8] ?? 0);
    const marker = clock[3] || clock[6] || "";
    if (hour <= 23 && min < 60) {
      if (
        /pm|शाम|रात|மாலை|సాయంత్రం|రాత్రి|మధ్యాహ్నం|evening|afternoon/i.test(
          marker + " " + (part?.[0] || ""),
        ) &&
        hour < 12
      )
        hour += 12;
      if (
        /am|सुबह|காலை|ఉదయం|morning/i.test(marker + " " + (part?.[0] || "")) &&
        hour === 12
      )
        hour = 0;
      time = String(hour).padStart(2, "0") + ":" + String(min).padStart(2, "0");
      text = text.replace(clock[0], " ");
    }
  }
  const title = text
    .replace(
      /^(?:remind me to|remind me|add|mark|complete|delete|remove|move|reschedule)\s+/i,
      "",
    )
    .replace(/^(?:the|my)\s+/i, "")
    .replace(/\s+(?:as done|to|on|at)$/i, "")
    .replace(/\s+task$/i, "")
    .replace(
      /(?:గుర్తు చేయి|గుర్తు చెయ్యి|పూర్తయింది|పూర్తి చేశాను|తొలగించు|తీసేయి|మార్చు)$/u,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return { intent, title, date, time, priority: "normal" };
}
export function validSchedule(date, time) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return false;
  const d = new Date(date + "T" + time);
  return Number.isFinite(d.getTime()) && day(d) === date;
}
export function samples(now = new Date()) {
  return [
    ["కరెంట్ బిల్లు కట్టాలి", 0, "18:30"],
    ["అమ్మకు ఫోన్ చేయాలి", 0, "20:00"],
    ["Buy groceries", 1, "09:00"],
    ["బ్యాంకుకి వెళ్ళాలి", 2, "10:30"],
    ["Water the plants", 0, "07:00"],
  ].map(([title, offset, time], i) => ({
    id: "sample-" + i,
    title,
    date: day(now, offset),
    time,
    done: i === 4,
    sample: true,
    priority: "normal",
  }));
}
