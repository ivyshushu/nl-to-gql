#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const subcommand = args[0]

async function runIndex() {
  const { values } = parseArgs({
    args: args.slice(1),
    options: {
      schema: { type: 'string' },
      embedder: { type: 'string' },
      output: { type: 'string' },
      'batch-size': { type: 'string' },
    },
  })

  if (!values.schema || !values.embedder || !values.output) {
    process.stderr.write('Usage: nl-to-gql index --schema <path> --embedder <module> --output <path>\n')
    process.exit(1)
  }

  const embedderPath = pathToFileURL(resolve(values.embedder)).href
  const embedderModule = await import(embedderPath) as { default: unknown; embed?: unknown }
  const embedFn = embedderModule.default ?? embedderModule.embed
  if (typeof embedFn !== 'function') {
    process.stderr.write('Embedder module must export a default function\n')
    process.exit(1)
  }

  const { indexSchema } = await import('../src/indexer.js')
  const batchSize = values['batch-size'] ? parseInt(values['batch-size'], 10) : undefined

  const store = await indexSchema({
    schemaPath: resolve(values.schema),
    embed: embedFn as (texts: string[]) => Promise<number[][]>,
    output: resolve(values.output),
    batchSize,
  })

  process.stdout.write(JSON.stringify({ success: true, chunkCount: store.meta.chunkCount, output: values.output }) + '\n')
}

async function runValidate() {
  const { values } = parseArgs({
    args: args.slice(1),
    options: {
      query: { type: 'string' },
      'query-file': { type: 'string' },
      chunks: { type: 'string' },
    },
  })

  if ((!values.query && !values['query-file']) || !values.chunks) {
    process.stderr.write('Usage: nl-to-gql validate --query <query> --chunks <path>\n')
    process.exit(1)
  }

  const queryString = values.query ?? await readFile(resolve(values['query-file']!), 'utf8')

  const { loadChunkStore } = await import('../src/retrieve.js')
  const { validateQuery } = await import('../src/validate.js')

  const store = await loadChunkStore(resolve(values.chunks))
  const result = validateQuery(queryString, store.meta.fullSdl)

  process.stdout.write(JSON.stringify(result) + '\n')
  process.exit(result.valid ? 0 : 1)
}

async function runExecute() {
  const { values } = parseArgs({
    args: args.slice(1),
    options: {
      query: { type: 'string' },
      'query-file': { type: 'string' },
      chunks: { type: 'string' },
      endpoint: { type: 'string' },
      variables: { type: 'string' },
    },
  })

  if (!values.query && !values['query-file']) {
    process.stderr.write('Usage: nl-to-gql execute --query <query> [--chunks <path>] [--endpoint <url>]\n')
    process.exit(1)
  }

  const queryString = values.query ?? await readFile(resolve(values['query-file']!), 'utf8')
  const endpoint = values.endpoint ?? process.env.GQL_ENDPOINT
  if (!endpoint) {
    process.stderr.write('endpoint must be provided via --endpoint or GQL_ENDPOINT env var\n')
    process.exit(1)
  }

  const variables = values.variables ? JSON.parse(values.variables) as Record<string, unknown> : undefined

  const { executeQuery, buildAuthHeaders } = await import('../src/execute.js')
  const result = await executeQuery({
    query: queryString,
    variables,
    endpoint,
    headers: buildAuthHeaders({}),
  })

  process.stdout.write(JSON.stringify(result) + '\n')
  process.exit(result.success ? 0 : 1)
}

async function main() {
  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    process.stdout.write(`nl-to-gql — convert natural language to GraphQL queries

Subcommands:
  index     Index a GraphQL schema into a chunk store
  validate  Validate a GraphQL query against a chunk store
  execute   Execute a GraphQL query against an endpoint

Run nl-to-gql <subcommand> --help for details
`)
    process.exit(0)
  }

  try {
    switch (subcommand) {
      case 'index':    await runIndex(); break
      case 'validate': await runValidate(); break
      case 'execute':  await runExecute(); break
      default:
        process.stderr.write(`Unknown subcommand: ${subcommand}\n`)
        process.exit(1)
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  }
}

await main()
