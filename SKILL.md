# nl-to-gql

Convert natural language data needs into executed GraphQL queries. Designed for use as a step inside agent workflows — zero LLM/embedding vendor dependencies.

## What It Does

1. Embeds your NL query and retrieves the most relevant schema chunks (cosine similarity)
2. Builds a prompt with those chunks and asks your LLM to generate a GraphQL query
3. Validates the query against the schema (graphql-js)
4. Executes the query against your GraphQL endpoint
5. On validation or execution errors, retries with error feedback (up to `maxRetries`)

## When To Use

- You have a natural language data need and a GraphQL API
- You want agents to query GraphQL without hardcoding queries
- You need schema-aware query generation with validation before execution

## Prerequisites

1. A GraphQL schema file (SDL format)
2. An embedding function (inject your own — OpenAI, Cohere, local, etc.)
3. A generate function (inject your own — Claude, GPT, Gemini, local, etc.)
4. A GraphQL endpoint

## Programmatic Usage

```typescript
import { nlToGql, indexSchema } from 'nl-to-gql'

// Index schema once (or load from file)
const chunkStore = await indexSchema({
  schemaPath: './schema.graphql',
  embed: myEmbedFn,          // (texts: string[]) => Promise<number[][]>
  output: './chunks.json',   // optional: persist for reuse
})

// Convert NL to executed GraphQL
const result = await nlToGql({
  query: 'find all users with their email addresses',
  embed: myEmbedFn,
  generate: myGenerateFn,    // (prompt: string) => Promise<string>
  chunkStore,                // or pass './chunks.json' path
  endpoint: 'https://api.example.com/graphql',
  headers: { Authorization: 'Bearer token' },  // optional
  maxRetries: 3,             // default: 3
  topK: 5,                   // schema chunks to retrieve, default: 5
})

if (result.success) {
  console.log(result.query)  // the generated GraphQL query
  console.log(result.data)   // the response data
} else {
  console.log(result.reason)     // CANNOT_GENERATE | MAX_RETRIES | AUTH | RATE_LIMIT
  console.log(result.lastErrors)
}
```

## Script-by-Script Usage (via tsx)

```bash
# Index a schema
npx nl-to-gql index \
  --schema schema.graphql \
  --embedder my-embedder.ts \
  --output chunks.json

# Validate a query
tsx scripts/validate_query.ts \
  --query "query { users { id name } }" \
  --chunks chunks.json

# Retrieve relevant schema chunks
tsx scripts/retrieve_schema_chunks.ts \
  --query "find all users" \
  --chunks chunks.json \
  --embedder my-embedder.ts \
  --topK 3

# Execute a query
tsx scripts/execute_query.ts \
  --query "query { users { id name } }" \
  --endpoint https://api.example.com/graphql
```

## Output Shapes

### Success
```typescript
{ success: true, data: unknown, query: string, attempt: number }
```

### Failure
```typescript
{
  success: false,
  reason: 'CANNOT_GENERATE' | 'MAX_RETRIES' | 'AUTH' | 'RATE_LIMIT',
  lastQuery: string | null,
  lastErrors: string,
  attempt: number,
}
```

## Error Handling Guide

| reason | Meaning | Action |
|---|---|---|
| `CANNOT_GENERATE` | LLM refused or couldn't generate | Rephrase the NL query; increase topK |
| `MAX_RETRIES` | 3 validation/execution failures | Check schema accuracy; review `lastErrors` |
| `AUTH` | 401/403 from endpoint | Fix credentials/headers |
| `RATE_LIMIT` | 429 from endpoint | Back off and retry after a delay |

## Environment Variables

| Variable | Purpose |
|---|---|
| `GQL_ENDPOINT` | Default GraphQL endpoint (overridden by `options.endpoint`) |
| `GQL_AUTH_TOKEN` | Auth token value (used if `options.headers` not set) |
| `GQL_AUTH_HEADER` | Header name for token (default: `Authorization`) |

## File Map

```
src/
  index.ts      — nlToGql() orchestration loop + all re-exports
  types.ts      — all TypeScript interfaces
  retrieve.ts   — cosine similarity + chunk store loading
  indexer.ts    — SDL chunking + embedding pipeline
  generate.ts   — prompt construction + query extraction
  validate.ts   — graphql-js validation + error categorization
  execute.ts    — HTTP execution + auth + error categorization
bin/
  nl-to-gql.ts  — CLI: index | validate | execute subcommands
scripts/
  retrieve_schema_chunks.ts  — standalone retrieval (JSON to stdout)
  validate_query.ts          — standalone validation (JSON to stdout)
  execute_query.ts           — standalone execution (JSON to stdout)
examples/blog/
  run.ts         — end-to-end demo (no API keys needed)
references/
  query-generation.md   — prompt templates, patterns, failure modes
  schema-retrieval.md   — chunking rationale, topK tuning, format
  error-taxonomy.md     — error categories, retry decision tree
```
