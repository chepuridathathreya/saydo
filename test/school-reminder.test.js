import assert from "node:assert/strict";
import test from "node:test";
import { parseLocal } from "../src/commands.js";

test("voice spellings of 6 PM keep the school pickup on the requested day", () => {
  const now = new Date(2026, 10, 28, 20);
  for (const time of ["6pm", "at 6 p.m.", "6 P M", "at six PM"]) {
    const reminder = parseLocal("bring kids from school today " + time, now);
    assert.equal(reminder.date, "2026-11-28", time);
    assert.equal(reminder.time, "18:00", time);
    assert.equal(reminder.title, "bring kids from school", time);
  }
});
