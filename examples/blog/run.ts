import { start } from './mock-server.ts'
import { embed } from './mock-embedder.ts'
import { generate } from './mock-llm.ts'
import { nlToGql, indexSchema } from '../../src/index.js'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const server = await start()
console.log(`Mock GraphQL server running at ${server.url}`)

// Index the schema (no output file needed for demo)
console.log('\nIndexing schema...')
const chunks = await indexSchema({
  schemaPath: join(__dirname, 'schema.graphql'),
  embed,
})
console.log(`Indexed ${chunks.meta.chunkCount} chunks`)

const queries = [
  'get all users with their names and emails',
  'find all posts with author names',
  'show me comments with who wrote them',
]

for (const q of queries) {
  const result = await nlToGql({
    query: q,
    embed,
    generate,
    chunkStore: chunks,
    endpoint: server.url,
  })

  console.log(`\n${'─'.repeat(60)}`)
  console.log(`NL: "${q}"`)
  if (result.success) {
    console.log('Generated query:')
    console.log(result.query)
    console.log('Data:', JSON.stringify(result.data, null, 2))
  } else {
    console.log('Failed:', result.reason)
    if (result.lastErrors) console.log('Last errors:', result.lastErrors)
  }
}

server.stop()
console.log('\nDone.')
