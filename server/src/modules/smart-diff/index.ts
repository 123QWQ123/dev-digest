/**
 * Public surface of the smart-diff module: ONLY the pure domain (classifier + builder).
 * Never export compose/service/routes here — importing this file must load no Fastify or
 * Drizzle, because L08 will reuse `classifyFile` as a prompt pre-filter.
 */
export { ROLE_ORDER } from './constants.js';
export { classifyFile } from './domain/classify.js';
export { buildSmartDiff } from './domain/build.js';
export type { SmartDiffSourceFile, SmartDiffSourceFinding } from './domain/build.js';
