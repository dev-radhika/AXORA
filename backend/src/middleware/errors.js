import { AppError, ERROR_CODES, formatErrorResponse } from '../lib/errors.js';

export function notFoundHandler(req, res) {
  res
    .status(404)
    .json(
      formatErrorResponse(
        ERROR_CODES.NOT_FOUND,
        'The requested resource was not found.',
        req.requestId
      )
    );
}

export function createErrorHandler({ logger, isProduction }) {
  return function errorHandler(err, req, res, _next) {
    const requestId = req.requestId;

    if (err instanceof AppError) {
      if (err.status >= 500) {
        logger.error({ err, requestId }, err.message);
      }
      return res
        .status(err.status)
        .json(formatErrorResponse(err.code, err.message, requestId, err.details));
    }

    // Express body-parser JSON syntax error
    if (err?.type === 'entity.parse.failed') {
      return res
        .status(400)
        .json(
          formatErrorResponse(
            ERROR_CODES.VALIDATION_ERROR,
            'Request body must be valid JSON.',
            requestId
          )
        );
    }

    // Express body-parser payload limit exceeded (100 kb)
    if (err?.type === 'entity.too.large') {
      return res
        .status(413)
        .json(
          formatErrorResponse(
            ERROR_CODES.VALIDATION_ERROR,
            'Request body exceeds the 100 kb limit.',
            requestId
          )
        );
    }

    // Mongoose strict mode error (unknown field)
    if (err?.name === 'StrictModeError') {
      return res
        .status(400)
        .json(
          formatErrorResponse(
            ERROR_CODES.VALIDATION_ERROR,
            'Unknown field in request.',
            requestId,
            [{ field: err.path || 'body', issue: 'Field is not allowed' }]
          )
        );
    }

    // Mongoose validation or cast error
    if (err?.name === 'ValidationError') {
      const details = Object.values(err.errors || {}).map((e) => ({
        field: e.path || 'body',
        issue: e.message,
      }));
      return res
        .status(400)
        .json(
          formatErrorResponse(
            ERROR_CODES.VALIDATION_ERROR,
            'Check the highlighted fields.',
            requestId,
            details
          )
        );
    }

    if (err?.name === 'CastError') {
      return res
        .status(400)
        .json(
          formatErrorResponse(
            ERROR_CODES.VALIDATION_ERROR,
            'Invalid identifier format.',
            requestId,
            [{ field: err.path || 'id', issue: 'Invalid ID' }]
          )
        );
    }

    // MongoDB duplicate key
    if (err?.code === 11000) {
      return res
        .status(409)
        .json(
          formatErrorResponse(
            ERROR_CODES.ALREADY_EXISTS,
            'A matching record already exists.',
            requestId
          )
        );
    }

    logger.error(
      {
        requestId,
        err: isProduction ? { name: err?.name, message: err?.message } : err,
      },
      'Unhandled API error'
    );

    return res
      .status(500)
      .json(
        formatErrorResponse(
          ERROR_CODES.INTERNAL_ERROR,
          'Something went wrong on our side. Please try again.',
          requestId
        )
      );
  };
}
