/**
 * Controla si los Cron Jobs en segundo plano (Outbox polling y purga periódica de holds)
 * deben ejecutarse automáticamente en intervalos fijos.
 *
 * Por defecto permanece deshabilitado (`false`) para permitir que Neon Serverless
 * entre en auto-suspend tras 5 minutos de inactividad y no consuma la cuota mensual
 * de Compute Hours mientras Azure App Service está encendido 24/7.
 * Configura `ENABLE_BG_CRONS=true` solo si necesitas polling continuo automático.
 */
export function isBackgroundCronsEnabled(): boolean {
  return (process.env.ENABLE_BG_CRONS || '').trim().toLowerCase() === 'true';
}
