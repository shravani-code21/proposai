import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const updateSchema = z.object({
  question: z.string().trim().min(3).max(400).optional(),
  answer: z.string().trim().min(3).max(4000).optional(),
  category: z
    .enum(["GENERAL", "PRICING", "POSSESSION", "RERA", "AMENITIES", "LOAN", "OBJECTION"])
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; faqId: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!canAccessAdmin(authz.user.role) && !isManagerOpsRole(authz.user.role)) {
    return forbidden();
  }

  const { id, faqId } = await context.params;
  const existing = await prisma.projectFaq.findFirst({
    where: { id: faqId, projectId: id, tenantId: authz.user.tenantId },
  });
  if (!existing) return notFound("FAQ not found");

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const updated = await prisma.projectFaq.update({
    where: { id: faqId },
    data: {
      ...(parsed.data.question !== undefined ? { question: parsed.data.question } : {}),
      ...(parsed.data.answer !== undefined ? { answer: parsed.data.answer } : {}),
      ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
    },
  });

  await audit(authz.user, "project_faq", faqId, "UPDATE", { projectId: id });
  return NextResponse.json({ faq: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; faqId: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!canAccessAdmin(authz.user.role) && !isManagerOpsRole(authz.user.role)) {
    return forbidden();
  }

  const { id, faqId } = await context.params;
  const existing = await prisma.projectFaq.findFirst({
    where: { id: faqId, projectId: id, tenantId: authz.user.tenantId },
  });
  if (!existing) return notFound("FAQ not found");

  await prisma.projectFaq.delete({ where: { id: faqId } });
  await audit(authz.user, "project_faq", faqId, "DELETE", { projectId: id });

  return NextResponse.json({ ok: true });
}
