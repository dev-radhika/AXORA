import { AppError, ERROR_CODES } from '../lib/errors.js';

function formatZodIssues(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : issue.code === 'unrecognized_keys' ? issue.keys.join(', ') : 'body',
    issue: issue.message,
  }));
}

/**
 * Validates req.body, req.query, and/or req.params using Zod schemas.
 * Schemas should use .strict() to reject unknown fields per api_documentation.md §1.
 */
export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const details = [];

    if (params) {
      const parsed = params.safeParse(req.params);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error));
      } else {
        req.params = parsed.data;
      }
    }

    if (query) {
      const parsed = query.safeParse(req.query);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error));
      } else {
        req.validatedQuery = parsed.data;
      }
    }

    if (body) {
      const parsed = body.safeParse(req.body);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error));
      } else {
        req.body = parsed.data;
      }
    }

    if (details.length > 0) {
      return next(
        new AppError(
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Check the highlighted fields.',
          details
        )
      );
    }

    return next();
  };
}
