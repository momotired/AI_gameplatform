import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { PageContainer } from "@/components/PageContainer";

export default function LoginPage() {
  return (
    <PageContainer className="max-w-xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">Login</h1>
        <p className="mt-2 text-sm text-slate-600">
          New to GameForge AI?{" "}
          <Link href="/register" className="font-semibold text-cyan-700 hover:underline">
            Register
          </Link>
        </p>
      </div>
      <LoginForm />
    </PageContainer>
  );
}
