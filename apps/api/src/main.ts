import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

function loadWorkspaceEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'apps/api/.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../.env'),
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined && key) {
        process.env[key] = value;
      }
    }
    if (process.env.DATABASE_URL) break;
  }
}

loadWorkspaceEnv();

import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';

function createLightweightGzipMiddleware() {
  return (req: any, res: any, next: any) => {
    const accept = String(req?.headers?.['accept-encoding'] || '');
    if (!accept.includes('gzip')) {
      return next();
    }

    const origJson = res.json?.bind(res);
    if (!origJson) return next();

    res.json = (body: any) => {
      if (res.headersSent) return res;
      const rawJson = JSON.stringify(body);
      if (!rawJson || rawJson.length < 1024) {
        return origJson(body);
      }
      zlib.gzip(rawJson, (err, compressed) => {
        if (err || res.headersSent) {
          return origJson(body);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        res.send(compressed);
      });
      return res;
    };

    next();
  };
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
  });
  (app.getHttpAdapter().getInstance() as any)?.set?.('trust proxy', true);

  const expressLib = require('express');
  app.use(expressLib.json({ limit: '10mb' }));
  app.use(expressLib.urlencoded({ extended: true, limit: '10mb' }));
  app.use(createLightweightGzipMiddleware());

  app.enableCors({
    origin: true,
    credentials: true,
  });

  if (process.env.RABBITMQ_URL?.trim()) {
    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.RMQ,
      options: {
        urls: [process.env.RABBITMQ_URL.trim()],
        queue: 'vastradesk_whatsapp',
        noAck: false,
        prefetchCount: 5,
        queueOptions: {
          durable: true,
        },
      },
    });
    await app.startAllMicroservices();
  }

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  console.log(`VastraDesk API running on http://localhost:${port}`);
}

bootstrap();