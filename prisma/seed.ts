import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const SALT_ROUNDS = 10;

const UserRole = {
  ADMIN: 'ADMIN',
  PARTNER: 'PARTNER',
  VIEWER: 'VIEWER',
} as const;

async function main() {
  console.log('Seeding database...');

  // Clear existing data
  await prisma.ledger.deleteMany();
  await prisma.order.deleteMany();
  await prisma.partner.deleteMany();
  await prisma.user.deleteMany();
  await prisma.idempotencyKey.deleteMany();

  // Create users
  const adminPassword = await bcrypt.hash('admin123', SALT_ROUNDS);
  const partner1Password = await bcrypt.hash('partner123', SALT_ROUNDS);
  const partner2Password = await bcrypt.hash('partner456', SALT_ROUNDS);
  const viewerPassword = await bcrypt.hash('viewer123', SALT_ROUNDS);

  // Create admin user
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@example.com',
      password: adminPassword,
      role: UserRole.ADMIN,
    },
  });

  // Create partner users with partners
  const partner1User = await prisma.user.create({
    data: {
      email: 'partner1@example.com',
      password: partner1Password,
      role: UserRole.PARTNER,
      partner: {
        create: {
          name: 'Partner One',
          totalBalance: 10000,
          availableBalance: 9000,
          reserveBalance: 1000,
          reservePercentage: 10,
          isActive: true,
        },
      },
    },
  });

  const partner2User = await prisma.user.create({
    data: {
      email: 'partner2@example.com',
      password: partner2Password,
      role: UserRole.PARTNER,
      partner: {
        create: {
          name: 'Partner Two',
          totalBalance: 5000,
          availableBalance: 4500,
          reserveBalance: 500,
          reservePercentage: 15,
          isActive: true,
        },
      },
    },
  });

  // Create viewer user
  const viewerUser = await prisma.user.create({
    data: {
      email: 'viewer@example.com',
      password: viewerPassword,
      role: UserRole.VIEWER,
    },
  });

  // Create some sample orders
  const partner1 = await prisma.partner.findUnique({
    where: { userId: partner1User.id },
  });

  const partner2 = await prisma.partner.findUnique({
    where: { userId: partner2User.id },
  });

  if (partner1) {
    // Create confirmed order
    await prisma.order.create({
      data: {
        partnerId: partner1.id,
        amount: 1000,
        status: 'CONFIRMED',
        providerRef: 'PROV-123456',
        metadata: { product: 'Widget A', quantity: 10 },
      },
    });

    // Create pending order
    await prisma.order.create({
      data: {
        partnerId: partner1.id,
        amount: 500,
        status: 'PENDING',
        metadata: { product: 'Widget B', quantity: 5 },
      },
    });

    // Create failed order
    await prisma.order.create({
      data: {
        partnerId: partner1.id,
        amount: 750,
        status: 'FAILED',
        metadata: { product: 'Widget C', quantity: 8 },
      },
    });
  }

  if (partner2) {
    // Create refunded order
    await prisma.order.create({
      data: {
        partnerId: partner2.id,
        amount: 1200,
        status: 'REFUNDED',
        providerRef: 'PROV-789012',
        metadata: { product: 'Widget D', quantity: 12 },
      },
    });
  }

  console.log('Seeding completed!');
  console.log('\nTest users:');
  console.log('Admin: admin@example.com / admin123');
  console.log('Partner 1: partner1@example.com / partner123');
  console.log('Partner 2: partner2@example.com / partner456');
  console.log('Viewer: viewer@example.com / viewer123');
}

main()
  .catch((e) => {
    console.error('Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
