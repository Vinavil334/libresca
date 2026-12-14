import { exportOwnLibrary } from '@libresca/data';
import { isExportFormat } from '@libresca/domain';
import { type NextRequest } from 'next/server';

import { apiError, authenticateApi } from '@/lib/api/auth';

/** Room for a large library on a serverless function. */
export const maxDuration = 60;

/**
 * GET /api/v1/export?format=json|csv: downloads everything the caller owns in Libresca
 * (F1.9), `private` data included. JSON is complete; CSV uses the Goodreads columns.
 */
export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get('format') ?? 'json';
  if (!isExportFormat(format)) return apiError('invalid_format', 400);

  const auth = await authenticateApi(request);
  if (!auth.ok) return auth.response;

  const file = await exportOwnLibrary(auth.client, auth.userId, format);
  if (!file) return apiError('failed', 500);
  return new Response(file.body, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `attachment; filename="${file.name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
