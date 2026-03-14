import { readFile } from 'node:fs/promises'
import type { Chunk, ChunkStore, EmbedFn } from './types.js'

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom === 0 ? 0 : dot / denom
}

export async function loadChunkStore(pathOrObject: ChunkStore | string): Promise<ChunkStore> {
  let store: ChunkStore
  if (typeof pathOrObject === 'string') {
    const raw = await readFile(pathOrObject, 'utf8')
    store = JSON.parse(raw) as ChunkStore
  } else {
    store = pathOrObject
  }

  if (!store.meta?.fullSdl) {
    throw new Error('ChunkStore is missing meta.fullSdl — re-index your schema')
  }

  const embeddedChunks = store.chunks.filter(c => c.embedding !== null)
  if (embeddedChunks.length === 0) {
    throw new Error('ChunkStore has no embedded chunks — ensure embedding ran successfully')
  }

  // Check dimension consistency
  const firstDim = embeddedChunks[0].embedding!.length
  for (const chunk of embeddedChunks) {
    if (chunk.embedding!.length !== firstDim) {
      throw new Error(
        `Embedding dimension mismatch: expected ${firstDim}, got ${chunk.embedding!.length} in chunk "${chunk.id}". ` +
        'Re-index with a consistent embedder.'
      )
    }
  }

  return store
}

export async function retrieveChunks(args: {
  queryText: string
  embed: EmbedFn
  chunkStore: ChunkStore
  topK: number
}): Promise<Chunk[]> {
  const { queryText, embed, chunkStore, topK } = args
  const [queryEmbedding] = await embed([queryText])

  const embeddedChunks = chunkStore.chunks.filter(c => c.embedding !== null)

  const scored = embeddedChunks.map(chunk => ({
    chunk,
    score: cosineSimilarity(queryEmbedding, chunk.embedding!),
  }))

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, topK).map(s => s.chunk)
}
