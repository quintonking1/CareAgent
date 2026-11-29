"use client";

import type { CareData, Appointment } from "@/store/types";
import { dayLabel, timeLabel } from "./format";

// Builds a real PDF of the pre-visit brief with jsPDF and starts the download.
export async function saveBriefPdf(data: CareData, appt: Appointment) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 56;
  let y = 64;
  const line = (text: string, size = 11, bold = false, gap = 6) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    for (const l of doc.splitTextToSize(text, 500) as string[]) {
      if (y > 740) { doc.addPage(); y = 64; }
      doc.text(l, left, y);
      y += size + 4;
    }
    y += gap;
  };
  const r = data.onboarding.recipient;
  const v = data.vitals;
  line(`Brief for ${appt.providerName}`, 20, true, 4);
  line(`${r.fullName || r.name}. ${dayLabel(appt.startTime)} at ${timeLabel(appt.startTime)}, ${appt.specialty.toLowerCase()} follow-up.`, 11, false, 14);
  line("Wearable trends", 13, true, 2);
  if (v) {
    line(`Resting heart rate ${v.restingHr.today} bpm, usual ${v.restingHr.usual}. Rising since ${v.restingHr.riseStarted}.`);
    line(`Sleep ${v.sleepHours.value.toFixed(1)} h a night. Blood oxygen ${v.spo2.value}%. Steps ${v.steps.value.toLocaleString("en-US")} a day.`, 11, false, 12);
  }
  line("Medications", 13, true, 2);
  for (const m of data.meds) line(`${m.name} ${m.strength}, ${m.schedule.toLowerCase()}`, 11, false, 0);
  y += 10;
  line("Allergies", 13, true, 2);
  line((data.onboarding.records?.allergies ?? ["Penicillin"]).join(", "), 11, false, 12);
  line("Recent alerts", 13, true, 2);
  line("Resting heart rate above his usual for 5 days.", 11, false, 0);
  line(data.alerts.some((a) => a.kind === "fall") ? "One fall detected by his Apple Watch. He said he was okay." : "No falls and no irregular rhythm alerts.", 11, false, 12);
  line("Questions from the family", 13, true, 2);
  appt.briefQuestions.forEach((q, i) => line(`${i + 1}. ${q}`, 11, false, 0));
  y += 18;
  line("Prepared by CareAgent from synthetic demo data. Not medical advice.", 9);
  doc.save(`brief-${appt.shortName.replace(/\W+/g, "-").toLowerCase()}.pdf`);
}
