import type { LabelReaderService, LabelReading } from "../types";
import { mockDelay } from "./delay";

export const MOCK_LABEL: LabelReading = {
  kind: "pill_bottle", drug: "Lisinopril", strength: "10 mg", directions: "Take 1 tablet by mouth once daily",
  rxNumber: "4471", pharmacy: "Walgreens Folsom Blvd", prescriber: "Dr. Anita Patel", refillsLeft: 2, lastFilled: "2026-10-29", supplyDays: 30,
};

export const MOCK_DOCUMENT: LabelReading = {
  kind: "document", drug: "", strength: "", directions: "", rxNumber: "", pharmacy: "", prescriber: "Dr. Anita Patel",
  refillsLeft: null, lastFilled: "2026-09-14", supplyDays: null,
  summary: "Visit summary from Sep 14. Blood pressure 132/84. Continue Lisinopril 10 mg. Recheck A1c in 3 months.",
};

export const MOCK_INSURANCE: LabelReading = {
  kind: "insurance_card", drug: "", strength: "", directions: "", rxNumber: "", pharmacy: "", prescriber: "",
  refillsLeft: null, lastFilled: "", supplyDays: null, plan: "Blue Shield PPO", memberId: "XEH 824 551 03",
};

export class MockLabelReader implements LabelReaderService {
  readonly mode = "mock" as const;
  async read(_image: { data: string; mediaType: string }, kind: LabelReading["kind"]) {
    await mockDelay(1200, 1600);
    return kind === "document" ? MOCK_DOCUMENT : kind === "insurance_card" ? MOCK_INSURANCE : MOCK_LABEL;
  }
}
