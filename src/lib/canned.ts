// Answers used when the agent is offline (no OPENAI_API_KEY) or a request fails, so the demo still
// reads well. Keyed by the chip text.
const CANNED: Record<string, string> = {
  "Why is this flagged?": "Dad's resting heart rate has climbed for 5 days, from his usual 64 to 72 today. His watch hasn't logged an irregular rhythm, and his sleep and steps are steady, so this isn't urgent. It's still worth a check with Dr. Lee, since he takes Lisinopril for blood pressure.",
  "What should I ask Dr. Lee?": "Ask what could be raising his resting heart rate, whether any of his medications should change, and when to check it again. They're already in the visit brief.",
  "What changed on Nov 24?": "Nothing else in his data changed that day. Sleep, steps and blood oxygen stayed in his usual range, and the watch didn't log a fall or an irregular rhythm.",
  "What will Dr. Lee check?": "A cardiology follow-up usually covers the heart rate trend, a blood pressure check and maybe an ECG. I'll attach his heart rate chart so Dr. Lee sees it before the visit.",
  "Could it be a video visit?": "Dr. Lee's Zocdoc times are in person only for follow-ups. I can look for a video visit with another in-network cardiologist if that's easier.",
  "Why is the copay $4.00?": "That's his Blue Shield PPO copay for a 30-day supply of generic Lisinopril at Walgreens. A 90-day supply would be $10.00.",
  "Remind Dad to pick it up": "I'll text Dad a pickup reminder when Walgreens says it's ready, and tell you too.",
  "Use a different Walgreens": "His prescription is on file at Walgreens Folsom Blvd. Moving it to another store is something Walgreens does by phone for now.",
  "Is Dad okay this week?": "Mostly, yes. His resting heart rate has climbed for 5 days, which is why I suggested a follow-up with Dr. Lee. Sleep, steps and blood oxygen are all in his usual range.",
};

export const cannedAnswer = (q: string) =>
  CANNED[q] ?? "I'm offline right now, so I can't look that up. Your data is still on the home page, and its buttons still work.";
