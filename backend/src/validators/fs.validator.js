import { z } from "zod";

const relativePath = z.string().min(1).refine(
  (path) => !/[\\:\x00-\x1f]/.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== ".."),
  "Use a project-relative path such as src/App.jsx."
);

export const file = z.object({ path: relativePath });
export const fileWithContent = file.extend({ content: z.string() });
export const directory = z.object({ path: z.union([z.literal("."), relativePath]) });

export function validateServerUrl(serverUrl) {
  const endpoint = new URL(serverUrl);
  if (!["http:", "https:"].includes(endpoint.protocol)) {
    throw new Error("The mini server requires an HTTP or HTTPS URL.");
  }
  return endpoint;
}
