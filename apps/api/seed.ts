import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = [
    {
      name: "John Doe",
      email: "john@example.com",
      passwordHash: "hashedpassword",
      role: "EMPLOYEE",
      department: "Maintenance"
    },
    {
      name: "Jane Smith",
      email: "jane@example.com",
      passwordHash: "hashedpassword",
      role: "SUPERVISOR",
      department: "Operations"
    },
    {
      name: "Mike Johnson",
      email: "mike@example.com",
      passwordHash: "hashedpassword",
      role: "DRIVER",
      department: "Logistics"
    },
    {
      name: "Admin User",
      email: "admin@example.com",
      passwordHash: "hashedpassword",
      role: "ADMIN",
      department: "IT"
    }
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        ...user,
        role: user.role as any
      }
    });
  }

  console.log("Seeding finished. Added 4 users.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
