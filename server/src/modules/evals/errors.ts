import type { EvalCaseFieldErrors } from '@devdigest/shared';
import { AppError } from '../../platform/errors.js';

/** 400 with a fixed message; `fields` (Case Editor) tells the client which field to mark. */
export class EvalInputError extends AppError {
  constructor(message: string, fields?: EvalCaseFieldErrors) {
    super('bad_request', message, 400, fields ? { fields } : undefined);
  }
}
