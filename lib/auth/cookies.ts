import { cookies } from "next/headers";

import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { isProduction } from "@/lib/env";
import {
  TWO_FACTOR_CHALLENGE_COOKIE,
  TWO_FACTOR_CHALLENGE_TTL_MS,
} from "@/lib/auth/constants";
import { safeNextPath } from "@/lib/auth/redirects";

/**
 * Cookie httpOnly que transporta el reto de segundo factor entre el paso de
 * contraseña y el paso de código.
 *
 * Motivo de diseño: el formulario de contraseña no puede pasar la contraseña al
 * segundo paso (sería un secreto en el cliente). En su lugar se crea una fila
 * `Session` con `twoFactorVerified = false` y vida corta; la cookie guarda su
 * token cifrado con AES-256-GCM. La sesión JWT de Auth.js solo se emite cuando
 * el código TOTP o un código de recuperación se verifica correctamente.
 */

type ChallengePayload = {
  /** `Session.sessionToken` del reto. */
  token: string;
  /** Ruta interna a la que volver tras completar el segundo factor. */
  next: string;
  /** Caducidad en milisegundos desde epoch. */
  exp: number;
};

function isChallengePayload(value: unknown): value is ChallengePayload {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.token === "string" &&
    record.token.length > 0 &&
    typeof record.next === "string" &&
    typeof record.exp === "number" &&
    Number.isFinite(record.exp)
  );
}

/** Guarda el reto de segundo factor en una cookie httpOnly. */
export async function setPendingTwoFactorChallenge(
  sessionToken: string,
  next: string,
): Promise<void> {
  const payload: ChallengePayload = {
    token: sessionToken,
    next: safeNextPath(next),
    exp: Date.now() + TWO_FACTOR_CHALLENGE_TTL_MS,
  };

  (await cookies()).set(
    TWO_FACTOR_CHALLENGE_COOKIE,
    encryptSecret(JSON.stringify(payload)),
    {
      httpOnly: true,
      secure: isProduction(),
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(TWO_FACTOR_CHALLENGE_TTL_MS / 1000),
    },
  );
}

/** Lee y valida el reto de segundo factor. Devuelve `null` si no es válido. */
export async function readPendingTwoFactorChallenge(): Promise<{
  sessionToken: string;
  next: string;
} | null> {
  const raw = (await cookies()).get(TWO_FACTOR_CHALLENGE_COOKIE)?.value;
  if (!raw) return null;

  try {
    const payload: unknown = JSON.parse(decryptSecret(raw));
    if (!isChallengePayload(payload)) return null;
    if (payload.exp <= Date.now()) return null;
    return { sessionToken: payload.token, next: safeNextPath(payload.next) };
  } catch {
    return null;
  }
}

/** Elimina la cookie del reto de segundo factor. */
export async function clearPendingTwoFactorChallenge(): Promise<void> {
  (await cookies()).delete(TWO_FACTOR_CHALLENGE_COOKIE);
}

/** `true` si hay un reto de segundo factor pendiente y vigente. */
export async function hasPendingTwoFactorChallenge(): Promise<boolean> {
  return (await readPendingTwoFactorChallenge()) !== null;
}
