import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { loadEnvFile } from "node:process";
import { getServices } from "../src/services";

// Reads a photo with the label reader and prints what it found.
//   npm run read-label -- path/to/bottle.jpg [pill_bottle|document|insurance_card]
try { loadEnvFile(".env"); } catch {}
const [file, kind = "pill_bottle"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: npm run read-label -- path/to/photo.jpg [pill_bottle|document|insurance_card]");
  process.exit(1);
}
const mediaType = ({ ".png": "image/png", ".webp": "image/webp" } as const)[extname(file).toLowerCase() as ".png" | ".webp"] ?? "image/jpeg";
const reader = getServices().labelReader;
console.error(`Label reader: ${reader.mode === "real" ? "Claude (ANTHROPIC_API_KEY is set)" : "mock (set ANTHROPIC_API_KEY for the real one)"}`);
reader.read({ data: readFileSync(file).toString("base64"), mediaType }, kind as "pill_bottle")
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
