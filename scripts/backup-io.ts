import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { constants as fsConstants, createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Utilidades de sistema de archivos y procesos para los scripts de respaldo.
 * Se separan de `backup-core.ts` para que ese archivo permanezca puro y
 * testeable sin tocar el disco ni lanzar procesos.
 */

export type CommandResult = {
  code: number;
  stdout: string;
  stderr: string;
};

/** Verifica un binario configurado por ruta; si es un nombre, se busca en PATH. */
export async function assertBinaryAvailable(
  binary: string,
  envVar: string,
): Promise<void> {
  const looksLikePath =
    isAbsolute(binary) || binary.includes("/") || binary.includes("\\");
  if (!looksLikePath) return;
  try {
    await access(binary, fsConstants.F_OK);
  } catch {
    throw new Error(
      `${envVar} apunta a un archivo que no existe o no es accesible: ${binary}`,
    );
  }
}

/** SHA-256 de un archivo, leído en streaming (sirve para archivos grandes). */
export async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(
    createReadStream(filePath),
    new Writable({
      write(chunk: Buffer, _encoding, callback) {
        hash.update(chunk);
        callback();
      },
    }),
  );
  return hash.digest("hex");
}

/**
 * Ejecuta un comando, captura stdout/stderr y exige salida exitosa.
 * No usa shell: los argumentos nunca se reinterpretan.
 */
export async function runCommand(
  command: string,
  args: readonly string[],
  options: { env?: NodeJS.ProcessEnv; errorLabel?: string } = {},
): Promise<CommandResult> {
  const label = options.errorLabel ?? command;
  const child = spawn(command, [...args], {
    env: options.env ?? process.env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let stdout = "";
  let stderr = "";
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr?.on("data", (chunk: string) => {
    stderr += chunk;
  });

  const code = await new Promise<number>((resolveExit, rejectExit) => {
    child.once("error", rejectExit);
    child.once("close", (exitCode) => resolveExit(exitCode ?? 1));
  });

  if (code !== 0) {
    throw new Error(
      `${label} terminó con código ${code}${stderr.trim() ? `: ${stderr.trim()}` : ""}`,
    );
  }

  return { code, stdout, stderr };
}
