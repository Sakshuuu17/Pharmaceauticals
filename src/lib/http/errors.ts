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

export function errorResponse(
  status: number,
  code: string,
  message: string
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status }
  );
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return errorResponse(err.status, err.code, err.message);
  }

  return errorResponse(
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred. Please try again later.'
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
    'Method not allowed.'
  );
  Object.entries(extraHeaders).forEach(([k, v]) => {
    response.headers.set(k, v);
  });
  response.headers.set('Allow', allowedMethods);
  response.headers.set('X-Request-Id', crypto.randomUUID());
  return response;
}
