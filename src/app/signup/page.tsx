import { AuthForm } from "@/components/AuthForm";

export default function SignupPage({
  searchParams
}: {
  searchParams: { redirect?: string; error?: string };
}) {
  return <AuthForm mode="signup" redirectTo={searchParams.redirect || "/"} initialError={searchParams.error || ""} />;
}

