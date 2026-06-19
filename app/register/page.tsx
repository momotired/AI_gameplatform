import Link from "next/link";
import { RegisterForm } from "@/components/RegisterForm";
import { PageContainer } from "@/components/PageContainer";
import { getDictionary } from "@/lib/i18n";

export default async function RegisterPage() {
  const dictionary = await getDictionary();

  return (
    <PageContainer className="max-w-xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">{dictionary.register.title}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {dictionary.register.existing}{" "}
          <Link href="/login" className="font-semibold text-cyan-700 hover:underline">
            {dictionary.register.login}
          </Link>
        </p>
      </div>
      <RegisterForm dictionary={dictionary.register} />
    </PageContainer>
  );
}
