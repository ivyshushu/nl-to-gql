# Query Generation Reference

## Canonical Prompt Template

```
You are a GraphQL query generator. Your task is to convert a natural language request into a valid GraphQL query.

<schema>
{SDL fragments for top-K retrieved chunks}
</schema>

Natural language request: "{user query}"

[If retrying:]
The following query was rejected with errors. Fix it.

Previous query:
```graphql
{previous query}
```

Errors:
{categorized error list}

Rules:
- Output ONLY a GraphQL query inside a code fence (```graphql ... ```)
- Use only fields and types that exist in the schema above
- If the request cannot be satisfied with the available schema, respond with exactly: CANNOT_GENERATE
- Do not include explanations outside the code fence
- Do not add placeholder or fake fields
```

## Query Variations

### Pagination
```graphql
query GetPosts($limit: Int, $offset: Int) {
  posts(limit: $limit, offset: $offset) {
    id
    title
  }
}
```

### Mutations
```graphql
mutation CreatePost($title: String!, $body: String!, $authorId: ID!) {
  createPost(title: $title, body: $body, authorId: $authorId) {
    id
    title
    createdAt
  }
}
```

### Subscriptions
```graphql
subscription OnNewComment($postId: ID!) {
  commentAdded(postId: $postId) {
    id
    body
    author { name }
  }
}
```

## Few-Shot Examples

### NL: "get all users"
```graphql
query {
  users {
    id
    name
    email
  }
}
```

### NL: "find post by ID with comments"
```graphql
query GetPost($id: ID!) {
  post(id: $id) {
    id
    title
    body
    comments {
      id
      body
      author { name }
    }
  }
}
```

## LLM Failure Modes & Fixes

| Failure Mode | Symptom | Fix |
|---|---|---|
| Hallucinated fields | FIELD_NOT_FOUND validation error | Add schema context, retry with error feedback |
| Missing `!` on arguments | ARGUMENT error | Retry with error feedback including argument types |
| Wrong type nesting | TYPE_MISMATCH | Retry with full SDL chunk for the affected type |
| No code fence | `extractQuery` returns null | Strengthen output rules in prompt |
| Verbose response | Query buried in explanation | Add explicit "ONLY output code fence" instruction |
| CANNOT_GENERATE for valid request | Missing schema context | Increase topK or add related type chunks |
