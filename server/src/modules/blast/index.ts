/** Public surface of the blast module: ONLY the pure domain (no Fastify / Drizzle). */
export { buildBlastReport } from './domain/build-report.js';
export type {
  BlastSourceCaller,
  BlastSourceResult,
  BuildBlastReportInput,
} from './domain/build-report.js';
