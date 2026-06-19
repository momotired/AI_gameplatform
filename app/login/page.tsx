import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { PageContainer } from "@/components/PageContainer";
import { getDictionary } from "@/lib/i18n";

export default async function LoginPage() {
  const dictionary = await getDictionary();

  return (
    <PageContainer className="max-w-xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">{dictionary.login.title}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {dictionary.login.newUser}{" "}
          <Link href="/register" className="font-semibold text-cyan-700 hover:underline">
            {dictionary.login.register}
          </Link>
        </p>
      </div>
      <LoginForm dictionary={dictionary.login} />
    </PageContainer>
  );
}
