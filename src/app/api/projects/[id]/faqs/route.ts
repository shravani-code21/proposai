import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const ALLOWED_CATEGORIES = [
  "GENERAL",
  "PRICING",
  "POSSESSION",
  "RERA",
  "AMENITIES",
  "LOAN",
  "OBJECTION",
] as const;

const createSchema = z.object({
  question: z.string().trim().min(3, "Question is required").max(400),
  answer: z.string().trim().min(3, "Answer is required").max(4000),
  category: z.enum(ALLOWED_CATEGORIES).default("GENERAL"),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();

  const { id } = await context.params;
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  const faqs = await prisma.projectFaq.findMany({
    where: {
      tenantId: authz.user.tenantId,
      projectId: id,
      ...(q
        ? {
            OR: [
              { question: { contains: q } },
              { answer: { contains: q } },
              { category: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ faqs });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!canAccessAdmin(authz.user.role) && !isManagerOpsRole(authz.user.role)) {
    return forbidden();
  }

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, tenantId: authz.user.tenantId },
    select: { id: true },
  });
  if (!project) return notFound("Project not found");

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid FAQ payload");
  }

  const faq = await prisma.projectFaq.create({
    data: {
      tenantId: authz.user.tenantId,
      projectId: id,
      question: parsed.data.question,
      answer: parsed.data.answer,
      category: parsed.data.category,
      createdById: authz.user.id,
    },
  });

  await audit(authz.user, "project_faq", faq.id, "CREATE", {
    projectId: id,
    category: faq.category,
  });

  return NextResponse.json({ faq }, { status: 201 });
}
