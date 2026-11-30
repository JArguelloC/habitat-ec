import dns from 'node:dns';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { CorrelationIdInterceptor } from './common/interceptors/correlation-id.interceptor.js';
import { HateoasInterceptor } from './common/hateoas/hateoas.interceptor.js';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter.js';

// Zona horaria oficial de negocio: UTC-5 Guayaquil (Ecuador)
process.env.TZ = process.env.TZ || 'America/Guayaquil';

// Priorizar IPv4 para prevenir timeouts por resolución IPv6 en Windows con Neon
dns.setDefaultResultOrder('ipv4first');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Cabeceras de seguridad HTTP con Helmet (mitigación XSS, Clickjacking, MIME sniffing)
  app.use(
    helmet({
      contentSecurityPolicy: false, // Permitir Swagger UI sin interferencia CSP
      crossOriginEmbedderPolicy: false,
    }),
  );

  // Redirección interna / reescritura transparente de rutas B2B (/alojamientos... -> /api/v2/alojamientos...)
  app.use((req: any, _res: any, next: any) => {
    if (
      typeof req.url === 'string' &&
      (req.url === '/alojamientos' ||
        req.url.startsWith('/alojamientos?') ||
        req.url.startsWith('/alojamientos/'))
    ) {
      req.url = '/api/v2' + req.url;
    }
    next();
  });

  // Prefijo global y versionamiento URI (/api/v1 para Frontend React, /api/v2 para Contrato B2B Booking, /graphql para BFF)
  app.setGlobalPrefix('api', {
    exclude: ['graphql'],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Interceptores globales: Correlation ID + HATEOAS Nivel 3 (RFC 8288 + _links)
  app.useGlobalInterceptors(
    new CorrelationIdInterceptor(),
    new HateoasInterceptor(),
  );

  // Filtro global estandarizado de excepciones (Mapeo de Stored Procedures y Postgres)
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Validación estricta de DTOs contra asignación masiva
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Restringir CORS estrictamente a dominios oficiales autorizados y Booking Central B2B
  const officialOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://habitat-ec.vercel.app',
    'https://habitat-ec-backend-e9h5dndpcuhseqc8.chilecentral-01.azurewebsites.net',
    'https://booking-core-api.azurewebsites.net',
  ];
  if (process.env.FRONTEND_URL) {
    officialOrigins.push(process.env.FRONTEND_URL.trim());
  }

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Permitir peticiones sin origen (herramientas locales, server-to-server, Swagger interno)
      if (!origin || officialOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origen no autorizado por política CORS: ${origin}`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-API-Key',
      'x-api-key',
      'X-Requested-With',
      'x-device-fingerprint',
      'X-Device-Fingerprint',
      'Idempotency-Key',
      'idempotency-key',
      'X-Correlation-Id',
      'x-correlation-id',
      'X-Correlation-ID',
      'Accept',
    ],
    exposedHeaders: [
      'Idempotency-Key',
      'idempotency-key',
      'Idempotent-Replayed',
      'idempotent-replayed',
      'X-Correlation-Id',
      'x-correlation-id',
      'X-Correlation-ID',
      'Link',
      'link',
    ],
  });

  // Documentación Swagger / OpenAPI 3.0.3 agrupada por módulos de dominio
  const config = new DocumentBuilder()
    .setTitle('Hábitat EC Core API')
    .setDescription(
      'API REST para la plataforma de alojamientos sostenibles Hábitat EC con roles Superadmin, Admin y Cliente. Arquitectura en 5FN desplegada en Neon Serverless.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag(
      '1. Autenticación y Superadmin',
      'Login, emisión de JWT y registro de administradores de alojamiento.',
    )
    .addTag(
      '1.1 Gestión de Usuarios e Identidad',
      'Auditoría y control de usuarios, roles, scopes y fingerprints antifraude.',
    )
    .addTag(
      '2. Catálogos Maestros y 5FN',
      'Geografía, amenidades ecológicas, reglas y matriz 5FN (Canales x Políticas).',
    )
    .addTag(
      '2. Alojamientos (Admin / Anfitrión)',
      'Publicación, inventario, reglas, fotos y contratos 5FN gestionados por anfitriones.',
    )
    .addTag(
      '3. Catálogo y Búsqueda (Público)',
      'Búsqueda y descubrimiento de eco-lodges y cabañas para viajeros.',
    )
    .addTag(
      '4. Disponibilidad y Reservas (Cliente)',
      'Bloqueo pesimista temporal (Hold 15 min NOWAIT), cálculo de tarifas y checkout idempotente.',
    )
    .addTag(
      '5. Pagos, Liquidaciones y Reseñas',
      'Cobros idempotentes, liquidación al anfitrión y reseñas con desglose y trigger automático.',
    )
    .addTag(
      '6. Integración EDA, Webhooks y Auditoría',
      'Gestión de webhooks, Transactional Outbox Pattern y auditoría forense.',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 Servidor listo en: http://localhost:${port}/api/v1`);
  console.log(`📑 Swagger disponible en: http://localhost:${port}/api/docs`);
}
void bootstrap();
