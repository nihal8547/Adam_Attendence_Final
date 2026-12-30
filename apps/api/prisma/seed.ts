import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = "test@admin.com";
  const passwordHash = await bcrypt.hash("password123", 10);

  // 1. Ensure Super Admin exists
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        name: "Super Admin",
        email: adminEmail,
        passwordHash,
        role: "ADMIN",
        status: "ACTIVE",
        department: "Executive Management",
        phone: "+974 4400 1100"
      },
    });
    console.log("✓ Created Super Admin User:", admin.email);
  } else {
    await prisma.user.update({
      where: { id: admin.id },
      data: { passwordHash }
    });
    console.log("✓ Admin User verified:", admin.email);
  }

  // 2. Ensure Sample Work Orders / Jobs exist
  let job1 = await prisma.job.findFirst({ where: { jobNumber: "JOB-2026-001" } });
  if (!job1) {
    job1 = await prisma.job.create({
      data: {
        jobNumber: "JOB-2026-001",
        title: "Express Logistics Courier Delivery",
        description: "Scheduled commercial supply route across Doha metropolitan zone.",
        status: "IN_PROGRESS",
        priority: "HIGH",
        locationName: "West Bay Commercial Center",
        latitude: 25.3215,
        longitude: 51.5284,
        createdById: admin.id,
        startDate: new Date(Date.now() - 3600000),
        dueDate: new Date(Date.now() + 7200000),
      }
    });
  }

  let job2 = await prisma.job.findFirst({ where: { jobNumber: "JOB-2026-002" } });
  if (!job2) {
    job2 = await prisma.job.create({
      data: {
        jobNumber: "JOB-2026-002",
        title: "Lusail Marina HVAC Maintenance",
        description: "On-site precision diagnostics and filter replacements.",
        status: "IN_PROGRESS",
        priority: "MEDIUM",
        locationName: "Lusail Marina Tower 3",
        latitude: 25.3850,
        longitude: 51.5365,
        createdById: admin.id,
        startDate: new Date(Date.now() - 7200000),
        dueDate: new Date(Date.now() + 10800000),
      }
    });
  }

  let job3 = await prisma.job.findFirst({ where: { jobNumber: "JOB-2026-003" } });
  if (!job3) {
    job3 = await prisma.job.create({
      data: {
        jobNumber: "JOB-2026-003",
        title: "The Pearl Site Inspection & Safety Audit",
        description: "Quarterly architectural safety audit and workforce inspection.",
        status: "IN_PROGRESS",
        priority: "URGENT",
        locationName: "The Pearl - Porto Arabia",
        latitude: 25.3712,
        longitude: 51.5510,
        createdById: admin.id,
        startDate: new Date(Date.now() - 1800000),
        dueDate: new Date(Date.now() + 14400000),
      }
    });
  }

  // 3. Operatives definitions
  const operatives = [
    {
      name: "Mike Johnson",
      email: "driver@example.com",
      role: "DRIVER",
      department: "Fleet Logistics",
      phone: "+974 5512 3456",
      jobId: job1.id,
      site: "Express Courier Route 4",
      currentLat: 25.3255,
      currentLng: 51.5230,
      locationText: "West Bay Expressway, Doha",
      waypoints: [
        { lat: 25.2854, lng: 51.5310, minsAgo: 25, status: "Depot Departure" },
        { lat: 25.2950, lng: 51.5300, minsAgo: 20, status: "Corniche In Transit" },
        { lat: 25.3080, lng: 51.5280, minsAgo: 15, status: "West Bay South" },
        { lat: 25.3180, lng: 51.5250, minsAgo: 8, status: "Diplomatic Area" },
        { lat: 25.3255, lng: 51.5230, minsAgo: 1, status: "En Route to Client" },
      ]
    },
    {
      name: "Tariq Al-Mansoor",
      email: "tariq@example.com",
      role: "EMPLOYEE",
      department: "Field Engineering",
      phone: "+974 5588 9911",
      jobId: job2.id,
      site: "Lusail Marina Tower 3",
      currentLat: 25.3860,
      currentLng: 51.5372,
      locationText: "Marina Promenade, Lusail",
      waypoints: [
        { lat: 25.3750, lng: 51.5400, minsAgo: 45, status: "Arrived at Lusail Zone" },
        { lat: 25.3820, lng: 51.5380, minsAgo: 30, status: "Tool Loading Area" },
        { lat: 25.3860, lng: 51.5372, minsAgo: 2, status: "Tower 3 Plant Room" },
      ]
    },
    {
      name: "Omar Khalid",
      email: "omar@example.com",
      role: "DRIVER",
      department: "Heavy Fleet",
      phone: "+974 6622 4488",
      jobId: job3.id,
      site: "The Pearl - Porto Arabia",
      currentLat: 25.3720,
      currentLng: 51.5525,
      locationText: "Porto Arabia Gate 5, The Pearl",
      waypoints: [
        { lat: 25.3400, lng: 51.5450, minsAgo: 35, status: "Pearl Boulevard Interchange" },
        { lat: 25.3600, lng: 51.5490, minsAgo: 18, status: "Porto Arabia Roundabout" },
        { lat: 25.3720, lng: 51.5525, minsAgo: 3, status: "Tower 22 Bay Loading" },
      ]
    },
    {
      name: "Jane Smith",
      email: "supervisor@example.com",
      role: "SUPERVISOR",
      department: "Operations HQ",
      phone: "+974 4433 2211",
      jobId: null,
      site: "Adam Central Operations Hub",
      currentLat: 25.2895,
      currentLng: 51.5150,
      locationText: "Grand Hamad Ave, Doha Central",
      waypoints: [
        { lat: 25.2895, lng: 51.5150, minsAgo: 5, status: "Operations Command Center" }
      ]
    }
  ];

  for (const op of operatives) {
    const user = await prisma.user.upsert({
      where: { email: op.email },
      update: {
        name: op.name,
        role: op.role as any,
        department: op.department,
        phone: op.phone,
        status: "ACTIVE",
        passwordHash
      },
      create: {
        name: op.name,
        email: op.email,
        role: op.role as any,
        department: op.department,
        phone: op.phone,
        status: "ACTIVE",
        passwordHash
      }
    });

    if (op.jobId) {
      await prisma.jobAssignment.upsert({
        where: { jobId_userId: { jobId: op.jobId, userId: user.id } },
        update: {},
        create: {
          jobId: op.jobId,
          userId: user.id
        }
      });
    }

    const existingPunchIn = await prisma.attendanceRecord.findFirst({
      where: { userId: user.id, type: "PUNCH_IN" },
      orderBy: { punchedAt: "desc" }
    });

    if (!existingPunchIn) {
      await prisma.attendanceRecord.create({
        data: {
          userId: user.id,
          type: "PUNCH_IN",
          latitude: op.currentLat,
          longitude: op.currentLng,
          site: op.site,
          locationText: op.locationText,
          punchedAt: new Date(Date.now() - 3600000 * 2)
        }
      });
    }

    for (const wp of op.waypoints) {
      const pingTime = new Date(Date.now() - wp.minsAgo * 60000);
      await prisma.locationPing.create({
        data: {
          userId: user.id,
          latitude: wp.lat,
          longitude: wp.lng,
          status: wp.status,
          recordedAt: pingTime
        }
      });
    }

    console.log(`✓ Seeded ${op.name} (${op.role})`);
  }

  console.log("Seeding complete! All accounts ready with password: password123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
