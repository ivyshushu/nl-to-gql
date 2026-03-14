#!/usr/bin/env tsx
/**
 * Retrieve top-K schema chunks for a natural language query.
 * Usage: tsx scripts/retrieve_schema_chunks.ts --query "..." --chunks ./chunks.json --embedder ./embedder.ts [--topK 5]
 */
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadChunkStore, retrieveChunks } from '../src/retrieve.js'

const { values } = parseArgs({
  options: {
    query: { type: 'string' },
    chunks: { type: 'string' },
    embedder: { type: 'string' },
    topK: { type: 'string' },
  },
})

if (!values.query || !values.chunks || !values.embedder) {
  process.stderr.write('Usage: tsx scripts/retrieve_schema_chunks.ts --query <text> --chunks <path> --embedder <module> [--topK 5]\n')
  process.exit(1)
}

const embedderPath = pathToFileURL(resolve(values.embedder)).href
const embedderModule = await import(embedderPath) as { default: unknown; embed?: unknown }
const embedFn = embedderModule.default ?? embedderModule.embed
if (typeof embedFn !== 'function') {
  process.stderr.write('Embedder module must export a default function\n')
  process.exit(1)
}

const store = await loadChunkStore(resolve(values.chunks))
const chunks = await retrieveChunks({
  queryText: values.query,
  embed: embedFn as (texts: string[]) => Promise<number[][]>,
  chunkStore: store,
  topK: values.topK ? parseInt(values.topK, 10) : 5,
})

process.stdout.write(JSON.stringify({ chunks }, null, 2) + '\n')
