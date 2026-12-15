import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const globalForDb = globalThis as typeof globalThis & {
  __jcmtDbReady?: boolean;
};

function safeDetail(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("://") || message.includes("DATABASE_URL")) {
    return "the database command failed";
  }
  return message.split("\n")[0]?.slice(0, 300) || "the database command failed";
}

function run(command: string, args: string[]) {
  execFileSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
    timeout: 120_000,
  });
}

// Hostinger starts Next directly, so the npm start script never creates tables.
if (!globalForDb.__jcmtDbReady && process.env.NEXT_PHASE !== "phase-production-build") {
  const root = process.cwd();
  const schema = path.join(root, "prisma/schema.prisma");
  const prismaCli = path.join(root, "node_modules/prisma/build/index.js");
  const tsxCli = path.join(root, "node_modules/tsx/dist/cli.mjs");

  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set, so the database was not prepared.");
  } else if (!existsSync(schema) || !existsSync(prismaCli)) {
    console.error("Prisma is not available in this build, so the database was not prepared.");
  } else {
    try {
      run(process.execPath, [prismaCli, "db", "push", "--skip-generate"]);
      if (!existsSync(tsxCli)) {
        console.error("Tables are ready, but the seed runner is missing.");
      } else {
        run(process.execPath, [tsxCli, "prisma/seed.ts"]);
      }
      globalForDb.__jcmtDbReady = true;
    } catch (error) {
      console.error(`Database setup failed: ${safeDetail(error)}`);
    }
  }
}
