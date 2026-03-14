#!/usr/bin/env tsx
/**
 * Validate a GraphQL query against a schema stored in a chunk file.
 * Usage: tsx scripts/validate_query.ts --query "..." --chunks ./chunks.json
 *        tsx scripts/validate_query.ts --query-file query.graphql --chunks ./chunks.json
 */
import { parseArgs } from 'node:util'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadChunkStore } from '../src/retrieve.js'
import { validateQuery } from '../src/validate.js'

const { values } = parseArgs({
  options: {
    query: { type: 'string' },
    'query-file': { type: 'string' },
    chunks: { type: 'string' },
  },
})

if ((!values.query && !values['query-file']) || !values.chunks) {
  process.stderr.write('Usage: tsx scripts/validate_query.ts --query <query> --chunks <path>\n')
  process.exit(1)
}

const queryString = values.query ?? await readFile(resolve(values['query-file']!), 'utf8')
const store = await loadChunkStore(resolve(values.chunks))
const result = validateQuery(queryString, store.meta.fullSdl)

process.stdout.write(JSON.stringify(result, null, 2) + '\n')
process.exit(result.valid ? 0 : 1)
