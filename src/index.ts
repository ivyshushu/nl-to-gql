import { loadChunkStore, retrieveChunks } from './retrieve.js'
import { generateQuery } from './generate.js'
import { validateQuery } from './validate.js'
import { executeQuery, buildAuthHeaders } from './execute.js'
import type {
  NlToGqlOptions,
  NlToGqlResult,
  ValidationResult,
  ExecutionResult,
} from './types.js'

export type {
  Chunk,
  ChunkStore,
  ChunkStoreMeta,
  EmbedFn,
  GenerateFn,
  NlToGqlOptions,
  NlToGqlResult,
  FailureReason,
  ValidationResult,
  ValidationErrorCategory,
  ExecutionResult,
  ExecutionErrorCategory,
} from './types.js'

export { loadChunkStore, retrieveChunks } from './retrieve.js'
export { indexSchema, parseSchemaIntoChunks, embedChunks, writeChunkStore } from './indexer.js'
export { generateQuery, buildPrompt, extractQuery } from './generate.js'
export { validateQuery } from './validate.js'
export { executeQuery, buildAuthHeaders } from './execute.js'

function formatValidationErrors(errors: ValidationResult['errors']): string {
  return errors.map(e => `[${e.category}] ${e.message}`).join('\n')
}

function formatExecutionErrors(errors: ExecutionResult['errors']): string {
  if (!errors) return 'Unknown error'
  return errors.map(e => `[${e.category}] ${e.message}`).join('\n')
}

export async function nlToGql(options: NlToGqlOptions): Promise<NlToGqlResult> {
  const {
    query: naturalLanguageQuery,
    embed,
    generate,
    chunkStore: chunkStoreInput,
    endpoint: endpointOverride,
    headers,
    maxRetries = 3,
    topK = 5,
  } = options

  const endpoint = endpointOverride ?? process.env.GQL_ENDPOINT
  if (!endpoint) {
    throw new Error('endpoint must be provided via options.endpoint or GQL_ENDPOINT env var')
  }

  const chunkStore = typeof chunkStoreInput === 'string'
    ? await loadChunkStore(chunkStoreInput)
    : chunkStoreInput

  const chunks = await retrieveChunks({ queryText: naturalLanguageQuery, embed, chunkStore, topK })

  let errorFeedback: string | null = null
  let previousQuery: string | null = null
  let attempt = 0

  while (attempt < maxRetries) {
    const generatedQuery = await generateQuery({
      naturalLanguageQuery,
      sdlChunks: chunks,
      generate,
      errorFeedback,
      previousQuery,
    })

    if (generatedQuery === null) {
      return {
        success: false,
        reason: 'CANNOT_GENERATE',
        lastQuery: previousQuery,
        lastErrors: errorFeedback ?? '',
        attempt,
      }
    }

    const validation = validateQuery(generatedQuery, chunkStore.meta.fullSdl)
    if (!validation.valid) {
      errorFeedback = formatValidationErrors(validation.errors)
      previousQuery = generatedQuery
      attempt++
      continue
    }

    const execResult = await executeQuery({ query: generatedQuery, endpoint, headers: buildAuthHeaders({ headers }) })

    if (execResult.success) {
      return {
        success: true,
        data: execResult.data,
        query: generatedQuery,
        attempt,
      }
    }

    // No-retry conditions
    const errorCategories = execResult.errors?.map(e => e.category) ?? []
    if (errorCategories.includes('AUTH')) {
      return {
        success: false,
        reason: 'AUTH',
        lastQuery: generatedQuery,
        lastErrors: formatExecutionErrors(execResult.errors),
        attempt,
      }
    }
    if (errorCategories.includes('RATE_LIMIT')) {
      return {
        success: false,
        reason: 'RATE_LIMIT',
        lastQuery: generatedQuery,
        lastErrors: formatExecutionErrors(execResult.errors),
        attempt,
      }
    }

    errorFeedback = formatExecutionErrors(execResult.errors)
    previousQuery = generatedQuery
    attempt++
  }

  return {
    success: false,
    reason: 'MAX_RETRIES',
    lastQuery: previousQuery,
    lastErrors: errorFeedback ?? '',
    attempt,
  }
}

export default nlToGql
