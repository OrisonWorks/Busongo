import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PLANS } from "@/config/plans";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmt, fmtDate } from "@/lib/format";
import { changePassword, updateEmailPrefs, updateProfile } from "./actions";
import { mayEmail } from "@/lib/email-send";
import { accountUrl } from "@/lib/web3/near";
import { profilePath } from "@/lib/handles";
import { isWalletOnly } from "@/lib/web3/session";
import { PAYMENTS_ENABLED, WEB3_ENABLED } from "@/config/features";

export const metadata = { title: "Profile" };
export default async function Page() {
  const u = await requireUser("/profile");
  const pays = await prisma.payment.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" } });
  return (
    <div>
      <PageHeader title="Profile"><form action="/logout" method="post"><button className="btn btn-ghost">Sign out</button></form></PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Account">
          <ActionForm action={updateProfile} submit="Save" className="space-y-2">
            <div><label className="label">Email</label><input aria-label="Email" className="input" value={u.email} disabled /></div>
            <div><label className="label">Name</label><input aria-label="Name" name="name" className="input" defaultValue={u.name ?? ""} /></div>
            <div><label className="label">Mobile number</label><input aria-label="Mobile number" name="phone" className="input" defaultValue={u.phone ?? ""} placeholder="0971234567" /></div>
            <div><label className="label">Handle</label><div className="flex items-center gap-1"><span className="text-muted">@</span><input aria-label="Handle" name="handle" className="input" defaultValue={u.handle ?? ""} placeholder="tumelo" maxLength={30} /></div></div>
            <div><label className="label">Bio</label><textarea aria-label="Bio" name="bio" className="input" rows={2} maxLength={280} defaultValue={u.bio ?? ""} placeholder="LuSE dividend investor" /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="profilePublic" defaultChecked={u.profilePublic} /> Public profile with my ledger records</label>
            {u.profilePublic && u.handle && <p className="text-sm"><Link className="text-brand" href={profilePath(u.handle)}>View @{u.handle}</Link></p>}
          </ActionForm>
        </Card>
        {PAYMENTS_ENABLED && (
        <Card title="Plan">
          <div className="text-2xl font-bold">{PLANS[u.effectivePlan].label}</div>
          {u.planExpiresAt && u.effectivePlan !== "FREE" && <p className="text-sm text-muted">Active until {fmtDate(u.planExpiresAt)}</p>}
          <Link href="/pricing" className="btn btn-primary mt-4">Change plan</Link>
        </Card>
        )}
        <Card title="Password">
          {isWalletOnly(u) ? <p className="text-sm text-muted">This account signs in with your wallet, so it has no password.</p> : <ActionForm action={changePassword} submit="Change password" className="space-y-2">
            <input name="current" type="password" placeholder="Current password" className="input" required />
            <input name="password" type="password" placeholder="New password" className="input" required />
          </ActionForm>}
        </Card>
        <Card title={<span id="email" className="scroll-mt-20">Emails</span>}>
          {mayEmail(u) ? (
            <ActionForm action={updateEmailPrefs} submit="Save email settings" className="space-y-3">
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="alertEmails" defaultChecked={u.alertEmails} className="mt-0.5 h-4 w-4" /><span><b>Price alerts</b><span className="block text-muted">An email as soon as one of your alerts is reached, as well as the bell on the site.</span></span></label>
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="weeklyDigest" defaultChecked={u.weeklyDigest} className="mt-0.5 h-4 w-4" /><span><b>Weekly summary</b><span className="block text-muted">Fridays after the market closes: how your watchlist did, alerts reached, the LASI, the kwacha and T-bill yields.</span></span></label>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">{isWalletOnly(u) ? "This account signs in with a wallet and has no email address, so we can't send you emails." : <>Confirm your email address first; then you can choose alert emails and a weekly summary. <Link href="/verify-email" className="text-brand underline">Confirm email</Link></>}</p>
          )}
        </Card>
      </div>
      {WEB3_ENABLED && (
      <Card title="Wallet" className="mt-4">
        {u.nearAccountId ? <p className="break-all text-sm">Linked to <a className="text-brand" href={accountUrl(u.nearAccountId)} target="_blank" rel="noreferrer">{u.nearAccountId}</a>. You can sign in with this wallet, and your public profile shows a verified-wallet badge.</p>
          : <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-muted">Link a wallet to sign in without a password and show a verified-wallet badge on your profile.</p><a href="/api/auth/near/start?link=1" className="btn btn-ghost">Link wallet</a></div>}
      </Card>
      )}
      {PAYMENTS_ENABLED && (
      <Card title="Payments" className="mt-4">
        {pays.length ? <div className="overflow-x-auto"><table className="data"><thead><tr><th>Date</th><th>Plan</th><th className="r">Amount</th><th>Method</th><th>Reference</th><th>Status</th></tr></thead><tbody>
          {pays.map((p) => <tr key={p.id}><td>{fmtDate(p.createdAt)}</td><td>{p.plan} × {p.months}m</td><td className="r">{p.currency === "ZMW" ? `K${fmt(p.amount)}` : `${fmt(p.amount)} ${p.currency}`}</td><td>{p.network ?? p.provider}</td><td className="text-muted">{p.reference}</td><td><Badge color={p.status === "success" ? "green" : p.status === "failed" ? "red" : "amber"}>{p.status}</Badge></td></tr>)}
        </tbody></table></div> : <p className="text-sm text-muted">No payments yet.</p>}
      </Card>
      )}
    </div>
  );
}
