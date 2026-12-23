import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, Empty, PageHeader, Tabs } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { redoSummaryAction, saveBriefAction, saveSummaryAction } from "../actions";

export const metadata = { title: "Review AI writing" };

const sourceBadge = (s: string) =>
  s.endsWith("-reviewed") ? <Badge color="green">checked</Badge> : s.startsWith("ai") ? <Badge color="amber">AI, not checked</Badge> : <Badge>template</Badge>;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab = "briefs" } = await searchParams;
  const [briefs, summaries, waiting] = await Promise.all([
    prisma.dailyBrief.findMany({ orderBy: { date: "desc" }, take: 7 }),
    prisma.announcement.findMany({ where: { summarizedAt: { not: null } }, orderBy: [{ summarizedAt: "desc" }], take: 30, include: { security: true } }),
    prisma.announcement.count({ where: { summarizedAt: null, url: { not: null } } }),
  ]);
  const unchecked = briefs.filter((b) => b.source.startsWith("ai") && !b.source.endsWith("-reviewed")).length;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <p className="mb-2 text-sm"><Link href="/admin" className="text-brand hover:underline">← Admin</Link></p>
      <PageHeader title="Review AI writing" subtitle="Read what the AI wrote, compare it with its source, and correct or remove it before readers rely on it." />
      <Tabs items={[{ href: "/admin/review?tab=briefs", label: `Daily briefs${unchecked ? ` (${unchecked} to check)` : ""}` }, { href: "/admin/review?tab=sens", label: `SENS summaries${waiting ? ` (${waiting} waiting)` : ""}` }]} active={`/admin/review?tab=${tab}`} />

      {tab === "briefs" && (briefs.length ? (
        <div className="space-y-4">
          <p className="text-xs text-muted">Saving marks a brief as checked. If the brief is generated again (for example after LuSE prices are pasted), the new text replaces it and needs checking again.</p>
          {briefs.map((b) => (
            <Card key={b.id} title={<span className="flex flex-wrap items-center gap-2">{fmtDate(b.date)} {sourceBadge(b.source)}</span>}>
              <ActionForm action={saveBriefAction.bind(null, b.id)} submit="Save and mark checked" className="space-y-2">
                <textarea name="content" defaultValue={b.content} rows={Math.min(14, 3 + Math.ceil(b.content.length / 110))} className="input text-sm leading-relaxed" aria-label={`Brief for ${fmtDate(b.date)}`} />
              </ActionForm>
              {Array.isArray(b.news) && b.news.length > 0 && <p className="mt-2 text-xs text-muted">Also shows {b.news.length} news links, which aren&apos;t edited here.</p>}
            </Card>
          ))}
        </div>
      ) : <Empty>No briefs yet. Generate one from Admin → Ingestion.</Empty>)}

      {tab === "sens" && (
        <div className="space-y-4">
          <p className="text-xs text-muted">Check each summary against its filing. Saving an empty box removes the summary and stops it being rewritten; &quot;Write again&quot; clears it so the next &quot;Summarise SENS (AI)&quot; run redoes it.{waiting ? ` ${waiting} filing${waiting === 1 ? " is" : "s are"} waiting for a first summary.` : ""}</p>
          {summaries.length ? summaries.map((a) => (
            <Card key={a.id} title={<span className="flex flex-wrap items-center gap-2"><span>{a.security?.symbol ?? "Market"} · {fmtDate(a.date)}</span>{a.category && <Badge>{a.category}</Badge>}{!a.summary && <Badge color="red">no summary</Badge>}</span>}>
              <p className="mb-2 text-sm font-medium">{a.title} {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand underline">open filing</a>}</p>
              <ActionForm action={saveSummaryAction.bind(null, a.id)} submit="Save" className="space-y-2">
                <textarea name="summary" defaultValue={a.summary ?? ""} rows={5} className="input text-sm" aria-label={`Summary of ${a.title}`} />
              </ActionForm>
              <form action={redoSummaryAction.bind(null, a.id)} className="mt-2"><button className="btn btn-ghost text-xs">Write again with AI</button></form>
            </Card>
          )) : <Empty>No AI summaries yet. Run &quot;Summarise SENS (AI)&quot; from Admin → Ingestion.</Empty>}
        </div>
      )}
    </div>
  );
}
