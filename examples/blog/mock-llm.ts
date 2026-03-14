/**
 * Pattern-matching LLM stub — no API key needed.
 * Parses NL query keywords and returns canned GraphQL queries.
 * On error feedback in prompt, returns corrected queries.
 */
import type { GenerateFn } from '../../src/types.js'

function extractNlQuery(prompt: string): string {
  const match = /Natural language request: "([^"]+)"/.exec(prompt)
  return match ? match[1].toLowerCase() : ''
}

function hasErrorFeedback(prompt: string): boolean {
  return prompt.includes('The following query was rejected with errors')
}

function extractPreviousQuery(prompt: string): string | null {
  const match = /Previous query:\s*```graphql\s*([\s\S]*?)```/.exec(prompt)
  return match ? match[1].trim() : null
}

const QUERY_MAP: Array<{ keywords: string[]; query: string }> = [
  {
    keywords: ['user', 'id', 'find user', 'get user', 'single user'],
    query: `query GetUser($id: ID!) {
  user(id: $id) {
    id
    name
    email
    posts {
      id
      title
    }
  }
}`,
  },
  {
    keywords: ['users', 'all users', 'list users', 'names and emails', 'name and email'],
    query: `query {
  users {
    id
    name
    email
  }
}`,
  },
  {
    keywords: ['posts', 'all posts', 'list posts', 'author names', 'author name'],
    query: `query {
  posts {
    id
    title
    body
    createdAt
    author {
      name
    }
  }
}`,
  },
  {
    keywords: ['comments', 'who wrote', 'comment author', 'all comments'],
    query: `query {
  posts {
    id
    title
    comments {
      id
      body
      author {
        name
      }
    }
  }
}`,
  },
  {
    keywords: ['post', 'single post', 'one post'],
    query: `query GetPost($id: ID!) {
  post(id: $id) {
    id
    title
    body
    createdAt
    author {
      name
      email
    }
    comments {
      body
      author {
        name
      }
    }
  }
}`,
  },
]

export const generate: GenerateFn = async (prompt: string): Promise<string> => {
  const nl = extractNlQuery(prompt)
  const hasErrors = hasErrorFeedback(prompt)

  // On error feedback, try to simplify the previous query
  if (hasErrors) {
    const prev = extractPreviousQuery(prompt)
    if (prev) {
      // Return a simpler fallback query
      return `\`\`\`graphql
query {
  users {
    id
    name
    email
  }
}
\`\`\``
    }
  }

  // Score each pattern
  let bestScore = 0
  let bestQuery: string | null = null

  for (const { keywords, query } of QUERY_MAP) {
    const score = keywords.filter(k => nl.includes(k)).length
    if (score > bestScore) {
      bestScore = score
      bestQuery = query
    }
  }

  if (bestQuery) {
    return `\`\`\`graphql\n${bestQuery}\n\`\`\``
  }

  return 'CANNOT_GENERATE'
}

export default generate
