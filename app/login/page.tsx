import LoginPageClient from "@/components/LoginPageClient";
import { isDevelopmentPreviewEnabled } from "@/lib/development-preview-access";

export default function LoginPage({
  searchParams,
}: {
  searchParams?: { next?: string };
}) {
  // NODE_ENV is inlined as "production" in production builds. The private flag
  // is an additional opt-in for the local development server only.
  const previewEnabled = isDevelopmentPreviewEnabled(
    process.env.NODE_ENV,
    process.env.ENABLE_UI_PREVIEW,
  );
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
  const nextPath = typeof searchParams?.next === "string" ? searchParams.next : undefined;

  return (
    <LoginPageClient
      previewEnabled={previewEnabled}
      googleEnabled={googleEnabled}
      nextPath={nextPath}
    />
  );
}
