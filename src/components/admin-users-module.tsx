"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "BUSINESS_OWNER" | "ADMIN";
  isActive: boolean;
  emailVerified: string | null;
  createdAt: string;
  businessOwner: {
    companyName: string | null;
    medicalRegNo: string | null;
    _count: { businesses: number };
  } | null;
  _count: { enquiries: number; reviews: number };
}

interface UserSummary {
  totalUsers: number;
  patients: number;
  doctors: number;
  admins: number;
  activeUsers: number;
  suspendedUsers: number;
}

export function AdminUsersModule({ onToast }: { onToast: (msg: string) => void }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<UserSummary>({
    totalUsers: 0,
    patients: 0,
    doctors: 0,
    admins: 0,
    activeUsers: 0,
    suspendedUsers: 0,
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      sp.set("page", String(page));
      sp.set("role", role);
      sp.set("status", status);
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/admin/users?${sp.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Failed to load users");
      } else {
        setUsers(data.users || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [page, role, status, q, onToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function updateUser(
    id: string,
    payload: { isActive?: boolean; role?: string },
    msg: string
  ) {
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Failed to update user");
      return;
    }
    onToast(msg);
    loadUsers();
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Users", val: summary.totalUsers, cls: "text-[#28328C]" },
          { label: "Patients", val: summary.patients, cls: "text-[#14BEF0]" },
          { label: "Doctors / Owners", val: summary.doctors, cls: "text-teal-700" },
          { label: "Admins", val: summary.admins, cls: "text-indigo-700" },
          { label: "Active", val: summary.activeUsers, cls: "text-emerald-600" },
          { label: "Suspended", val: summary.suspendedUsers, cls: "text-rose-600" },
        ].map((c) => (
          <Card key={c.label}>
            <CardContent className="p-3">
              <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
              <p className={`mt-1 text-xl font-bold ${c.cls}`}>{c.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, email, or phone..."
                className="pl-9"
              />
            </div>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All Roles</option>
              <option value="CUSTOMER">Patients</option>
              <option value="BUSINESS_OWNER">Doctors / Business Owners</option>
              <option value="ADMIN">Admins</option>
            </select>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600">
                <tr>
                  <th className="p-3 font-semibold">User</th>
                  <th className="p-3 font-semibold">Contact</th>
                  <th className="p-3 font-semibold">Role</th>
                  <th className="p-3 font-semibold">Activity</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="p-3">
                        <div className="font-semibold text-[#28328C]">{u.name}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="p-3 text-slate-700">{u.phone || "—"}</td>
                      <td className="p-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            updateUser(
                              u.id,
                              { role: e.target.value },
                              `Updated ${u.name}'s role to ${e.target.value}`
                            )
                          }
                          className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium"
                        >
                          <option value="CUSTOMER">Patient</option>
                          <option value="BUSINESS_OWNER">Doctor / Owner</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </td>
                      <td className="p-3 text-slate-600">
                        {u.businessOwner
                          ? `${u.businessOwner._count.businesses} listings • `
                          : ""}
                        {u._count.enquiries} enquiries • {u._count.reviews} reviews
                      </td>
                      <td className="p-3">
                        <Badge variant={u.isActive ? "success" : "destructive"}>
                          {u.isActive ? "Active" : "Suspended"}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          size="sm"
                          variant={u.isActive ? "outline" : "teal"}
                          onClick={() =>
                            updateUser(
                              u.id,
                              { isActive: !u.isActive },
                              u.isActive ? "User suspended" : "User activated"
                            )
                          }
                        >
                          {u.isActive ? (
                            <>
                              <UserX className="h-3.5 w-3.5" /> Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Activate
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages} ({total} users)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
