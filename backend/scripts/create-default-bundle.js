// One-time script: pack the Next.js boilerplate (pods/workspace) into a git bundle
// and (optionally) upload it to S3 as the DEFAULT bundle.
// The sync init container downloads this bundle for every brand-new project.
//
// Usage (from the repo root):
//   node backend/scripts/create-default-bundle.js                  → only create the bundle locally
//   node backend/scripts/create-default-bundle.js --upload         → create it and upload to S3
//   node backend/scripts/create-default-bundle.js --out ./x.bundle
//
// --upload needs the AWS SDK. Install it without editing package.json:
//   cd backend && npm install --no-save @aws-sdk/client-s3
//
// Env for --upload: S3_BUCKET (required), AWS_REGION, DEFAULT_BUNDLE_KEY (default: defaults/nextjs.bundle),
//   S3_ENDPOINT (optional: an S3-compatible server such as MinIO, e.g. http://localhost:9000)
// AWS credentials come from the normal AWS chain (env vars, ~/.aws, or the pod's IAM role).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "../..");
const TEMPLATE_DIR = path.join(REPO_ROOT, "pods", "workspace");
const SKIP = new Set(["node_modules", ".next", ".git", ".DS_Store"]);

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Kodr Agent",
  GIT_AUTHOR_EMAIL: "agent@kodr.local",
  GIT_COMMITTER_NAME: "Kodr Agent",
  GIT_COMMITTER_EMAIL: "agent@kodr.local",
};

function parseArgs(argv) {
  const args = { upload: false, out: path.join(REPO_ROOT, "pods", ".dist", "repo.bundle") };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--upload") args.upload = true;
    else if (argv[i] === "--out") args.out = path.resolve(argv[++i]);
  }
  return args;
}

async function createBundle(outFile) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kodr-default-"));
  const git = (...a) => execFileP("git", a, { cwd: tmpDir, env: GIT_ENV });
  try {
    // 1. copy the boilerplate, without node_modules / build cache / git data
    await fs.cp(TEMPLATE_DIR, tmpDir, {
      recursive: true,
      filter: (src) => !SKIP.has(path.basename(src)),
    });

    // 2. make it a git repo with one commit
    await git("init", "--quiet", "-b", "main");
    await git("add", "-A");
    await git("commit", "--quiet", "-m", "Initial Next.js boilerplate");

    // 3. pack the repo into one file, and check it is valid
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await git("bundle", "create", outFile, "--all");
    await git("bundle", "verify", outFile);

    const { stdout: files } = await git("ls-files");
    const { size } = await fs.stat(outFile);
    console.log(`[bundle] created ${outFile} (${(size / 1024).toFixed(1)} KB, ${files.trim().split("\n").length} files)`);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function upload(file) {
  const bucket = process.env.S3_BUCKET;
  const key = process.env.DEFAULT_BUNDLE_KEY || "defaults/nextjs.bundle";
  if (!bucket) throw new Error("S3_BUCKET is not set");

  let S3Client, PutObjectCommand, HeadObjectCommand;
  try {
    ({ S3Client, PutObjectCommand, HeadObjectCommand } = await import("@aws-sdk/client-s3"));
  } catch {
    throw new Error("AWS SDK not installed — run: cd backend && npm install --no-save @aws-sdk/client-s3");
  }
  const endpoint = process.env.S3_ENDPOINT; // set for MinIO / local S3; unset for real AWS S3
  const s3 = new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
  const body = await fs.readFile(file);
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: "application/x-git-bundle",
    })
  );

  // Check it really arrived, with the right size
  const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  if (head.ContentLength !== body.length) {
    throw new Error(`upload check failed: S3 has ${head.ContentLength} bytes, expected ${body.length}`);
  }
  console.log(`[bundle] uploaded to s3://${bucket}/${key} (${body.length} bytes, verified)`);
}

const args = parseArgs(process.argv.slice(2));
try {
  await createBundle(args.out);
  if (args.upload) await upload(args.out);
} catch (err) {
  console.error("[bundle] failed:", err.message);
  process.exitCode = 1;
}
