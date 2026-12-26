import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session-user";
import { isManagerRole } from "@/lib/rbac";
import { getWaQrState } from "@/lib/integrations/wa-qr";
import { WhatsAppQrClient } from "./whatsapp-qr-client";

export default async function AdminWhatsAppPage() {
  const user = await requireSession();
  if (!isManagerRole(user.role) || !user.tenantId) {
    redirect("/admin");
  }

  const initial = getWaQrState(user.tenantId);

  return <WhatsAppQrClient initial={initial} />;
}
