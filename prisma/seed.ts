import "dotenv/config";
import type { ProjectLead } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";

const UNIT_STATUSES = [
  "AVAILABLE",
  "ON_HOLD",
  "BLOCKED",
  "TOKEN_PENDING",
  "BOOKED",
  "CANCELLED",
] as const;

const LEAD_STAGES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SITE_VISIT",
  "NEGOTIATION",
  "TOKEN",
  "BOOKED",
  "LOST",
] as const;

const LEAD_SOURCES = [
  "WEBSITE",
  "GOOGLE_ADS",
  "FACEBOOK",
  "WALK_IN",
  "REFERRAL",
  "CHANNEL_PARTNER",
  "PORTAL_99ACRES",
  "COLD_CALL",
] as const;

const FIRST_NAMES = [
  "Aarav",
  "Vivaan",
  "Aditya",
  "Vihaan",
  "Arjun",
  "Sai",
  "Reyansh",
  "Ayaan",
  "Krishna",
  "Ishaan",
  "Ananya",
  "Diya",
  "Aadhya",
  "Pari",
  "Myra",
  "Sara",
  "Ira",
  "Navya",
  "Kiara",
  "Riya",
];

const LAST_NAMES = [
  "Sharma",
  "Patel",
  "Reddy",
  "Iyer",
  "Gupta",
  "Singh",
  "Khan",
  "Mehta",
  "Joshi",
  "Nair",
];

function pick<T>(arr: readonly T[], index: number): T {
  return arr[index % arr.length];
}

function randomInt(min: number, max: number, seed: number): number {
  const x = Math.sin(seed) * 10000;
  return Math.floor(min + (x - Math.floor(x)) * (max - min + 1));
}

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  await prisma.auditLog.deleteMany();
  await prisma.paymentSchedule.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.cpLeadLock.deleteMany();
  await prisma.callAiAnalysis.deleteMany();
  await prisma.callLog.deleteMany();
  await prisma.callSheetItem.deleteMany();
  await prisma.callSheet.deleteMany();
  await prisma.siteVisit.deleteMany();
  await prisma.unitHold.deleteMany();
  await prisma.costSheet.deleteMany();
  await prisma.channelPartner.deleteMany();
  await prisma.projectLead.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.unit.deleteMany();
  await prisma.tower.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();

  const tenant = await prisma.tenant.create({
    data: {
      name: "Auric Homes",
      slug: "auric-homes",
    },
  });

  const greenValley = await prisma.project.create({
    data: {
      tenantId: tenant.id,
      name: "Green Valley Residences",
      slug: "green-valley-residences",
      projectType: "RESIDENTIAL",
      address: "Survey No. 142, Baner–Pashan Link Road",
      city: "Pune",
      state: "Maharashtra",
    },
  });

  const skyline = await prisma.project.create({
    data: {
      tenantId: tenant.id,
      name: "Skyline Commercial",
      slug: "skyline-commercial",
      projectType: "COMMERCIAL",
      address: "Hinjawadi Phase 2, Rajiv Gandhi Infotech Park",
      city: "Pune",
      state: "Maharashtra",
    },
  });

  await prisma.constructionUpdate.createMany({
    data: [
      {
        projectId: greenValley.id,
        label: "Foundation complete",
        percentComplete: 100,
        targetDate: "Mar 2025",
        sortOrder: 0,
      },
      {
        projectId: greenValley.id,
        label: "Structure – 10th slab",
        percentComplete: 72,
        targetDate: "Dec 2025",
        sortOrder: 1,
      },
      {
        projectId: greenValley.id,
        label: "Brickwork & plaster",
        percentComplete: 40,
        targetDate: "Jun 2026",
        sortOrder: 2,
      },
      {
        projectId: greenValley.id,
        label: "Possession handover",
        percentComplete: 0,
        targetDate: "Dec 2027",
        sortOrder: 3,
      },
    ],
  });

  await prisma.routingRule.createMany({
    data: [
      {
        tenantId: tenant.id,
        name: "New inbound lead",
        slaMinutes: 15,
        assignPool: "TELECALLERS",
        projectId: greenValley.id,
        description: "Round-robin telecallers for Green Valley",
      },
      {
        tenantId: tenant.id,
        name: "Site visit booked",
        slaMinutes: 120,
        assignPool: "FIELD",
        description: "Confirm field executive within 2 hours",
      },
      {
        tenantId: tenant.id,
        name: "CP locked lead",
        slaMinutes: 2880,
        assignPool: "MANAGERS",
        description: "Notify CP manager before exclusivity expiry",
      },
    ],
  });

  const gvTowers = await Promise.all(
    ["Tower A", "Tower B", "Tower C"].map((name, i) =>
      prisma.tower.create({
        data: { projectId: greenValley.id, name, floors: 12 + i * 2, sortOrder: i },
      }),
    ),
  );

  const skTowers = await Promise.all(
    ["Block 1", "Block 2"].map((name, i) =>
      prisma.tower.create({
        data: { projectId: skyline.id, name, floors: 8, sortOrder: i },
      }),
    ),
  );

  const unitTypesRes = ["2 BHK", "2.5 BHK", "3 BHK"];
  const unitTypesCom = ["SHOP", "OFFICE", "SHOWROOM"];
  const allUnits: { id: string; status: string; projectId: string; basePrice: number }[] =
    [];

  for (let t = 0; t < gvTowers.length; t++) {
    const tower = gvTowers[t];
    const unitsPerTower = t === 0 ? 18 : 15;
    for (let u = 1; u <= unitsPerTower; u++) {
      const floor = Math.ceil(u / 3);
      const status = pick(UNIT_STATUSES, t * 20 + u);
      const basePrice = 45_00_000 + floor * 1_25_000 + (u % 5) * 50_000;
      const unit = await prisma.unit.create({
        data: {
          towerId: tower.id,
          unitNumber: `${tower.name.replace(/\s/g, "")}-${String(floor).padStart(2, "0")}${String(u % 10)}`,
          floor,
          unitType: pick(unitTypesRes, u),
          carpetArea: 850 + (u % 4) * 120,
          builtUpArea: 1100 + (u % 4) * 150,
          basePrice,
          facing: pick(["East", "West", "North", "Garden"], u),
          status,
        },
      });
      allUnits.push({
        id: unit.id,
        status: unit.status,
        projectId: greenValley.id,
        basePrice,
      });
    }
  }

  for (let t = 0; t < skTowers.length; t++) {
    const tower = skTowers[t];
    for (let u = 1; u <= 12; u++) {
      const floor = Math.ceil(u / 2);
      const status = pick(UNIT_STATUSES, 40 + t * 12 + u);
      const basePrice = 85_00_000 + floor * 2_50_000;
      const unit = await prisma.unit.create({
        data: {
          towerId: tower.id,
          unitNumber: `SK-${t + 1}-${floor}${u % 10}`,
          floor,
          unitType: pick(unitTypesCom, u),
          carpetArea: 400 + (u % 3) * 200,
          builtUpArea: 520 + (u % 3) * 250,
          basePrice,
          facing: "Road",
          status,
        },
      });
      allUnits.push({
        id: unit.id,
        status: unit.status,
        projectId: skyline.id,
        basePrice,
      });
    }
  }

  const users = await Promise.all([
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "superadmin@propos.ai",
        passwordHash,
        fullName: "Asha Kapoor",
        phone: "+919876543200",
        role: "SUPER_ADMIN",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "director@propos.ai",
        passwordHash,
        fullName: "Rahul Mehta",
        phone: "+919876543210",
        role: "DIRECTOR",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "head@propos.ai",
        passwordHash,
        fullName: "Priya Nair",
        phone: "+919876543211",
        role: "PROJECT_HEAD",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "manager@propos.ai",
        passwordHash,
        fullName: "Ankit Sharma",
        phone: "+919876543212",
        role: "SALES_MANAGER",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "caller@propos.ai",
        passwordHash,
        fullName: "Neha Joshi",
        phone: "+919876543213",
        role: "TELECALLER",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "field@propos.ai",
        passwordHash,
        fullName: "Karan Patel",
        phone: "+919876543214",
        role: "FIELD_SALES",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "cp@propos.ai",
        passwordHash,
        fullName: "Vikram Desai",
        phone: "+919876543215",
        role: "EXTERNAL_CP",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "postsales@propos.ai",
        passwordHash,
        fullName: "Meera Iyer",
        phone: "+919876543216",
        role: "POST_SALES",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "accounts@propos.ai",
        passwordHash,
        fullName: "Suresh Gupta",
        phone: "+919876543217",
        role: "ACCOUNTS",
      },
    }),
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: "buyer@propos.ai",
        passwordHash,
        fullName: "Aditya Rao",
        phone: "+919876543218",
        role: "BUYER",
      },
    }),
  ]);

  const [
    _superAdmin,
    director,
    projectHead,
    salesManager,
    telecaller,
    fieldSales,
    externalCp,
    postSales,
    accounts,
    buyer,
  ] = users;
  void _superAdmin;

  const channelPartner = await prisma.channelPartner.create({
    data: {
      tenantId: tenant.id,
      userId: externalCp.id,
      firmName: "Desai Realty Partners",
      contactPerson: externalCp.fullName,
      reraId: "A52100012345",
      phone: "+919845612300",
      email: "partners@desairealty.in",
      commissionRate: 2.5,
    },
  });

  await prisma.channelPartner.create({
    data: {
      tenantId: tenant.id,
      firmName: "Pune Property Hub",
      contactPerson: "Sanjay Kulkarni",
      phone: "+919701234567",
      email: "leads@punepropertyhub.com",
      commissionRate: 2.0,
    },
  });

  const contacts = [];
  for (let i = 0; i < 40; i++) {
    const first = pick(FIRST_NAMES, i);
    const last = pick(LAST_NAMES, i + 3);
    const contact = await prisma.contact.create({
      data: {
        tenantId: tenant.id,
        fullName: `${first} ${last}`,
        phone: `+9198${String(10000000 + i).slice(-8)}`,
        email: i % 3 === 0 ? `${first.toLowerCase()}.${last.toLowerCase()}@email.com` : null,
        city: pick(["Pune", "Mumbai", "Bangalore", "Hyderabad"], i),
        source: pick(LEAD_SOURCES, i),
      },
    });
    contacts.push(contact);
  }

  const assignees = [salesManager, telecaller, fieldSales, projectHead];
  const projects = [greenValley, skyline];
  const leads: ProjectLead[] = [];

  for (let i = 0; i < 50; i++) {
    const project = pick(projects, i);
    const contact = contacts[i % contacts.length];
    const stage = pick(LEAD_STAGES, i);
    const aiScore = randomInt(35, 98, i + 1);
    const lead = await prisma.projectLead.create({
      data: {
        tenantId: tenant.id,
        projectId: project.id,
        contactId: contact.id,
        assignedToId: pick(assignees, i).id,
        stage,
        source: pick(LEAD_SOURCES, i + 2),
        subSource: i % 5 === 0 ? "Festive Campaign" : "Inbound",
        aiScore,
        aiScoreReason:
          aiScore > 80
            ? "Strong budget fit, site-visit intent, short decision window"
            : aiScore > 60
              ? "Moderate fit; needs follow-up on configuration preference"
              : "Low intent signals; nurture with brochure and callback",
        budgetMin: 40_00_000 + (i % 6) * 5_00_000,
        budgetMax: 55_00_000 + (i % 6) * 8_00_000,
        preferredUnit: pick(["2 BHK", "3 BHK", "SHOP"], i),
        notes: i % 4 === 0 ? "Asked for west-facing inventory." : null,
        callStatus: stage === "LOST" ? "DONE" : stage === "NEW" ? "OPEN" : "IN_PROGRESS",
        lastDisposition:
          stage === "NEW"
            ? null
            : pick(
                ["NO_ANSWER", "CALLBACK", "INTERESTED", "POSSIBLE_BUYER", "BUSY"] as const,
                i,
              ),
        intentTag: i % 7 === 0 ? "POSSIBLE_BUYER" : null,
        attemptCount: stage === "NEW" ? 0 : randomInt(1, 4, i + 5),
        nextFollowUpAt:
          stage === "NEW" || stage === "LOST"
            ? null
            : new Date(Date.now() + randomInt(1, 48, i) * 3_600_000),
        lastContactAt: new Date(Date.now() - i * 86_400_000 * 2),
      },
    });
    leads.push(lead);
  }

  const openLeadsGv = leads.filter(
    (l) => l.projectId === greenValley.id && l.callStatus !== "DONE",
  );
  const openLeadsSk = leads.filter(
    (l) => l.projectId === skyline.id && l.callStatus !== "DONE",
  );

  await prisma.callSheet.create({
    data: {
      tenantId: tenant.id,
      projectId: greenValley.id,
      name: "Morning dial — Green Valley",
      description: "Fresh + no-answer retry queue for Neha",
      status: "ACTIVE",
      assignedToId: telecaller.id,
      createdById: salesManager.id,
      items: {
        create: openLeadsGv.slice(0, 18).map((lead, index) => ({
          projectLeadId: lead.id,
          sortOrder: index,
          status: lead.attemptCount > 0 ? "OPEN" : "PENDING",
          disposition: lead.lastDisposition,
        })),
      },
    },
  });

  await prisma.callSheet.create({
    data: {
      tenantId: tenant.id,
      projectId: skyline.id,
      name: "Skyline commercial callbacks",
      description: "Possible buyers and callback requests",
      status: "ACTIVE",
      assignedToId: telecaller.id,
      createdById: salesManager.id,
      items: {
        create: openLeadsSk.slice(0, 12).map((lead, index) => ({
          projectLeadId: lead.id,
          sortOrder: index,
          status: lead.attemptCount > 0 ? "OPEN" : "PENDING",
          disposition: lead.lastDisposition,
        })),
      },
    },
  });

  const cpLockedLeads = leads.filter((_, i) => i % 11 === 0).slice(0, 4);
  for (const lead of cpLockedLeads) {
    await prisma.cpLeadLock.create({
      data: {
        channelPartnerId: channelPartner.id,
        projectLeadId: lead.id,
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
      },
    });
  }

  const callers = [telecaller, salesManager, fieldSales];
  for (let i = 0; i < 35; i++) {
    const lead = leads[i % leads.length];
    const user = pick(callers, i);
    const callLog = await prisma.callLog.create({
      data: {
        projectLeadId: lead.id,
        userId: user.id,
        direction: i % 3 === 0 ? "INBOUND" : "OUTBOUND",
        durationSec: 120 + randomInt(0, 480, i),
        outcome: pick(
          ["CONNECTED", "NO_ANSWER", "CALLBACK_REQUESTED", "INTERESTED", "NOT_INTERESTED"],
          i,
        ),
        notes: i % 2 === 0 ? "Discussed payment plan and possession timeline." : null,
        calledAt: new Date(Date.now() - i * 43_200_000),
      },
    });

    if (i % 2 === 0) {
      await prisma.callAiAnalysis.create({
        data: {
          callLogId: callLog.id,
          sentiment: pick(["POSITIVE", "NEUTRAL", "MIXED"], i),
          intent: pick(["SITE_VISIT", "PRICING", "FLOOR_PLAN", "OBJECTION"], i),
          summary:
            "Customer compared 3 BHK with nearby projects; requested cost sheet and site visit slot.",
          nextBestAction: pick(
            ["Schedule site visit", "Send cost sheet", "Manager callback", "Share brochure"],
            i,
          ),
          objectionTags: JSON.stringify(["Price", "Possession date"].slice(0, (i % 2) + 1)),
          qualityScore: randomInt(65, 95, i + 10),
        },
      });
    }
  }

  for (let i = 0; i < 18; i++) {
    const lead = leads[i + 5];
    const project = projects[i % 2];
    await prisma.siteVisit.create({
      data: {
        projectLeadId: lead.id,
        projectId: project.id,
        userId: fieldSales.id,
        scheduledAt: new Date(Date.now() + (i - 9) * 86_400_000),
        status: pick(["SCHEDULED", "COMPLETED", "NO_SHOW", "RESCHEDULED"], i),
        feedback:
          i % 3 === 0 ? "Liked sample flat; wants inventory on higher floor." : null,
        completedAt: i % 3 === 0 ? new Date(Date.now() - i * 86_400_000) : null,
      },
    });
  }

  const holdableUnits = allUnits.filter((u) =>
    ["AVAILABLE", "ON_HOLD"].includes(u.status),
  );
  for (let i = 0; i < 6; i++) {
    const unit = holdableUnits[i];
    if (!unit) continue;
    const lead = leads[10 + i];
    await prisma.unitHold.create({
      data: {
        unitId: unit.id,
        userId: salesManager.id,
        projectLeadId: lead.id,
        reason: "Customer shortlisting for family review",
        expiresAt: new Date(Date.now() + (3 + i) * 86_400_000),
        releasedAt: i % 3 === 0 ? new Date() : null,
        status: i % 3 === 0 ? "RELEASED" : "ACTIVE",
      },
    });
    if (unit.status === "AVAILABLE") {
      await prisma.unit.update({
        where: { id: unit.id },
        data: { status: "ON_HOLD" },
      });
    }
  }

  for (let i = 0; i < 8; i++) {
    const unit = allUnits[i * 5];
    const projectId = unit.projectId;
    const base = unit.basePrice;
    const floorRise = 1_50_000;
    const parking = 3_50_000;
    const club = 2_00_000;
    const gstRate = 0.05;
    const subtotal = base + floorRise + parking + club;
    const total = Math.round(subtotal * (1 + gstRate));
    await prisma.costSheet.create({
      data: {
        projectId,
        unitId: unit.id,
        name: `All-inclusive — Unit ${i + 1}`,
        basePrice: base,
        floorRise,
        parking,
        club,
        gstRate,
        total,
        breakdown: JSON.stringify({
          base,
          floorRise,
          parking,
          club,
          gst: Math.round(subtotal * gstRate),
        }),
      },
    });
  }

  await prisma.costSheet.create({
    data: {
      projectId: greenValley.id,
      name: "Green Valley — Standard 2 BHK template",
      basePrice: 48_00_000,
      floorRise: 1_00_000,
      parking: 3_50_000,
      club: 1_75_000,
      gstRate: 0.05,
      total: Math.round((48_00_000 + 1_00_000 + 3_50_000 + 1_75_000) * 1.05),
    },
  });

  const bookableUnits = allUnits.filter((u) =>
    ["BOOKED", "TOKEN_PENDING"].includes(u.status),
  );
  const buyerContact =
    contacts.find((c) => c.phone === buyer.phone) ??
    (await prisma.contact.create({
      data: {
        tenantId: tenant.id,
        fullName: buyer.fullName,
        phone: buyer.phone ?? "+919876543218",
        email: buyer.email,
        source: "BOOKING",
      },
    }));

  const bookings = [];
  for (let i = 0; i < Math.min(4, bookableUnits.length); i++) {
    const unit = bookableUnits[i];
    const lead = leads[20 + i];
    const agreementValue = unit.basePrice + 8_00_000;
    const booking = await prisma.booking.create({
      data: {
        tenantId: tenant.id,
        projectId: unit.projectId,
        unitId: unit.id,
        contactId: i === 0 ? buyerContact.id : contacts[5 + i].id,
        projectLeadId: lead.id,
        salesExecutiveId: salesManager.id,
        status: i % 2 === 0 ? "BOOKED" : "TOKEN_PENDING",
        bookingAmount: 5_00_000,
        agreementValue,
        tokenNumber: `TKN-GV-2025-${100 + i}`,
        bookedAt: new Date(Date.now() - i * 7 * 86_400_000),
      },
    });
    bookings.push(booking);
  }

  const milestones = [
    { milestone: "Booking amount", pct: 0.1 },
    { milestone: "Agreement signing", pct: 0.2 },
    { milestone: "Slab — 4th floor", pct: 0.15 },
    { milestone: "Slab — 8th floor", pct: 0.15 },
    { milestone: "Slab — top slab", pct: 0.2 },
    { milestone: "Possession", pct: 0.2 },
  ];

  for (const booking of bookings) {
    const agreement = booking.agreementValue ?? 50_00_000;
    for (let m = 0; m < milestones.length; m++) {
      const { milestone, pct } = milestones[m];
      const amount = Math.round(agreement * pct);
      await prisma.paymentSchedule.create({
        data: {
          bookingId: booking.id,
          milestone,
          dueDate: new Date(Date.now() + (m + 1) * 45 * 86_400_000),
          amount,
          status:
            m === 0 ? "PAID" : m === 1 ? "PENDING" : pick(["PENDING", "OVERDUE"], m),
          paidAt: m === 0 ? new Date(Date.now() - 10 * 86_400_000) : null,
          receiptRef: m === 0 ? `RCP-${booking.id.slice(-6).toUpperCase()}` : null,
        },
      });
    }
  }

  const auditEntries = [
    {
      entityType: "ProjectLead",
      entityId: leads[0].id,
      action: "LEAD_CREATED",
      metadata: JSON.stringify({ source: leads[0].source }),
    },
    {
      entityType: "Unit",
      entityId: allUnits[0].id,
      action: "STATUS_CHANGED",
      metadata: JSON.stringify({ from: "AVAILABLE", to: allUnits[0].status }),
    },
    {
      entityType: "Booking",
      entityId: bookings[0]?.id ?? leads[0].id,
      action: "BOOKING_CONFIRMED",
      metadata: JSON.stringify({ tokenNumber: "TKN-GV-2025-100" }),
    },
    {
      entityType: "User",
      entityId: salesManager.id,
      action: "LEAD_ASSIGNED",
      metadata: JSON.stringify({ count: 12 }),
    },
    {
      entityType: "ChannelPartner",
      entityId: channelPartner.id,
      action: "CP_LEAD_LOCKED",
      metadata: JSON.stringify({ locks: cpLockedLeads.length }),
    },
  ];

  for (const entry of auditEntries) {
    await prisma.auditLog.create({
      data: {
        tenantId: tenant.id,
        userId: director.id,
        ...entry,
      },
    });
  }

  await prisma.auditLog.createMany({
    data: Array.from({ length: 8 }, (_, i) => ({
      tenantId: tenant.id,
      userId: pick([director, projectHead, accounts, postSales], i).id,
      entityType: pick(["ProjectLead", "CallLog", "SiteVisit", "PaymentSchedule"], i),
      entityId: leads[i % leads.length].id,
      action: pick(["UPDATE", "EXPORT", "VIEW", "PAYMENT_RECORDED"], i),
      metadata: JSON.stringify({ seed: true, index: i }),
      createdAt: new Date(Date.now() - i * 12 * 3_600_000),
    })),
  });

  const callSheetCount = await prisma.callSheet.count();
  const counts = {
    tenants: 1,
    projects: 2,
    towers: gvTowers.length + skTowers.length,
    units: allUnits.length,
    users: users.length,
    contacts: contacts.length,
    projectLeads: leads.length,
    callSheets: callSheetCount,
    channelPartners: 2,
  };

  console.log("PropOS seed completed:", counts);
  console.log("Demo login: any *@propos.ai user / password: password123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });