# Schema Retrieval Reference

## Chunking Rationale

Schemas are chunked by type definition rather than sent whole because:
1. Large schemas exceed LLM context windows
2. Retrieving only relevant types reduces noise and improves generation quality
3. Smaller chunks produce more focused embeddings

Sub-chunking (>15 fields per type) prevents embedding text from becoming too long to represent meaningfully.

## Embed Text vs SDL in Prompt

| Field | Purpose |
|---|---|
| `chunk.text` | Used for embedding — human-readable prose like "object User: id (ID!), name (String!)" |
| `chunk.sdl` | Injected into the LLM prompt — raw SDL fragment that the LLM uses to write the query |

The embed text is optimized for semantic similarity search. The SDL is optimized for LLM consumption.

## TopK Tuning

- **topK = 3**: Fast, low noise — good when schema is small and query is specific
- **topK = 5** (default): Balanced — retrieves the primary type plus 1-2 related types
- **topK = 10**: Broad coverage — useful for complex queries spanning many types
- **topK > 15**: Rarely useful — may introduce unrelated schema noise

## Chunk Store JSON Format

```json
{
  "meta": {
    "createdAt": "2024-01-01T00:00:00.000Z",
    "chunkCount": 42,
    "schemaFile": "schema.graphql",
    "fullSdl": "type Query { ... } type User { ... } ..."
  },
  "chunks": [
    {
      "id": "User",
      "type": "object",
      "text": "object User: id (ID!), name (String!), email (String!), posts ([Post!]!)",
      "sdl": "type User {\n  id: ID!\n  name: String!\n  email: String!\n  posts: [Post!]!\n}",
      "embedding": [0.123, -0.456, ...]
    }
  ]
}
```

## Embedding Dimension Mismatch

If you change embedders after indexing, the stored embeddings become incompatible. `loadChunkStore` detects this at load time by comparing dimensions across all chunks. Re-index when switching embedders.

## Large Schema Strategies

For schemas with 100+ types:
1. Pre-filter by domain area using metadata tags
2. Increase sub-chunk threshold from 15 to match your embedder's optimal text length
3. Consider separate chunk stores per domain (e.g., `user-chunks.json`, `product-chunks.json`)
