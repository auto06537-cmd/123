import RegisterPageClient from "@/components/RegisterPageClient";

export default function RegisterPage({
  searchParams,
}: {
  searchParams?: { next?: string };
}) {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
  const nextPath = typeof searchParams?.next === "string" ? searchParams.next : undefined;

  return <RegisterPageClient googleEnabled={googleEnabled} nextPath={nextPath} />;
}
