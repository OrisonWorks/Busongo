import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { brand } from "@/config/brand";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { alertEmail } from "@/lib/email";
import { renderDigest } from "@/lib/email-send";
import { WALLET_EMAIL_DOMAIN } from "@/lib/web3/session";
import { sendTestDigestAction } from "../actions";

export const metadata = { title: "Emails · Admin" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await requireAdmin();
  const real = { emailVerified: { not: null }, NOT: { email: { endsWith: `@${WALLET_EMAIL_DOMAIN}` } } };
  const [eligible, digestOn, alertsOn, lastSent, digest] = await Promise.all([
    prisma.user.count({ where: real }),
    prisma.user.count({ where: { ...real, weeklyDigest: true } }),
    prisma.user.count({ where: { ...real, alertEmails: true } }),
    prisma.user.findFirst({ where: { digestSentAt: { not: null } }, orderBy: { digestSentAt: "desc" }, select: { digestSentAt: true } }),
    renderDigest(a.id),
  ]);
  const sample = alertEmail({ brand: brand.name, site: brand.siteUrl.replace(/\/$/, ""), symbol: "ZSUG", message: "ZSUG closed at K41.2 on 2026-12-22, above your level of K41.1.", unsub: "#" });
  const configured = !!process.env.RESEND_API_KEY;
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8">
      <p className="mb-2 text-sm"><Link href="/admin" className="text-brand hover:underline">← Admin</Link></p>
      <PageHeader title="Emails" subtitle="What people receive, who gets it, and a way to check it before Friday." />
      {!configured && (
        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <b>Emails are not being sent.</b> RESEND_API_KEY is not set, so alert emails and the weekly summary are only written to the server log. Add RESEND_API_KEY and MAIL_FROM in Vercel to switch them on.
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Can receive email" value={eligible} sub="confirmed address, not wallet-only" />
        <Stat label="Weekly summary on" value={digestOn} sub="opt-in" />
        <Stat label="Alert emails on" value={alertsOn} sub="on unless they turn it off" />
        <Stat label="Last weekly summary" value={lastSent?.digestSentAt ? lastSent.digestSentAt.toISOString().slice(0, 10) : "Never"} sub="sent Fridays after the close" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title={<>Weekly summary <Badge>built for your account, as of now</Badge></>} action={<span className="text-xs text-muted">Subject: {digest.subject}</span>}>
          <iframe title="Weekly summary preview" srcDoc={digest.html} sandbox="" className="h-[640px] w-full rounded-lg border border-line bg-white" />
          <div className="mt-3">
            <ActionForm action={sendTestDigestAction} submit={`Send it to ${a.email}`} className="flex flex-wrap items-center gap-2">{null}</ActionForm>
          </div>
        </Card>
        <Card title={<>Alert email <Badge>example</Badge></>} action={<span className="text-xs text-muted">Subject: {sample.subject}</span>}>
          <iframe title="Alert email preview" srcDoc={sample.html} sandbox="" className="h-[420px] w-full rounded-lg border border-line bg-white" />
          <p className="mt-3 text-sm text-muted">Sent the moment an alert is reached, with a link to the share. People can stop either email from the link at the bottom, from their mail app&apos;s Unsubscribe button, or in <Link href="/profile#email" className="text-brand underline">their settings</Link>.</p>
        </Card>
      </div>
    </div>
  );
}
