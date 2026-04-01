import { CEFRLevel, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.info('Seeding demo user and vocabulary deck...');

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@wort.app' },
    update: {
      name: 'Demo Learner',
      firstName: 'Demo',
      lastName: 'Learner',
      passwordHash: 'bcrypt$demo-placeholder',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    create: {
      email: 'demo@wort.app',
      name: 'Demo Learner',
      firstName: 'Demo',
      lastName: 'Learner',
      passwordHash: 'bcrypt$demo-placeholder',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  await prisma.studySetting.upsert({
    where: { userId: demoUser.id },
    update: {
      preferredLevel: CEFRLevel.A1,
      dailyNewWords: 8,
      dailyReviewLimit: 20,
      notificationsEnabled: true,
    },
    create: {
      userId: demoUser.id,
      preferredLevel: CEFRLevel.A1,
      dailyNewWords: 8,
      dailyReviewLimit: 20,
      notificationsEnabled: true,
    },
  });

  const languageConfig = (prisma as any).languageConfig;
  if (languageConfig) {
    await languageConfig.upsert({
      where: { code: 'ar' },
      update: { active: true, label: 'العربية' },
      create: { code: 'ar', label: 'العربية', active: true },
    });
    await languageConfig.upsert({
      where: { code: 'en' },
      update: { active: true, label: 'English' },
      create: { code: 'en', label: 'English', active: true },
    });
    await languageConfig.upsert({
      where: { code: 'de' },
      update: { active: true, label: 'Deutsch' },
      create: { code: 'de', label: 'Deutsch', active: true },
    });
    await languageConfig.upsert({
      where: { code: 'fa' },
      update: { active: true, label: 'فارسی' },
      create: { code: 'fa', label: 'فارسی', active: true },
    });
    await languageConfig.upsert({
      where: { code: 'es' },
      update: { active: true, label: 'Español' },
      create: { code: 'es', label: 'Español', active: true },
    });
    await languageConfig.upsert({
      where: { code: 'fr' },
      update: { active: true, label: 'Français' },
      create: { code: 'fr', label: 'Français', active: true },
    });
  }

  // clean old password reset tokens
  const passwordReset = (prisma as any).passwordReset;
  if (passwordReset) {
    await passwordReset.deleteMany({});
  }

  console.info('Seed completed.');
}

main()
  .catch((error) => {
    console.error('Seed failed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
