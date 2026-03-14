import type { ExecutionErrorCategory, ExecutionResult } from './types.js'

function categorizeError(message: string, extensions?: Record<string, unknown>): ExecutionErrorCategory {
  const code = (extensions?.code as string | undefined)?.toUpperCase() ?? ''
  if (/unauthorized|forbidden|auth/i.test(message) || code === 'UNAUTHORIZED' || code === 'FORBIDDEN') return 'AUTH'
  if (/not found/i.test(message) || code === 'NOT_FOUND') return 'NOT_FOUND'
  if (/rate.?limit|too many requests/i.test(message) || code === 'RATE_LIMITED') return 'RATE_LIMIT'
  if (extensions?.code === 'INTERNAL_SERVER_ERROR' || /internal server error/i.test(message)) return 'SERVER_ERROR'
  return 'OTHER'
}

export function buildAuthHeaders(options: { headers?: Record<string, string> }): Record<string, string> {
  if (options.headers && Object.keys(options.headers).length > 0) {
    return options.headers
  }
  const token = process.env.GQL_AUTH_TOKEN
  const header = process.env.GQL_AUTH_HEADER ?? 'Authorization'
  if (token) {
    return { [header]: token }
  }
  return {}
}

export async function executeQuery(args: {
  query: string
  variables?: Record<string, unknown>
  endpoint: string
  headers?: Record<string, string>
}): Promise<ExecutionResult> {
  const { query, variables, endpoint, headers } = args
  const authHeaders = buildAuthHeaders({ headers })

  let httpStatus = 0
  let rawResponse: unknown = null

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ query, variables }),
    })

    httpStatus = response.status

    let body: unknown
    try {
      body = await response.json()
    } catch {
      body = await response.text().catch(() => '<unreadable body>')
    }
    rawResponse = body

    if (!response.ok) {
      const message = `HTTP ${httpStatus}`
      const category = httpStatus === 401 || httpStatus === 403 ? 'AUTH'
        : httpStatus === 429 ? 'RATE_LIMIT'
        : 'SERVER_ERROR'
      return {
        success: false,
        data: null,
        errors: [{ message, locations: null, path: null, extensions: null, category }],
        httpStatus,
        rawResponse,
      }
    }

    const gqlBody = body as { data?: unknown; errors?: Array<{ message: string; locations?: unknown; path?: unknown; extensions?: unknown }> }

    if (gqlBody.errors && gqlBody.errors.length > 0) {
      const categorized = gqlBody.errors.map(e => ({
        message: e.message,
        locations: e.locations ?? null,
        path: e.path ?? null,
        extensions: e.extensions ?? null,
        category: categorizeError(e.message, e.extensions as Record<string, unknown> | undefined),
      }))

      // Partial success: data present alongside errors
      if (gqlBody.data !== undefined && gqlBody.data !== null) {
        return {
          success: false,
          data: gqlBody.data,
          errors: categorized.map(e => ({ ...e, category: 'PARTIAL' as ExecutionErrorCategory })),
          httpStatus,
          rawResponse,
        }
      }

      return {
        success: false,
        data: null,
        errors: categorized,
        httpStatus,
        rawResponse,
      }
    }

    return {
      success: true,
      data: gqlBody.data ?? null,
      errors: null,
      httpStatus,
      rawResponse,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      success: false,
      data: null,
      errors: [{ message: `Network error: ${message}`, locations: null, path: null, extensions: null, category: 'SERVER_ERROR' }],
      httpStatus: 0,
      rawResponse: null,
    }
  }
}
