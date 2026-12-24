import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export const NO_STORE_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private, no-cache, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ErrorResponseOptions {
  requestId?: string;
  headers?: Record<string, string>;
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  options?: ErrorResponseOptions
): NextResponse {
  const response = NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.requestId ? { requestId: options.requestId } : {}),
      },
    },
    { status }
  );

  if (options?.headers) {
    Object.entries(options.headers).forEach(([k, v]) => {
      response.headers.set(k, v);
    });
  }

  response.headers.set(
    'X-Request-Id',
    options?.requestId ?? crypto.randomUUID()
  );

  return response;
}

export function handleApiError(
  err: unknown,
  requestId?: string,
  headers?: Record<string, string>
): NextResponse {
  const options: ErrorResponseOptions | undefined =
    requestId || headers ? { requestId, headers } : undefined;

  if (err instanceof ApiError) {
    return errorResponse(err.status, err.code, err.message, options);
  }

  return errorResponse(
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred. Please try again later.',
    options
  );
}

/**
 * Returns a standardized, non-cacheable 405 Method Not Allowed response
 * without touching the database or parsing request bodies.
 */
export function methodNotAllowedResponse(
  allowedMethods = 'GET',
  extraHeaders: Record<string, string> = NO_STORE_SECURITY_HEADERS
): NextResponse {
  const response = errorResponse(
    405,
    'METHOD_NOT_ALLOWED',
    'Method not allowed.',
    { headers: extraHeaders }
  );
  response.headers.set('Allow', allowedMethods);
  return response;
}
