#!/usr/bin/env tsx
/**
 * Execute a GraphQL query against an endpoint.
 * Usage: tsx scripts/execute_query.ts --query "..." [--endpoint http://...] [--variables '{}']
 *        tsx scripts/execute_query.ts --query-file query.graphql --endpoint http://...
 */
import { parseArgs } from 'node:util'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { executeQuery, buildAuthHeaders } from '../src/execute.js'

const { values } = parseArgs({
  options: {
    query: { type: 'string' },
    'query-file': { type: 'string' },
    endpoint: { type: 'string' },
    variables: { type: 'string' },
  },
})

if (!values.query && !values['query-file']) {
  process.stderr.write('Usage: tsx scripts/execute_query.ts --query <query> [--endpoint <url>] [--variables <json>]\n')
  process.exit(1)
}

const queryString = values.query ?? await readFile(resolve(values['query-file']!), 'utf8')
const endpoint = values.endpoint ?? process.env.GQL_ENDPOINT

if (!endpoint) {
  process.stderr.write('endpoint must be provided via --endpoint or GQL_ENDPOINT env var\n')
  process.exit(1)
}

const variables = values.variables ? JSON.parse(values.variables) as Record<string, unknown> : undefined

const result = await executeQuery({
  query: queryString,
  variables,
  endpoint,
  headers: buildAuthHeaders({}),
})

process.stdout.write(JSON.stringify(result, null, 2) + '\n')
process.exit(result.success ? 0 : 1)
