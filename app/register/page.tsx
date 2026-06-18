import Link from "next/link";
import { RegisterForm } from "@/components/RegisterForm";
import { PageContainer } from "@/components/PageContainer";

export default function RegisterPage() {
  return (
    <PageContainer className="max-w-xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">Create your account</h1>
        <p className="mt-2 text-sm text-slate-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-cyan-700 hover:underline">
            Login
          </Link>
        </p>
      </div>
      <RegisterForm />
    </PageContainer>
  );
}
