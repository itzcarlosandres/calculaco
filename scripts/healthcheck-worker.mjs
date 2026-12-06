#!/usr/bin/env node
/**
 * Healthcheck del worker para Docker/Dokploy.
 *
 * Comprueba que exista un proceso cuyo `cmdline` incluya `worker/index.ts`
 * (lo arranca `pnpm worker` mediante tsx). No usa `pgrep`, que no está
 * garantizado en Alpine, ni consulta la base de datos (el latido real ya se
 * publica en `/api/health` desde el proceso web).
 */
import { readdirSync, readFileSync } from "node:fs";

const target = "worker/index.ts";

const running = readdirSync("/proc")
  .filter((entry) => /^\d+$/.test(entry))
  .some((pid) => {
    try {
      return readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(target);
    } catch {
      return false;
    }
  });

process.exit(running ? 0 : 1);
