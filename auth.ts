import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authorizeCredentials } from "@/lib/auth/credentials";
import { isRoleKey } from "@/lib/auth/types";
import { serverEnv } from "@/lib/env";
import {
  isPermissionKey,
  type PermissionKey,
  type RoleKey,
} from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

/**
 * Configuración de Auth.js v5 (beta) para CalculaCO.
 *
 * Decisiones de arquitectura:
 * - **Estrategia JWT** (`session.strategy = "jwt"`): el token viaja cifrado en
 *   una cookie httpOnly de Auth.js. El JWT solo contiene el `sessionId` y datos
 *   de presentación; la validez real se comprueba en cada request contra la
 *   tabla `Session` (`lib/auth/session.ts`), lo que permite revocar sesiones al
 *   instante sin base de datos en el borde.
 * - **Proveedor Credentials**: `authorize` delega en
 *   `lib/auth/credentials.ts` (bcrypt, rate limit por correo+IP, bloqueo tras 5
 *   fallos, TOTP obligatorio si está activo y registro en `LoginAttempt`).
 * - **`pages.signIn = "/login"`**: pantalla propia en español (la de Auth.js
 *   por defecto está en inglés).
 * - **Sin callback `authorized`**: `proxy.ts` no ejecuta Auth.js; solo hace la
 *   comprobación optimista de la cookie. La autorización fuerte vive en
 *   `requirePermission`/`assertPermission` y en el layout de `/admin`.
 * - **Cookies**: Auth.js emite `authjs.session-token` (`__Secure-` en HTTPS) con
 *   `httpOnly`, `sameSite=lax` y `secure` en producción.
 */

const env = serverEnv();

type JwtClaims = {
  sessionId?: string;
  roles?: RoleKey[];
  permissions?: PermissionKey[];
  twoFactorEnabled?: boolean;
};

type SessionClaims = {
  sessionId?: string;
  user?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    roles?: RoleKey[];
    permissions?: PermissionKey[];
    twoFactorEnabled?: boolean;
  };
};

function filterRoles(value: unknown): RoleKey[] {
  return Array.isArray(value)
    ? value.filter((item): item is RoleKey => typeof item === "string" && isRoleKey(item))
    : [];
}

function filterPermissions(value: unknown): PermissionKey[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is PermissionKey =>
          typeof item === "string" && isPermissionKey(item),
      )
    : [];
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      id: "credentials",
      name: "Correo y contraseña",
      credentials: {
        email: { label: "Correo electrónico", type: "email" },
        password: { label: "Contraseña", type: "password" },
        totp: { label: "Código de verificación", type: "text" },
        recoveryCode: { label: "Código de recuperación", type: "text" },
        challenge: { label: "Reto de sesión", type: "text" },
      },
      authorize: authorizeCredentials,
    }),
  ],
  session: {
    strategy: "jwt",
    /** `AUTH_SESSION_MAX_AGE` está en segundos (8 h por defecto). */
    maxAge: env.AUTH_SESSION_MAX_AGE,
  },
  jwt: {
    maxAge: env.AUTH_SESSION_MAX_AGE,
  },
  secret: env.AUTH_SECRET,
  trustHost: env.AUTH_TRUST_HOST,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  debug: false,
  callbacks: {
    async jwt({ token, user }) {
      // `user` solo llega en el inicio de sesión: es el `SessionUser` que
      // devolvió `authorize`. En peticiones posteriores se conserva el token.
      if (user) {
        const authUser = user as unknown as SessionUser;
        const claims = token as JwtClaims & typeof token;
        token.sub = authUser.id;
        token.email = authUser.email;
        token.name = authUser.name;
        token.picture = authUser.image;
        claims.sessionId = authUser.sessionId;
        token.roles = authUser.roles;
        token.permissions = authUser.permissions;
        token.twoFactorEnabled = authUser.twoFactorEnabled;
      }
      return token;
    },
    async session({ session, token }) {
      const claims = token as JwtClaims & typeof token;
      const target = session as unknown as SessionClaims;

      target.sessionId =
        typeof claims.sessionId === "string" ? claims.sessionId : "";

      if (target.user) {
        target.user.id = typeof token.sub === "string" ? token.sub : "";
        target.user.roles = filterRoles(claims.roles);
        target.user.permissions = filterPermissions(claims.permissions);
        target.user.twoFactorEnabled = claims.twoFactorEnabled === true;
      }

      return session;
    },
  },
});
