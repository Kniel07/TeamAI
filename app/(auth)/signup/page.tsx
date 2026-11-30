import { AuthForm } from "@/components/auth/AuthForm";

export const metadata = { title: "Sign up · Dotty" };

export default function SignupPage() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Start your office</h1>
      <p className="mb-6 text-sm text-muted-foreground">One account, one building, a whole team of bots.</p>
      <AuthForm mode="signup" />
    </>
  );
}
