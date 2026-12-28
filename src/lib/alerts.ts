import { prisma } from "./db";
import { sendAlertEmail } from "./email-send";

export const ALERT_METRICS = [
  { id: "close", label: "Closing price" },
  { id: "changePct", label: "Daily % change" },
  { id: "volume", label: "Volume traded" },
  { id: "value", label: "Value traded (K)" },
] as const;
export const ALERT_OPS = [
  { id: "gt", label: "rises above" },
  { id: "lt", label: "falls below" },
] as const;

const WHAT: Record<string, string> = { close: "closed at", changePct: "moved", volume: "traded a volume of", value: "traded a value of" };
const fmtV = (metric: string, v: number) => (metric === "close" || metric === "value" ? `K${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : metric === "changePct" ? `${v.toFixed(2)}%` : v.toLocaleString("en-US"));

/** The notification text for a triggered alert, in plain words. */
export function alertMessage(symbol: string, metric: string, op: string, threshold: number, v: number, date: string) {
  return `${symbol} ${WHAT[metric] ?? metric} ${fmtV(metric, v)} on ${date}, ${op === "gt" ? "above" : "below"} your level of ${fmtV(metric, threshold)}.`;
}

export async function evaluateAlerts() {
  const alerts = await prisma.alert.findMany({ where: { active: true }, include: { security: true, user: { select: { id: true, email: true, emailVerified: true, alertEmails: true } } } });
  let fired = 0;
  for (const a of alerts) {
    const bars = await prisma.priceBar.findMany({ where: { securityId: a.securityId }, orderBy: { date: "desc" }, take: 2 });
    if (!bars.length) continue;
    const [b, prev] = bars;
    const v =
      a.metric === "close" ? b.close
      : a.metric === "changePct" ? (prev ? (b.close / prev.close - 1) * 100 : null)
      : a.metric === "volume" ? b.volume
      : b.value;
    if (v == null) continue;
    const hit = a.operator === "gt" ? v > a.threshold : v < a.threshold;
    if (!hit) continue;
    fired++;
    await prisma.$transaction([
      prisma.alert.update({ where: { id: a.id }, data: { active: false, triggeredAt: new Date() } }),
      prisma.notification.create({
        data: {
          userId: a.userId,
          title: `${a.security.symbol} ${a.operator === "gt" ? "rose above" : "fell below"} your alert`,
          body: alertMessage(a.security.symbol, a.metric, a.operator, a.threshold, v, b.date.toISOString().slice(0, 10)),
        },
      }),
    ]);
    await sendAlertEmail(a.user, a.security.symbol, alertMessage(a.security.symbol, a.metric, a.operator, a.threshold, v, b.date.toISOString().slice(0, 10)));
  }
  return fired;
}
