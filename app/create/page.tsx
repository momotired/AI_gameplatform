import { redirect } from "next/navigation";
import { CreateGameForm } from "@/components/CreateGameForm";
import { PageContainer } from "@/components/PageContainer";
import { getCurrentUser } from "@/lib/auth";

export default async function CreatePage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <PageContainer className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-3xl font-black text-slate-950">Create a new AI game</h1>
        <p className="mt-2 text-sm text-slate-600">Describe a static web mini game and generate a draft bundle.</p>
      </div>
      <CreateGameForm />
    </PageContainer>
  );
}
