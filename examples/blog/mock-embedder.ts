/**
 * Deterministic keyword-hash embedder — no API key needed.
 * Uses djb2 hash to produce consistent 128-dim float vectors.
 * Similar text → higher cosine similarity (sufficient for small schema demo).
 */
import type { EmbedFn } from '../../src/types.js'

const DIM = 128

function djb2(str: string): number {
  let hash = 5381
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i)
    hash = hash & 0xffffffff  // keep 32-bit
  }
  return hash
}

function wordToVector(word: string): number[] {
  const vec = new Array<number>(DIM).fill(0)
  const h = djb2(word.toLowerCase())
  // Scatter the hash across multiple dimensions
  for (let d = 0; d < DIM; d++) {
    const dHash = djb2(`${word}_${d}`)
    vec[d] = ((dHash & 0xffff) / 0x8000) - 1  // normalize to [-1, 1]
  }
  return vec
}

function l2normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0))
  if (norm === 0) return vec
  return vec.map(v => v / norm)
}

function embedText(text: string): number[] {
  const words = text.toLowerCase().split(/\W+/).filter(Boolean)
  if (words.length === 0) return new Array<number>(DIM).fill(0)

  const sum = new Array<number>(DIM).fill(0)
  for (const word of words) {
    const wv = wordToVector(word)
    for (let d = 0; d < DIM; d++) {
      sum[d] += wv[d]
    }
  }
  // Average and normalize
  const avg = sum.map(v => v / words.length)
  return l2normalize(avg)
}

export const embed: EmbedFn = async (texts: string[]): Promise<number[][]> => {
  return texts.map(embedText)
}

export default embed
