import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfig } from './config/app-config';
import { setupSwagger } from './docs/swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.enableShutdownHooks();
  setupSwagger(app);

  const config = app.get(AppConfig);
  await app.listen(config.port);
}

void bootstrap();
