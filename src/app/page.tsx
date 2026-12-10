import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminDashboardClient } from "@/components/admin-dashboard-client";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  if (session.user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-red-700">403 — Admin Access Only</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have administrator permissions.
        </p>
      </div>
    );
  }

  return <AdminDashboardClient />;
}
