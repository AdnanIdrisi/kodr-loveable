import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConfig } from "./config/env.js";
import { createS3Client } from "./config/s3.js";
import { createS3Service } from "./services/s3.service.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_LOCAL_BUNDLE = path.resolve(here, "../../.dist/repo.bundle");

function parseArgs(argv) {
  const args = {
    file: process.env.DEFAULT_BUNDLE_PATH?.trim() || DEFAULT_LOCAL_BUNDLE,
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--file" && argv[i + 1]) {
      args.file = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === "--force") {
      args.force = true;
    }
  }

  return args;
}

/**
 * Uploads the default Next.js template bundle to S3 (templates/nextjs/repo.bundle)
 * only if it does not already exist in S3 (unless force=true).
 */
export async function uploadDefaultBundle({ config, s3Service, filePath, force = false }) {
  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      throw new Error(`Not a file: ${filePath}`);
    }
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(
        `Default bundle not found at ${filePath}. Generate it first with: node backend/scripts/create-default-bundle.js`,
      );
    }
    throw error;
  }

  const exists = await s3Service.bundleExists(config.defaultTemplateKey);
  if (exists && !force) {
    console.log(
      `[upload-default] s3://${config.s3Bucket}/${config.defaultTemplateKey} already exists, skipping upload (use --force to overwrite)`,
    );
    return { uploaded: false, reason: "already_exists", key: config.defaultTemplateKey };
  }

  console.log(
    `[upload-default] uploading ${filePath} -> s3://${config.s3Bucket}/${config.defaultTemplateKey}`,
  );
  await s3Service.uploadBundle(filePath, config.defaultTemplateKey);
  console.log(`[upload-default] uploaded s3://${config.s3Bucket}/${config.defaultTemplateKey}`);

  return { uploaded: true, key: config.defaultTemplateKey };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig({ requireProjectId: false });
  const s3 = createS3Client(config);
  const s3Service = createS3Service({ s3, config });

  await uploadDefaultBundle({
    config,
    s3Service,
    filePath: args.file,
    force: args.force,
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error("[upload-default] fatal error:", error);
    process.exit(1);
  });
}
