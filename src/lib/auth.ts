import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import type { UserRole } from "@prisma/client";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email or Phone", type: "text" },
        password: { label: "Password", type: "password" },
        firebaseIdToken: { label: "Firebase ID Token", type: "text" },
      },
      async authorize(credentials) {
        // 1. Firebase Google Sign-In for Admin (must already exist as ADMIN in DB)
        if (credentials?.firebaseIdToken) {
          const { verifyFirebaseToken } = await import("./firebase-admin");
          const fbUser = await verifyFirebaseToken(
            String(credentials.firebaseIdToken)
          );
          if (!fbUser) return null;

          const user = await prisma.user.findUnique({
            where: { email: fbUser.email },
          });

          if (!user || !user.isActive || user.role !== "ADMIN") {
            return null;
          }

          return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          };
        }

        // 2. Standard Admin Email + Password flow
        if (!credentials?.identifier || !credentials?.password) {
          return null;
        }
        const identifier = String(credentials.identifier).trim();
        const password = String(credentials.password);

        const user = await prisma.user.findFirst({
          where: {
            OR: [{ email: identifier.toLowerCase() }, { phone: identifier }],
          },
        });

        if (!user || !user.isActive || user.role !== "ADMIN") {
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id);
        session.user.role = token.role as UserRole;
      }
      return session;
    },
  },
});

export async function requireRole(allowedRoles: UserRole[]) {
  const session = await auth();
  if (!session?.user) {
    return { error: "Unauthorized", status: 401 as const, session: null };
  }
  if (!allowedRoles.includes(session.user.role)) {
    return { error: "Forbidden", status: 403 as const, session: null };
  }
  return { error: null, status: 200 as const, session };
}

export async function requireAdminPermission(permission: string) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return { ...authCheck, isSuperAdmin: false, permissions: [] as string[] };
  }

  const adminProfile = await prisma.adminUser.findUnique({
    where: { userId: authCheck.session.user.id },
  });

  const perms = Array.isArray(adminProfile?.permissions)
    ? (adminProfile.permissions as string[])
    : ["ALL"];

  const isSuperAdmin = perms.includes("ALL");
  if (!isSuperAdmin && !perms.includes(permission)) {
    return {
      error: `Forbidden: Missing permission (${permission})`,
      status: 403 as const,
      session: null,
      isSuperAdmin: false,
      permissions: perms,
    };
  }

  return {
    error: null,
    status: 200 as const,
    session: authCheck.session,
    isSuperAdmin,
    permissions: perms,
  };
}
