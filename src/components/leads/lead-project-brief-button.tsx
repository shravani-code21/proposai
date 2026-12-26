"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { ProjectBriefDrawer } from "@/components/projects/project-brief-drawer";
import { Button } from "@/components/ui/button";
import type { ProjectBriefData } from "@/lib/project-brief-types";

export function LeadProjectBriefButton({
  project,
  lead,
}: {
  project: ProjectBriefData;
  lead: { id: string; contactName: string; phone: string };
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <FileText className="h-4 w-4" />
        Project brief &amp; WhatsApp PDFs
      </Button>
      <ProjectBriefDrawer
        open={open}
        onClose={() => setOpen(false)}
        project={project}
        lead={lead}
      />
    </>
  );
}
