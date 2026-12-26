import { redirect } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { CreateProjectForm } from "@/components/projects/create-project-form";
import { requireAppSession } from "@/lib/app-session";
import { canCreateProject } from "@/lib/rbac";

export default async function NewProjectPage() {
  const { user } = await requireAppSession();
  if (!canCreateProject(user.role)) redirect("/projects");

  return (
    <>
      <PageHeader
        title="Add project"
        description="Create a development, seed towers and units, then attach pricing, leads, and call sheets."
      />
      <CreateProjectForm />
    </>
  );
}
