import { env } from './config/env.js';
import { prisma } from './infra/database/prisma-client.js';
import { buildApp } from './infra/http/app.js';

const LISTEN_HOST = '0.0.0.0';

async function startServer(): Promise<void> {
  const app = await buildApp();

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`Sinal ${signal} recebido. Encerrando servidor com segurança...`);
    try {
      await app.close();
      await prisma.$disconnect();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'Erro durante o encerramento do servidor');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  try {
    await app.listen({ port: env.PORT, host: LISTEN_HOST });
    app.log.info(`API disponível em http://localhost:${env.PORT}/api/health`);
    app.log.info(`Swagger UI disponível em http://localhost:${env.PORT}/docs`);
  } catch (error) {
    app.log.error({ err: error }, 'Falha ao iniciar o servidor HTTP');
    await prisma.$disconnect();
    process.exit(1);
  }
}

void startServer();
