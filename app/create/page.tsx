import { redirect } from "next/navigation";
import { CreateGameForm } from "@/components/CreateGameForm";
import { PageContainer } from "@/components/PageContainer";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export default async function CreatePage() {
  const [user, dictionary] = await Promise.all([getCurrentUser(), getDictionary()]);

  if (!user) {
    redirect("/login");
  }

  return (
    <PageContainer className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">{dictionary.create.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{dictionary.create.subtitle}</p>
      </div>
      <CreateGameForm dictionary={dictionary.create} />
    </PageContainer>
  );
}
