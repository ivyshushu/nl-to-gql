import type { Chunk, GenerateFn } from './types.js'

export function buildPrompt(args: {
  naturalLanguageQuery: string
  sdlChunks: Chunk[]
  errorFeedback?: string | null
  previousQuery?: string | null
}): string {
  const { naturalLanguageQuery, sdlChunks, errorFeedback, previousQuery } = args

  const schemaSection = sdlChunks.map(c => c.sdl).join('\n\n')

  let prompt = `You are a GraphQL query generator. Your task is to convert a natural language request into a valid GraphQL query.

<schema>
${schemaSection}
</schema>

Natural language request: "${naturalLanguageQuery}"
`

  if (errorFeedback && previousQuery) {
    prompt += `
The following query was rejected with errors. Fix it.

Previous query:
\`\`\`graphql
${previousQuery}
\`\`\`

Errors:
${errorFeedback}
`
  }

  prompt += `
Rules:
- Output ONLY a GraphQL query inside a code fence (\`\`\`graphql ... \`\`\`)
- Use only fields and types that exist in the schema above
- If the request cannot be satisfied with the available schema, respond with exactly: CANNOT_GENERATE
- Do not include explanations outside the code fence
- Do not add placeholder or fake fields

`

  return prompt
}

export function extractQuery(llmResponse: string): string | null {
  if (/CANNOT_GENERATE/i.test(llmResponse)) return null

  const match = /```(?:graphql)?\s*([\s\S]*?)```/i.exec(llmResponse)
  if (!match) return null

  const query = match[1].trim()
  return query.length > 0 ? query : null
}

export async function generateQuery(args: {
  naturalLanguageQuery: string
  sdlChunks: Chunk[]
  generate: GenerateFn
  errorFeedback?: string | null
  previousQuery?: string | null
}): Promise<string | null> {
  const { generate, ...promptArgs } = args
  const prompt = buildPrompt(promptArgs)
  const response = await generate(prompt)
  return extractQuery(response)
}
