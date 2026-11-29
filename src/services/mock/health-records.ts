import type { HealthRecords, HealthRecordsService } from "../types";
import { mockDelay } from "./delay";

export const MOCK_RECORDS: HealthRecords = {
  source: "Apple Health records (Sutter Health)",
  visitNotes: [
    { date: "2026-09-14", provider: "Dr. Anita Patel", summary: "Annual visit. Blood pressure 132/84. Continue Lisinopril 10 mg. Recheck A1c in 3 months." },
    { date: "2026-08-02", provider: "Dr. Marcus Lee", summary: "Cardiology follow-up. Heart rhythm regular. Follow up in 3 months." },
  ],
  labs: [
    { date: "2026-09-14", name: "A1c", value: "6.8%", flag: "high" },
    { date: "2026-09-14", name: "LDL cholesterol", value: "94 mg/dL" },
    { date: "2026-09-14", name: "Potassium", value: "4.4 mmol/L" },
  ],
  allergies: ["Penicillin"],
};

export class MockHealthRecords implements HealthRecordsService {
  async connect() {
    await mockDelay(900, 1300);
    return MOCK_RECORDS;
  }
}
