export interface Chunk {
  id: string
  type: string
  text: string
  sdl: string
  embedding: number[] | null
}

export interface ChunkStoreMeta {
  createdAt: string
  chunkCount: number
  schemaFile: string
  fullSdl: string
}

export interface ChunkStore {
  meta: ChunkStoreMeta
  chunks: Chunk[]
}

export type EmbedFn = (texts: string[]) => Promise<number[][]>
export type GenerateFn = (prompt: string) => Promise<string>

export interface NlToGqlOptions {
  query: string
  embed: EmbedFn
  generate: GenerateFn
  chunkStore: ChunkStore | string
  endpoint?: string
  headers?: Record<string, string>
  maxRetries?: number
  topK?: number
}

export type FailureReason = 'CANNOT_GENERATE' | 'MAX_RETRIES' | 'AUTH' | 'RATE_LIMIT'

export type NlToGqlResult =
  | { success: true; data: unknown; query: string; attempt: number }
  | { success: false; reason: FailureReason; lastQuery: string | null; lastErrors: string; attempt: number }

export type ValidationErrorCategory = 'SYNTAX' | 'FIELD_NOT_FOUND' | 'TYPE_MISMATCH' | 'ARGUMENT' | 'OTHER'
export type ExecutionErrorCategory = 'AUTH' | 'NOT_FOUND' | 'RATE_LIMIT' | 'SERVER_ERROR' | 'PARTIAL' | 'OTHER'

export interface ValidationResult {
  valid: boolean
  errors: Array<{ message: string; locations: unknown; path: string[] | null; category: ValidationErrorCategory }>
}

export interface ExecutionResult {
  success: boolean
  data: unknown | null
  errors: Array<{ message: string; locations: unknown; path: unknown; extensions: unknown; category: ExecutionErrorCategory }> | null
  httpStatus: number
  rawResponse: unknown
}
