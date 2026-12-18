import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_SLOT_INTERVAL_MINUTES = 30;
const DEFAULT_OPEN_TIME = '09:00';
const DEFAULT_CLOSE_TIME = '19:00';
const SUNDAY_DAY_OF_WEEK = 0;

interface InitialBusinessHoursSeed {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
}

interface InitialServiceSeed {
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string;
  isActive: boolean;
}

const INITIAL_BUSINESS_HOURS: readonly InitialBusinessHoursSeed[] = Array.from(
  { length: 7 },
  (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: dayOfWeek !== SUNDAY_DAY_OF_WEEK,
    openTime: DEFAULT_OPEN_TIME,
    closeTime: DEFAULT_CLOSE_TIME,
    slotIntervalMinutes: DEFAULT_SLOT_INTERVAL_MINUTES,
  }),
);

const INITIAL_SERVICES: readonly InitialServiceSeed[] = [
  {
    name: 'Corte Masculino',
    durationMinutes: 30,
    priceInCents: 4500,
    description: 'Corte tradicional ou degradê com acabamento na navalha.',
    isActive: true,
  },
  {
    name: 'Barba Completa',
    durationMinutes: 30,
    priceInCents: 3500,
    description: 'Modelagem de barba com toalha quente, navalha e hidratação.',
    isActive: true,
  },
  {
    name: 'Combo Corte + Barba',
    durationMinutes: 60,
    priceInCents: 7000,
    description: 'Corte masculino completo aliado à barba tradicional com toalha quente.',
    isActive: true,
  },
  {
    name: 'Acabamento e Sobrancelha',
    durationMinutes: 15,
    priceInCents: 2000,
    description: 'Alinhamento dos contornos do cabelo (pezinho) e design de sobrancelha.',
    isActive: true,
  },
];

async function seedBusinessHours(): Promise<void> {
  for (const dayConfig of INITIAL_BUSINESS_HOURS) {
    await prisma.businessHours.upsert({
      where: { dayOfWeek: dayConfig.dayOfWeek },
      update: {
        isOpen: dayConfig.isOpen,
        openTime: dayConfig.openTime,
        closeTime: dayConfig.closeTime,
        slotIntervalMinutes: dayConfig.slotIntervalMinutes,
      },
      create: dayConfig,
    });
  }
}

async function seedServices(): Promise<void> {
  for (const service of INITIAL_SERVICES) {
    const existingService = await prisma.service.findFirst({
      where: { name: service.name },
    });

    if (existingService) {
      await prisma.service.update({
        where: { id: existingService.id },
        data: {
          durationMinutes: service.durationMinutes,
          priceInCents: service.priceInCents,
          description: service.description,
          isActive: service.isActive,
        },
      });
      continue;
    }

    await prisma.service.create({
      data: service,
    });
  }
}

async function main(): Promise<void> {
  await seedBusinessHours();
  await seedServices();
  console.info(
    `[seed] Concluído com sucesso: ${INITIAL_BUSINESS_HOURS.length} dias de expediente e ${INITIAL_SERVICES.length} serviços configurados.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('[seed] Falha ao popular dados iniciais:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
