# Hábitat EC (`NODE_ALO_HAB`) 🌿🇪🇨

> **Plataforma Integral de Hospitalidad Sostenible, Ecoturismo y Gestión Hotelera en Ecuador**  
> *Proyecto Integrador de Sistemas (6to Semestre — PUCE) | Nodo Proveedor de Alojamientos B2B (`NODE_ALO_HAB`)*

[![Reto 1, 2 & 3 (RdA 3): Completados](https://img.shields.io/badge/Retos%201%2C%202%20%26%203%20(RdA%203)-100%25%20COMPLETADO-success?style=for-the-badge&logo=checkmarx&logoColor=white)](docs/Informe_Final_Reto3_RdA3.md)
[![QA Kappa](https://img.shields.io/badge/Cohen%20Kappa-1.0000%20(N%3D32)-blue?style=for-the-badge)](docs/Reporte_Pruebas_Kappa.md)

[![CI/CD Pipeline](https://github.com/JArguelloC/habitat-ec/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/JArguelloC/habitat-ec/actions/workflows/ci-cd.yml)
[![Node.js](https://img.shields.io/badge/Node.js-22%20LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12.x-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![React Native](https://img.shields.io/badge/React%20Native%20%2F%20Expo-SDK%2058-000020?logo=expo&logoColor=white)](docs/GUIA_MIGRACION_REACT_NATIVE_SOCIOS_RDA3.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x%20%2F%206.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20Neon%20%2B%20PostGIS%20%2B%205FN-4169E1?logo=postgresql&logoColor=white)](https://neon.tech/)
[![RabbitMQ](https://img.shields.io/badge/CloudAMQP-RabbitMQ%20AMQPS-FF6600?logo=rabbitmq&logoColor=white)](https://www.cloudamqp.com/)

---

> [!IMPORTANT]
> **Estado de la Plataforma: Retos 1, 2 y 3 (RdA 3) Certificados — Ecosistema Omnicanal Web + Móvil**  
> **Hábitat EC** opera tanto el núcleo transaccional B2C (búsqueda georreferenciada PostGIS, *Hold* pesimista `FOR UPDATE NOWAIT` de 15 min, pagos con tarjeta 3D o transferencia bancaria con IVA 15%, liquidaciones 85%/15% y vouchers PNR `HAB-EC-XXXXXX`) como la **arquitectura distribuida multiparadigma e interoperabilidad B2B (`NODE_ALO_HAB`)**: microservicios en `microservices/` (**REST**, **GraphQL BFF**, **gRPC Protobuf `:50051`**, **SOA**), **API Gateway / ESB**, **HATEOAS Nivel 3 + RFC 8288**, errores **RFC 7807 (`application/problem+json` + `invalidParams`)**, publicación asíncrona en **CloudAMQP (`booking.events`)** con patrón **Transactional Outbox**, **SSE Realtime** en Web y Móvil, **App Móvil Nativa React Native (Expo SDK 58 / APK Android)**, **Contract Testing (Pact)** y validación automatizada con **Coeficiente de Cohen Kappa ($\kappa = 1.0000, N = 32$)**.

---

## 1. Diagrama General de Arquitectura por Capas (6 Capas)

El diagrama completo e independiente está disponible en [`docs/diagramas/01_arquitectura_general_habitat_ec.mermaid`](docs/diagramas/01_arquitectura_general_habitat_ec.mermaid).

```mermaid
graph LR
    subgraph CAPA1 ["CAPA 1: PERSISTENCIA POSTGRESQL 16 (NEON + POSTGIS + 5FN)"]
        BD_ID[("usuarios / roles / scopes / fingerprint")]
        BD_GEO[("ciudades PostGIS / 5FN canal_politicas / vw_contratos_5fn_validos")]
        BD_ALO[("alojamientos / productos_habitacion / calendario_inventario")]
        BD_ORD[("order_previews_holds / ordenes / transacciones_pago / liquidaciones")]
        BD_INT[("outbox_events / auditoria_forense / webhook_subscriptions / SPs")]
    end

    subgraph CAPA2 ["CAPA 2: BACKEND NESTJS 12 Y MICROSERVICIOS (microservices/)"]
        MOD_CORE["Core NestJS: Auth, Catalogos, Alojamientos, Ordenes, Finanzas, B2b, Auditoria"]
        MS_CAT["habitat-ms-catalog (GraphQL /graphql + REST /api/v2)"]
        MS_ORD["habitat-ms-orders (gRPC :50051 inventory.proto + HTTP :3002)"]
        MS_PAY["habitat-ms-payments-soa (SOA Split 85/15 + OutboxWorker 30s)"]
    end

    subgraph CAPA3 ["CAPA 3: ESB, CAPA ANTI-CORRUPCION Y MIDDLEWARE"]
        MW["main.ts: Rewrite /alojamientos -> /v2 + Helmet + CORS + ValidationPipe"]
        OBS["CorrelationIdInterceptor (X-Correlation-ID) + GlobalExceptionFilter"]
        ESB["EsbOrchestratorService (Router/Aggregator) + B2bService ACL + PaymentGatewayAdapter"]
    end

    subgraph CAPA4 ["CAPA 4: EVENT BUS DUAL (CLOUDAMQP + REST) Y REALTIME SSE"]
        RMQ(("CloudAMQP Exchange: booking.events [stock.updated / habitat.outbox.*]"))
        SYNC["BookingStockSyncService (Promise.all AMQPS + REST 2500ms + Check-in Push)"]
        SSE["RealtimeEventsService (RxJS Subject -> SSE /api/v1/admin/realtime/stream)"]
    end

    subgraph CAPA5 ["CAPA 5: API GATEWAY, BFF E INTERFACES MULTIPARADIGMA"]
        GW_GRD["habitat-api-gateway + Guards (Throttler 60/m, JwtAuth, Roles, B2bAuth X-API-Key)"]
        IF["REST B2C /api/v1 | REST B2B /api/v2 | GraphQL BFF /graphql | gRPC :50051"]
        EXT["Booking Central (PARTNER_B2B) | Payphone / Stripe | Google OAuth | Cloudinary"]
    end

    subgraph CAPA6 ["CAPA 6: PRESENTACION OMNICANAL (REACT 19 WEB + REACT NATIVE MOVIL) Y CI/CD"]
        ACT_V["Viajero (CLIENTE): Catalogo, Detalle, Checkout Idempotente 15m, Voucher QR Offline"]
        ACT_A["Anfitrion (ADMIN): Web + Movil Wizard 4P, Mapa, Edicion/Baja, Limpieza, Recepcion SSE"]
        ACT_S["Superadmin (SUPERADMIN): Consola Web + Movil, Roles, 5FN, Outbox, Observabilidad"]
        CI["Calidad CI/CD: oxlint -> Vitest -> E2E + Kappa (N=32) -> Pact CDC -> Build Azure/Vercel/EAS APK"]
    end

    CAPA1 -.-> CAPA2
    CAPA2 <--> CAPA3
    CAPA2 --> CAPA4
    CAPA3 <--> CAPA5
    CAPA4 <--> EXT
    CAPA5 <--> CAPA6
    SSE ==> ACT_A
```

---

## 2. Desglose Detallado de la Arquitectura por Capas

### Capa 1 — Persistencia Serverless (PostgreSQL 16 Neon + PostGIS + `btree_gist` + 5FN)
- **Modelado en Quinta Forma Normal (5FN):** Descomposición sin pérdida (*lossless-join*) de la relación ternaria entre `alojamientos`, `canales_integracion` y `politicas_cancelacion` mediante `canal_politicas` y la vista proyectiva `vw_contratos_5fn_validos`.
- **Control de Concurrencia Anti-Overbooking:** Exclusiones temporales mediante `btree_gist`, bloqueo pesimista `FOR UPDATE NOWAIT` en el procedimiento `sp_generar_order_preview` (*Hold* de 15 min B2C / 30 min B2B) e inventario diario por fecha en `calendario_inventario`.
- **Persistencia Híbrida TypeORM + SQL Parametrizado:** Entidad declarativa `Alojamiento` (`@Entity('alojamientos')`) combinada con consultas SQL directas vía `DataSource`, `QueryRunner` transaccional lineal (erradicación de cascadas `25P02`), migraciones DDL (`backend/src/database/migrations/001..014_*.sql` con `synchronize: false`, incluyendo stock `>= 0` en habitaciones) y trigger bidireccional `trg_sync_ordenes_created_at`.
- **Trazabilidad y Eventos en BD:** Tablas `outbox_events` (patrón *Transactional Outbox*), `auditoria_forense` (bitácora legal por triggers DML), `webhook_subscriptions` y `webhook_subscription_events`.

### Capa 2 — Núcleo Modular NestJS 12 (`backend/src`) y Microservicios (`microservices/`)
El sistema convive como un **monolito modular desplegable** (`backend/`) y su **desacoplamiento en 4 servicios independientes** (`microservices/`):
- **`backend/src/` (Módulos de Dominio):**
  - `AuthModule` & `UsuariosModule`: Login tradicional (`bcrypt`), Google OAuth 2.0 (`google-auth-library`), huella de dispositivo (`dispositivos_fingerprint`) y RBAC (`roles`, `usuario_roles`).
  - `CatalogosModule` & `AlojamientosModule`: Georreferenciación de las 24 provincias del Ecuador (PostGIS), Wizard de 4 pasos, cuartos, camas y estados de limpieza.
  - `OrdenesModule`: Calendario de inventario, *Holds*, checkout idempotente, aprobación/rechazo de transferencias y cancelaciones.
  - `FinanzasResenasModule`: Liquidaciones automáticas al anfitrión (**85% neto / 15% comisión plataforma**, IVA Ecuador **15%**) y reseñas multicriterio.
  - `B2bModule`: Contrato mayorista B2B `/api/v2/alojamientos`, `/api/v2/orders`, `/api/v2/clientes` y módulo de Recepción `B2bAdminOrdenesController` (`/api/v1/admin/ordenes/recepcion`, `checkin`, `checkout`).
  - `IntegracionAuditoriaModule`: Despacho de *Transactional Outbox* y suscripciones Webhook.
  - `CatalogGraphqlModule` & `RealtimeModule`: BFF GraphQL y canal SSE administrativo.
- **`microservices/` (Arquitectura Multiparadigma):**
  - [`habitat-api-gateway`](microservices/habitat-api-gateway): API Gateway / ESB perimetral (`EsbOrchestratorService` + `GatewayController`).
  - [`habitat-ms-catalog`](microservices/habitat-ms-catalog): Microservicio de catálogo con **GraphQL (`/graphql`) + REST (`/api/v2/alojamientos`)**.
  - [`habitat-ms-orders`](microservices/habitat-ms-orders): Microservicio de inventario y órdenes con **gRPC Protobuf (`:50051`, `proto/inventory.proto`) + HTTP (`:3002`)** (`CheckAvailability`, `CreateHold`, `ConfirmOrder`, `CancelOrderSaga`).
  - [`habitat-ms-payments-soa`](microservices/habitat-ms-payments-soa): Microservicio financiero **SOA** (`GET /soa/contract/settlement-policy`, `/api/v2/clientes`) + **EDA `OutboxWorkerService` (`@Cron 30s`)**.

### Capa 3 — ESB, Capa Anti-Corrupción (ACL) y Middleware
- **Enrutamiento y Normalización (`backend/src/main.ts`):** Reescritura transparente `/alojamientos* -> /api/v2/alojamientos*`, versionamiento por URI (`VersioningType.URI`), `helmet()`, CORS restringido a dominios oficiales (Vercel, Azure, Booking Central), `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- **Orquestador ESB y Traductores (ACL):** `EsbOrchestratorService` clasifica y reenvía tráfico hacia `CATALOG`, `ORDERS` y `PAYMENTS_SOA` (timeout `8000ms`), mientras `B2bService` traduce alias externos (`city/ciudad`, `checkIn/checkin`, `estado/status`) y `PaymentGatewayAdapterService` abstrae Payphone/Stripe/Sandbox.
- **Trazabilidad, Hipermedia y Manejo de Errores:** `CorrelationIdInterceptor` genera/propaga `X-Correlation-ID`, `HateoasInterceptor` inyecta enlaces `_links` Nivel 3 y cabecera `Link` (RFC 8288), y `GlobalExceptionFilter` traduce códigos PostgreSQL a respuestas HTTP estandarizadas (en `/api/v2/*` emite `application/problem+json` RFC 7807 con `code` e `invalidParams`).

### Capa 4 — Event Bus Dual (CloudAMQP RabbitMQ), Outbox y Realtime SSE
- **Publicación Dual en Tiempo Real (`BookingStockSyncService`):** Tras confirmar o cancelar una reserva, dispara `Promise.all` hacia **Canal 1: CloudAMQP (`amqps`)** en el exchange `topic` durable `'booking.events'` (`routingKey: 'stock.updated'`) y **Canal 2: HTTP POST fallback** hacia `BOOKING_REST_STOCK_URL` (timeout `2500ms`), además de notificar Check-in asistido (`CONFIRMADO_ASISTIDO`).
- **Workers de Resiliencia (`OutboxRabbitWorkerService` / `OutboxWorkerService`):** Jobs `@Cron` (`45s` en monolito, `30s` en `ms-payments-soa`) consultan `outbox_events WHERE estado_despacho = 'PENDIENTE' LIMIT 20`, publican con `persistent: true` en `'booking.events'` (`habitat.outbox.*`) y actualizan `estado_despacho = 'ENVIADO'`.
- **Bus Interno en Memoria (`RealtimeEventsService`):** `Subject<AdminRealtimeEvent>` de RxJS que transmite por **Server-Sent Events (SSE)** en `GET /api/v1/admin/realtime/stream` (heartbeat `25s`) hacia el panel administrativo **Web y Móvil** (`useAdminRealtimeSync`).

### Capa 5 — API Gateway, BFF, Interfaces Multiparadigma y Ecosistema Externo
- **Seguridad Perimetral (Guards):** `B2bThrottlerGuard` (`60 req/min`), `JwtAuthGuard`, `RolesGuard` y `B2bAuthGuard` (`X-API-Key` / Bearer).
- **REST B2C (`/api/v1/*` + Swagger `/api/docs`):** OpenAPI 3.0.3 para el frontend SPA.
- **REST B2B (`/api/v2/*`):** Contrato mayorista con `X-API-Key` e `Idempotency-Key` UUID v4.
- **GraphQL BFF (`/graphql`):** Consultas selectivas (`alojamientos`, `alojamiento`, `ciudades`, `contratos5FN`) definidas en `backend/src/graphql/schema.graphql`.
- **gRPC (`:50051`):** Contrato binario `proto3` (`habitat.inventory.v1`) en `microservices/habitat-ms-orders/proto/inventory.proto`.
- **Integraciones Externas:** **Booking Central** (`booking-core-api.azurewebsites.net`), **Google OAuth 2.0**, **Cloudinary CDN** y pasarelas **Payphone / Stripe / Sandbox**.

### Capa 6 — Presentación Omnicanal (Web React 19 + App Móvil React Native) y Calidad CI/CD
| Actor Real | Rol RBAC | Capacidades en Web (`frontend/`) y App Móvil (`mobile_react_native/`) |
| :--- | :--- | :--- |
| **Viajero / Huésped** | `CLIENTE` | Catálogo PostGIS (`/` y `CatalogoScreen` vía GraphQL BFF + fallback REST), detalle con tipos de habitación y políticas 5FN, checkout idempotente (`useConfirmarReserva` / `useCheckoutTimer` 15m), historial PNR (`MisReservasScreen` con caché offline `AsyncStorage`) y voucher QR (`VoucherQrScreen`). |
| **Anfitrión / Hotelero** | `ADMIN` | Consola `/admin` y `AdminDashboardScreen`: Wizard de publicación en 4 pasos con mapa Leaflet (`AddressMapPicker`), edición (`EditarAlojamientoModal`), baja/pausa, inventario físico y housekeeping (`HabitacionesLimpiezaModal`), recepción Check-in/Check-out en tiempo real (SSE) con push a Booking y liquidaciones (85% neto). |
| **Superadministrador** | `SUPERADMIN` | Consola `/superadmin` y `SuperadminDashboardScreen`: aprobación de cuentas `ADMIN`, gestión de usuarios/roles, matriz 5FN, despacho Outbox/webhooks, auditoría forense y acceso en modo anfitrión. |
| **Booking Central** | `PARTNER_B2B` | Sistema externo mayorista autenticado vía `X-API-Key` en `/api/v2/*` (`alojamientos`, `availability`, `orders/create`, `orders/:id/cancel`, `clientes`), consumidor de CloudAMQP `'booking.events'` y webhooks `HMAC-SHA256`. |

#### Arquitectura de la App Móvil (`mobile_react_native/` — Reto 3 / RdA 3)
- **Stack:** Expo SDK 58 (`~58.1.0`), React `19.3.0`, React Native `0.88.1`, TypeScript estricto, `@react-navigation/native-stack`, `axios`, `expo-secure-store`, `@react-native-async-storage/async-storage`, `expo-crypto`, `react-native-webview`, `react-native-qrcode-svg` y `@react-native-community/datetimepicker`.
- **9 Pantallas con RBAC (`AppNavigator.tsx`):** Gate obligatorio en `AuthScreen` (con botón ver/ocultar contraseña) → rutas dinámicas según rol (`Catalogo`, `Detalle`, `Confirmacion`, `VoucherQr`, `MisReservas`, `AdminDashboard`, `CrearAlojamientoWizard`, `SuperadminDashboard`).
- **Experiencia y Resiliencia Móvil:** Modo claro/oscuro dinámico (`ThemeContext` + `ThemeToggleButton`), mapa interactivo sincronizado (`AddressMapPicker`), streaming SSE en vivo (`useAdminRealtimeSync`), idempotencia en cliente (`useConfirmarReserva`), caché offline de reservas/QR y empaquetado a **APK Android** (`ec.habitat.app`) con **EAS Build** (`eas.json`).

- **Aseguramiento de Calidad y CI/CD:** Pipeline fail-fast en `.github/workflows/ci-cd.yml` (`1. lint oxlint/eslint` → `2. test Vitest` → `3. test:e2e Supertest` → `4. test:pact CDC` → `5. build` → despliegue en **Azure App Service** y **Vercel**) + suite `scripts/run-qa-kappa.mjs` ($N=32, \kappa=1.0000$).

---

## 3. Marco Teórico y Patrones Arquitectónicos Aplicados (Semanas 1 a 16 — Retos 1, 2 y 3)

| Área / Semana | Concepto Teórico (Clase) | Implementación Técnica Real en Hábitat EC |
| :--- | :--- | :--- |
| **Modelado de Datos (S1–S2)** | 5FN (*Lossless-Join*), índices espaciales PostGIS, bloqueos pesimistas, consistencia ACID. | `canal_politicas`, `vw_contratos_5fn_validos`, `btree_gist`, `sp_generar_order_preview` (`FOR UPDATE NOWAIT`), `QueryRunner` lineal. |
| **Multiparadigma (S3–S4)** | gRPC / Protobuf para baja latencia binaria; GraphQL para evitar *over-fetching*. | `habitat-ms-orders` (`inventory.proto` `:50051`) + `CatalogGraphqlController` (`/graphql`). |
| **SOA & ESB (S5)** | Contratos formales, *ESB de bolsillo*, EIPs de *Hohpe & Woolf* (*Message Translator*, *Content-Based Router*, *Canonical Model*). | `EsbOrchestratorService` (enrutamiento por dominio), `B2bService` (ACL traductora de alias), `main.ts` (rewrite `/alojamientos* -> /api/v2`), Swagger `/api/docs`. |
| **Mensajería Empresarial (S5)** | Colas P2P vs Tópicos Pub/Sub (`direct`, `fanout`, `topic`), entrega *at-least-once*, *Idempotent Consumer*, *Transactional Outbox*. | `Idempotency-Key` UUID v4 + header `Idempotent-Replayed: true`, tabla `outbox_events`, `OutboxRabbitWorkerService`, exchange `topic` `'booking.events'`. |
| **EDA & Sagas (S6)** | Coreografía vs Orquestación, Patrón Saga (compensación sin 2PC), 4 niveles de desacoplamiento (espacial, temporal, semántico, evolutivo), trazabilidad distribuida. | Orquestación desde Booking + coreografía reactiva en Hábitat (`stock.updated` + SSE), `CancelOrderSaga` / `cancelOrderB2b` (restaura `calendario_inventario`), `CorrelationIdInterceptor` (`X-Correlation-ID`). |
| **Esquemas y Contratos (S7)** | *Schema-First* vs *Code-First*, JSON Schema vs Protobuf, SemVer (`MAJOR.MINOR.PATCH`), compatibilidad *BACKWARD / FORWARD / FULL*. | Contratos `contracts/habitat-ec-v1.yaml` y `schema.graphql` + DTOs `class-validator` (`ValidationPipe` whitelist), `VersioningType.URI` (`/api/v1` vs `/api/v2`), alias opcionales en `CheckinPushPayload`. |
| **API Gateways (S8)** | Patrones **Proxy** (`1→1`), **Aggregator** (`1→N→1`) y **BFF** (`1` por audiencia); Tráfico Norte-Sur vs Este-Oeste (cuándo NO usar Service Mesh); OWASP API Top 10 & Zero Trust. | `GatewayController` (Proxy), `EsbOrchestratorService` (ESB/Aggregator), `CatalogGraphqlController` (BFF React anti-*over-fetching*), `B2bAuthGuard` + `JwtAuthGuard` + `propietario_id` (anti-BOLA). |
| **Testing & Calidad (S9)** | Pirámide de Cohn (Unit / Integración / E2E), *Consumer-Driven Contract Testing* (Pact vs Postman), 5 *Test Doubles* de Meszaros, Gates *Fail-Fast*, Concordancia $\kappa$ de Cohen. | Vitest (`b2b-cancellation.spec.ts` con `vi.fn()`), Supertest (`app.e2e-spec.ts`), Pact (`alojamiento.pact.spec.ts`), `ci-cd.yml`, `scripts/run-qa-kappa.mjs` ($N=32, \kappa=1.0000$). |
| **Observabilidad & Seguridad (S10–S11)** | Trazabilidad distribuida, RFC 7807 (`problem+json`), OWASP API Top 10, cifrado en reposo en cliente. | `X-Correlation-Id`, `auditoria_forense`, `GlobalExceptionFilter` (`code` + `invalidParams`), `expo-secure-store` para JWT y `RolesGuard` / `B2bAuthGuard`. |
| **Interoperabilidad & HATEOAS (S12)** | 3 niveles (Técnica, Sintáctica, Semántica), Richardson Nivel 3, RFC 8288 (`Link`). | `HateoasInterceptor` (arrays intactos + `_links` + cabecera `Link`), `B2bService` ACL (`NODE_ALO_H_BITAT__N6WX~37`, `USD`, `UTC-5`). |
| **Resiliencia, Datos & Móvil (S13–S16 / RdA 3)** | Circuit Breaker, Backoff + Jitter, Serverless *auto-suspend*, Omnicanalidad React Native + Offline-First. | `CircuitBreaker` (`BookingStockSyncService`), `ENABLE_BG_CRONS`, `mobile_react_native/` (GraphQL BFF + fallback REST, `useConfirmarReserva` idempotente, `useAdminRealtimeSync` SSE, `AsyncStorage` offline y APK EAS). |

---

## 4. Instalación, Ejecución y Pruebas

### Prerrequisitos
- **Node.js** `v22 LTS` o superior y **npm** `v10+`.
- Instancia **PostgreSQL 16** (Neon Serverless con `PostGIS` y `btree_gist`) y cuenta/URL **CloudAMQP** (`RABBITMQ_URL`).

### Backend Core (`backend/`)
```powershell
cd backend
npm install
npm run build
npm run start:dev
```

### Frontend SPA (`frontend/`)
```powershell
cd frontend
npm install
npm run build
npm run dev
```

### App Móvil React Native (`mobile_react_native/`)
```powershell
cd mobile_react_native
npm install
npx expo start -c

# Verificación TypeScript estricta
.\node_modules\.bin\tsc.cmd -p tsconfig.json --noEmit

# Compilación de APK instalable (perfil preview en eas.json)
eas build -p android --profile preview
```

### Microservicios Desacoplados (`microservices/`)
Cada servicio cuenta con su propio `package.json` y proyecto NestJS independiente:
- `microservices/habitat-api-gateway`
- `microservices/habitat-ms-catalog`
- `microservices/habitat-ms-orders` (incluye servidor gRPC `:50051` + HTTP `:3002`)
- `microservices/habitat-ms-payments-soa`

### Pruebas Automatizadas y Auditoría QA Kappa
```powershell
# Backend: Quality Gates locales
npm --prefix backend run lint
npm --prefix backend run test
npm --prefix backend run test:e2e
npm --prefix backend run test:pact
npm --prefix backend run build

# Frontend: Análisis estático y compilación
npm --prefix frontend run lint
npm --prefix frontend run build

# Suite automatizada de 32 casos con Coeficiente Kappa de Cohen (sin alterar código)
node scripts/run-qa-kappa.mjs
```

---

## 5. Documentación, Diagramas UML y Cuaderno de Auditorías

* 📊 **Documentación Final, Auditorías y Guías del Proyecto:**
  * [`docs/Informe_Final_Reto3_RdA3.md`](docs/Informe_Final_Reto3_RdA3.md) — Informe técnico final consolidado del Reto 3 (RdA 3).
  * [`docs/Arquitectura_Final_Reto3.md`](docs/Arquitectura_Final_Reto3.md) — Documento final de arquitectura híbrida omnicanal.
  * [`docs/GUIA_MIGRACION_REACT_NATIVE_SOCIOS_RDA3.md`](docs/GUIA_MIGRACION_REACT_NATIVE_SOCIOS_RDA3.md) — Guía técnica de la app móvil React Native.
  * [`docs/Auditoria_Transicion_Reto2.md`](docs/Auditoria_Transicion_Reto2.md) — Informe de transición Reto 1 → Reto 2.
  * [`docs/auditoria_arquitectura_backend_mvp.md`](docs/auditoria_arquitectura_backend_mvp.md) — Auditoría de esquema relacional, TypeORM y 5FN.
  * [`docs/Reporte_Pruebas_Kappa.md`](docs/Reporte_Pruebas_Kappa.md) — Reporte de pruebas unitarias, integración y E2E ($\kappa = 1.0000$).
  * [`docs/Roadmap_Habitat_EC.md`](docs/Roadmap_Habitat_EC.md) y [`contracts/habitat-ec-v1.yaml`](contracts/habitat-ec-v1.yaml).
  * [`docs/Entrega_Habitat_EC_MD/`](docs/Entrega_Habitat_EC_MD) — Paquete consolidado y numerado con los 28 `.md` principales del proyecto.
* 📐 **Diagramas UML y Arquitectura Mermaid ([`docs/diagramas/README.md`](docs/diagramas/README.md)):**
  * [`01_arquitectura_general_habitat_ec.mermaid`](docs/diagramas/01_arquitectura_general_habitat_ec.mermaid) — Arquitectura completa por 6 capas.
  * [`02_uml_secuencia_reserva_y_saga.mermaid`](docs/diagramas/02_uml_secuencia_reserva_y_saga.mermaid) — Secuencia UML B2C, B2B y Saga Compensatoria.
  * [`03_uml_actividades_actores_reales.mermaid`](docs/diagramas/03_uml_actividades_actores_reales.mermaid) — Actividades UML por los 4 actores reales.
  * [`04_uml_flujo_mensajeria_eda_outbox.mermaid`](docs/diagramas/04_uml_flujo_mensajeria_eda_outbox.mermaid) — Flujo EDA, Outbox y CloudAMQP.
  * [`05_uml_despliegue_y_testing_ci.mermaid`](docs/diagramas/05_uml_despliegue_y_testing_ci.mermaid) — Topología Cloud y Pipeline CI/CD.
  * [`cuaderno_diagramas_por_semana.md`](docs/diagramas/cuaderno_diagramas_por_semana.md) — Versiones compactas por semana.
* 📓 **Cuaderno Completo de Auditorías Semanales (Semanas 5 a 16 / Retos 2 y 3):**
  * [Semana 5: SOA, ESB y Mensajería](docs/auditorias/semana_05_soa_esb_mensajeria.md)
  * [Semana 6: EDA, Sagas y Desacoplamiento](docs/auditorias/semana_06_eda_sagas_desacoplamiento.md)
  * [Semana 7: Esquemas, Contratos y Compatibilidad](docs/auditorias/semana_07_esquemas_contratos_compatibilidad.md)
  * [Semana 8: API Gateways y Service Mesh](docs/auditorias/semana_08_api_gateways_service_mesh.md)
  * [Semana 9: Pruebas de Integración, Pact y Síntesis UML](docs/auditorias/semana_09_pruebas_integracion_contract_testing.md)
  * [Cuaderno Completo Parte 1 (S8: Gateways, BFF y Seguridad)](docs/auditorias/cuaderno_completo/01_carillas_29_a_38_semana08_gateways_bff_seguridad.md)
  * [Cuaderno Completo Parte 2 (S9: Pruebas y Contratos)](docs/auditorias/cuaderno_completo/02_carillas_39_a_48_semana09_pruebas_y_contratos.md)
  * [Cuaderno Completo Parte 3 (S10: Observabilidad)](docs/auditorias/cuaderno_completo/03_carillas_49_a_58_semana10_observabilidad.md)
  * [Cuaderno Completo Parte 4 (S11: Seguridad)](docs/auditorias/cuaderno_completo/04_carillas_59_a_67_semana11_seguridad.md)
  * [Cuaderno Completo Parte 5 (Reto 3 — S12 a S16 y App Móvil)](docs/auditorias/cuaderno_completo/05_carillas_68_a_78_reto3_semanas12_a_16_movil.md)

---

## 6. Contexto Académico
Proyecto desarrollado para la asignatura **Integración de Sistemas (Sexto Semestre)** — Pontificia Universidad Católica del Ecuador (**PUCE**).
