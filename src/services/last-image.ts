// The most recent photo read through the label reader, so the agent's read_label tool can look at
// the same picture. Kept in memory on the server; demo only.
type Image = { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };
const g = globalThis as unknown as { __careLastImage?: Image };
export const rememberLabelImage = (img: Image) => { g.__careLastImage = img; };
export const lastLabelImage = () => g.__careLastImage;
