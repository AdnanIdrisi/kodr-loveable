// Create a token for testing the mini server by hand.
// The real tokens are created by the main backend in the same way.
//
// Usage (from pods/server):
//   PREVIEW_TOKEN_SECRET=<same secret as the server> node scripts/make-token.js <projectId> [expiresIn]
//   e.g. node scripts/make-token.js test 1h
import jwt from "jsonwebtoken";

const [projectId, expiresIn = "1h"] = process.argv.slice(2);
const secret = process.env.PREVIEW_TOKEN_SECRET || "";

if (!projectId) {
  console.error("usage: node scripts/make-token.js <projectId> [expiresIn]");
  process.exit(1);
}
if (secret.length < 32) {
  console.error("PREVIEW_TOKEN_SECRET must be set (at least 32 characters)");
  process.exit(1);
}

console.log(jwt.sign({ projectId }, secret, { algorithm: "HS256", audience: "kodr-preview", expiresIn }));
