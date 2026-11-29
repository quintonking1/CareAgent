import Anthropic from "@anthropic-ai/sdk";
import type { LabelReaderService, LabelReading } from "../types";

// Reads a pill bottle label or a medical document photo with Claude (vision) and returns structured
// JSON. Used whenever ANTHROPIC_API_KEY is set.

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["drug", "strength", "directions", "rxNumber", "pharmacy", "prescriber", "refillsLeft", "lastFilled", "supplyDays", "summary", "plan", "memberId"],
  properties: {
    drug: { type: "string", description: "Drug name only, e.g. Lisinopril. Empty string if not shown." },
    strength: { type: "string", description: "Strength with unit, e.g. 10 mg." },
    directions: { type: "string", description: "Directions exactly as printed, in sentence case." },
    rxNumber: { type: "string", description: "The Rx number as printed. Empty string if not shown." },
    pharmacy: { type: "string", description: "Pharmacy name and store, e.g. Walgreens Folsom Blvd." },
    prescriber: { type: "string", description: "Prescribing doctor, e.g. Dr. Anita Patel." },
    refillsLeft: { type: ["integer", "null"], description: "Refills remaining, or null if not shown." },
    lastFilled: { type: "string", description: "Fill date as YYYY-MM-DD, or empty string if not shown." },
    supplyDays: { type: ["integer", "null"], description: "Days of supply, or null if not shown." },
    summary: { type: "string", description: "For a document: 1 to 2 plain sentences on what it says. Empty otherwise." },
    plan: { type: "string", description: "For an insurance card: the plan name, e.g. Blue Shield PPO. Empty otherwise." },
    memberId: { type: "string", description: "For an insurance card: the member ID as printed. Empty otherwise." },
  },
} as const;

const PROMPT = {
  pill_bottle: "This is a photo of a prescription pill bottle label. Read the label and fill in every field. Copy values exactly as printed; don't guess. Use an empty string (or null) for anything you can't read.",
  insurance_card: "This is a photo of a health insurance card. Fill in plan and memberId exactly as printed. Leave every other field empty (or null).",
  document: "This is a photo of a medical document, such as a visit summary. Fill in any medication fields it mentions, and write a short plain summary. Use an empty string (or null) for anything it doesn't say.",
};

export class ClaudeLabelReader implements LabelReaderService {
  readonly mode = "real" as const;
  private client = new Anthropic();

  async read(image: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }, kind: LabelReading["kind"]): Promise<LabelReading> {
    const response = await this.client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
          { type: "text", text: PROMPT[kind] },
        ],
      }],
    });
    if (response.stop_reason === "refusal") throw new Error("Couldn't read that photo. Try again or type it in.");
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") throw new Error("Couldn't read that photo. Try again or type it in.");
    const parsed = JSON.parse(text.text) as Omit<LabelReading, "kind">;
    return { kind, ...parsed };
  }
}
