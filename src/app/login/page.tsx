"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Lock, Mail, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { signInWithGoogleFirebase } from "@/lib/firebase-client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleGoogleAdminLogin() {
    setError("");
    setLoading(true);
    try {
      const firebaseIdToken = await signInWithGoogleFirebase();
      const res = await signIn("credentials", {
        firebaseIdToken,
        redirect: false,
      });
      if (res?.error) {
        setError("Access denied. Only existing ADMIN accounts can sign in here.");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Firebase Admin login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        identifier,
        password,
        redirect: false,
      });

      if (res?.error) {
        setError("Invalid credentials.");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <img
            src="/biharmed-icon.png"
            alt="BiharMed"
            className="mx-auto h-16 w-16 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm object-contain"
          />
          <h1 className="mt-4 text-2xl font-bold text-[#28328C]">BiharMed Admin Login</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with an administrator account to manage listings, doctors, and platform settings.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Administrator Credentials</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium">Admin Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@meddial.in"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In to Admin Console"}
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={loading}
                onClick={handleGoogleAdminLogin}
              >
                Continue with Google
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="rounded-xl border border-[#14BEF0]/40 bg-white p-4 text-xs text-slate-700">
          <p className="font-semibold text-[#28328C]">Demo Admin Account (Development Only)</p>
          <button
            type="button"
            onClick={() => {
              setIdentifier("admin@meddial.in");
              setPassword("Admin@123");
            }}
            className="mt-2 rounded-lg border border-slate-200 bg-[#F5F7FA] px-3 py-1.5 font-medium text-[#28328C] hover:bg-slate-200 cursor-pointer"
          >
            Fill Demo Admin (admin@meddial.in)
          </button>
        </div>
      </div>
    </div>
  );
}
