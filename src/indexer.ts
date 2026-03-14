import { writeFile } from 'node:fs/promises'
import { parse, print, type DefinitionNode } from 'graphql'
import type { Chunk, ChunkStore, EmbedFn } from './types.js'

const MAX_FIELDS_PER_CHUNK = 15

function getTypeKind(def: DefinitionNode): string | null {
  switch (def.kind) {
    case 'ObjectTypeDefinition': return 'object'
    case 'InputObjectTypeDefinition': return 'input'
    case 'EnumTypeDefinition': return 'enum'
    case 'InterfaceTypeDefinition': return 'interface'
    case 'UnionTypeDefinition': return 'union'
    case 'ScalarTypeDefinition': return 'scalar'
    default: return null
  }
}

function fieldTypeToString(type: { kind: string; name?: { value: string }; type?: unknown }): string {
  if (type.kind === 'NamedType') return (type as { name: { value: string } }).name.value
  if (type.kind === 'ListType') return `[${fieldTypeToString((type as { type: typeof type }).type as typeof type)}]`
  if (type.kind === 'NonNullType') return `${fieldTypeToString((type as { type: typeof type }).type as typeof type)}!`
  return 'unknown'
}

function makeTextForFields(typeName: string, typeKind: string, fields: Array<{ name: string; typeName: string }>): string {
  const fieldList = fields.map(f => `${f.name} (${f.typeName})`).join(', ')
  return `${typeKind} ${typeName}: ${fieldList}`
}

export function parseSchemaIntoChunks(sdlString: string): Chunk[] {
  const doc = parse(sdlString)
  const chunks: Chunk[] = []

  for (const def of doc.definitions) {
    const typeKind = getTypeKind(def)
    if (!typeKind) continue

    const typeName = (def as { name: { value: string } }).name.value

    if (typeKind === 'scalar') {
      chunks.push({
        id: typeName,
        type: typeKind,
        text: `scalar ${typeName}`,
        sdl: print(def),
        embedding: null,
      })
      continue
    }

    if (typeKind === 'union') {
      const unionDef = def as { name: { value: string }; types?: Array<{ name: { value: string } }> }
      const members = (unionDef.types ?? []).map(t => t.name.value).join(' | ')
      chunks.push({
        id: typeName,
        type: typeKind,
        text: `union ${typeName} = ${members}`,
        sdl: print(def),
        embedding: null,
      })
      continue
    }

    if (typeKind === 'enum') {
      const enumDef = def as { name: { value: string }; values?: Array<{ name: { value: string } }> }
      const values = (enumDef.values ?? []).map(v => v.name.value).join(', ')
      chunks.push({
        id: typeName,
        type: typeKind,
        text: `enum ${typeName}: ${values}`,
        sdl: print(def),
        embedding: null,
      })
      continue
    }

    // Object, Input, Interface — may have fields
    type FieldLike = { name: { value: string }; type: { kind: string; name?: { value: string }; type?: unknown } }
    const defWithFields = def as { name: { value: string }; fields?: FieldLike[] }
    const rawFields: Array<{ name: string; typeName: string }> = (defWithFields.fields ?? []).map(f => ({
      name: f.name.value,
      typeName: fieldTypeToString(f.type),
    }))

    if (rawFields.length <= MAX_FIELDS_PER_CHUNK) {
      chunks.push({
        id: typeName,
        type: typeKind,
        text: makeTextForFields(typeName, typeKind, rawFields),
        sdl: print(def),
        embedding: null,
      })
    } else {
      // Sub-chunk
      let partIndex = 1
      for (let i = 0; i < rawFields.length; i += MAX_FIELDS_PER_CHUNK) {
        const slice = rawFields.slice(i, i + MAX_FIELDS_PER_CHUNK)
        chunks.push({
          id: `${typeName}_part_${partIndex}`,
          type: typeKind,
          text: makeTextForFields(`${typeName} (part ${partIndex})`, typeKind, slice),
          sdl: print(def),
          embedding: null,
        })
        partIndex++
      }
    }
  }

  return chunks
}

export async function embedChunks(chunks: Chunk[], embedFn: EmbedFn, batchSize = 50): Promise<Chunk[]> {
  const result: Chunk[] = []

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const texts = batch.map(c => c.text)
    const embeddings = await embedFn(texts)
    for (let j = 0; j < batch.length; j++) {
      result.push({ ...batch[j], embedding: embeddings[j] })
    }
  }

  return result
}

export async function writeChunkStore(
  chunks: Chunk[],
  fullSdl: string,
  schemaFile: string,
  outputPath: string
): Promise<void> {
  const store: ChunkStore = {
    meta: {
      createdAt: new Date().toISOString(),
      chunkCount: chunks.length,
      schemaFile,
      fullSdl,
    },
    chunks,
  }
  await writeFile(outputPath, JSON.stringify(store, null, 2), 'utf8')
}

export async function indexSchema(args: {
  schemaPath: string
  embed: EmbedFn
  output?: string
  batchSize?: number
}): Promise<ChunkStore> {
  const { readFile } = await import('node:fs/promises')
  const sdl = await readFile(args.schemaPath, 'utf8')
  const rawChunks = parseSchemaIntoChunks(sdl)
  const embedded = await embedChunks(rawChunks, args.embed, args.batchSize)

  const store: ChunkStore = {
    meta: {
      createdAt: new Date().toISOString(),
      chunkCount: embedded.length,
      schemaFile: args.schemaPath,
      fullSdl: sdl,
    },
    chunks: embedded,
  }

  if (args.output) {
    await writeChunkStore(embedded, sdl, args.schemaPath, args.output)
  }

  return store
}
