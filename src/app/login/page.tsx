import { AuthForm } from "@/components/AuthForm";

export default function LoginPage({
  searchParams
}: {
  searchParams: { redirect?: string; error?: string };
}) {
  return <AuthForm mode="login" redirectTo={searchParams.redirect || "/"} initialError={searchParams.error || ""} />;
}

