import AuthForm from "@/components/AuthForm";
import { verifyEmail } from "../actions";

export const metadata = { title: "Confirm your email" };
// A button rather than confirming on page load: mail scanners open links in emails automatically.
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Confirm your email</h1>
      <AuthForm action={verifyEmail} submit="Confirm" hidden={{ token }} fields={[]} />
    </>
  );
}
