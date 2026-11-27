import type { Metadata } from "next";
import Link from "next/link";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatAccuracy, formatDate } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewAsUser } from "./actions";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage(props: PageProps<"/admin">) {
  await requireAdmin();
  const { q } = await props.searchParams;
  const search =
    typeof q === "string" && q.trim() ? q.trim().slice(0, 100) : undefined;

  // Service role, after the admin check: platform-wide numbers across all users.
  const admin = createAdminClient();
  const [profile, overview, users, challenges, attempts] = await Promise.all([
    getMyProfile(),
    admin.rpc("admin_overview").single(),
    admin.rpc("admin_user_stats", { p_search: search, p_limit: 200 }),
    admin
      .from("challenges")
      .select("*")
      .order("created_at", { ascending: false }),
    admin
      .from("test_sessions")
      .select("challenge_id")
      .not("challenge_id", "is", null)
      .eq("status", "submitted"),
  ]);
  const o = overview.data;
  // ponytail: counts attempts in memory; move to SQL if challenges get thousands of attempts.
  const attemptCount = new Map<string, number>();
  for (const a of attempts.data ?? [])
    attemptCount.set(
      a.challenge_id!,
      (attemptCount.get(a.challenge_id!) ?? 0) + 1,
    );
  const emailById = new Map((users.data ?? []).map((u) => [u.id, u.email]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Admin</h1>
          <p className="text-muted-foreground text-sm">
            Platform-wide numbers, users and challenges.
          </p>
        </div>
        <Link href="/admin/challenges/new" className={buttonVariants()}>
          New challenge
        </Link>
      </div>

      <section
        aria-label="Platform numbers"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <StatTile
          label="Users"
          value={o?.users ?? 0}
          hint={`${o?.admins ?? 0} admin`}
        />
        <StatTile label="Active (7 days)" value={o?.active_7d ?? 0} />
        <StatTile
          label="Tests completed"
          value={o?.tests_completed ?? 0}
          hint={`${o?.questions_answered ?? 0} answers`}
        />
        <StatTile
          label="Overall accuracy"
          value={formatAccuracy(o?.accuracy)}
          hint={`${o?.challenges ?? 0} challenges · ${o?.challenge_attempts ?? 0} attempts`}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Challenges</CardTitle>
          <CardDescription>Open one to see its leaderboard.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {challenges.data?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Exam · topic</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead className="text-right">Qs</TableHead>
                  <TableHead className="text-right">Attempts</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {challenges.data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link
                        href={`/challenges/${c.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {c.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {c.exam_name} · {c.topic}
                    </TableCell>
                    <TableCell>
                      {c.target_user_id
                        ? (emailById.get(c.target_user_id) ?? "One user")
                        : "Everyone"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.question_count}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {attemptCount.get(c.id) ?? 0}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(c.created_at, profile.timezone)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-muted-foreground text-sm">No challenges yet.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <CardDescription>Most recently active first.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form role="search" className="flex max-w-sm gap-2">
            <Input
              name="q"
              defaultValue={search}
              placeholder="Search name or email"
              aria-label="Search users"
            />
          </form>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Tests</TableHead>
                  <TableHead className="text-right">Total marks</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                  <TableHead>Last active</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(users.data ?? []).map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      {u.display_name ?? "—"}
                      {u.role === "admin" && (
                        <span className="text-muted-foreground ml-1 text-xs">
                          (admin)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {u.tests_completed}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Number(u.total_score)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatAccuracy(u.accuracy)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {u.credits ?? 0}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {u.last_active
                        ? formatDate(u.last_active, profile.timezone)
                        : "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(u.joined_at, profile.timezone)}
                    </TableCell>
                    <TableCell>
                      {u.role !== "admin" && (
                        <form action={viewAsUser.bind(null, u.id)}>
                          <Button type="submit" variant="outline" size="xs">
                            View as
                          </Button>
                        </form>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
