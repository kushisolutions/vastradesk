try { (process as any).loadEnvFile?.(); } catch {}
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`CleanPress SaaS API running on http://localhost:${port}`);
}
bootstrap();
