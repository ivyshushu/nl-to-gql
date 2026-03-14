# Error Taxonomy Reference

## Validation Error Categories

| Category | Definition | Example | Retry Strategy |
|---|---|---|---|
| `SYNTAX` | GraphQL parse error | `Expected Name, found }` | Retry with error feedback — LLM usually fixes syntax on first retry |
| `FIELD_NOT_FOUND` | Field queried doesn't exist on type | `Cannot query field "username" on type "User"` | Retry with error feedback; include the relevant type's SDL chunk |
| `TYPE_MISMATCH` | Wrong type used in argument or return | `Expected type String, found Int` | Retry with error feedback + full type SDL |
| `ARGUMENT` | Missing required arg or unknown arg | `Field "user" argument "id" of type "ID!" is required` | Retry with error feedback — LLM must add the argument |
| `OTHER` | None of the above | Directive errors, fragment errors | Retry with error feedback; escalate to MAX_RETRIES if persistent |

## Execution Error Categories

| Category | Definition | Retry Strategy |
|---|---|---|
| `AUTH` | 401/403 HTTP or auth-related GQL error | **No retry** — return `{ success: false, reason: 'AUTH' }` |
| `RATE_LIMIT` | 429 HTTP or rate limit GQL error | **No retry** — return `{ success: false, reason: 'RATE_LIMIT' }` |
| `NOT_FOUND` | 404 or entity not found | Retry with error feedback (query may be targeting non-existent data) |
| `SERVER_ERROR` | 5xx or `INTERNAL_SERVER_ERROR` | Retry (may be transient) |
| `PARTIAL` | 200 with both `data` and `errors` | Log errors, return success with partial data |
| `OTHER` | Uncategorized | Retry with error feedback |

## Retry Decision Tree

```
Attempt N
│
├─ Generate query
│   └─ CANNOT_GENERATE → return { reason: 'CANNOT_GENERATE' } (no retry)
│
├─ Validate query
│   └─ Invalid → errorFeedback = formatted errors → attempt++ → retry
│
├─ Execute query
│   ├─ success: true → return { success: true, data, query }
│   ├─ AUTH error → return { reason: 'AUTH' } (no retry)
│   ├─ RATE_LIMIT → return { reason: 'RATE_LIMIT' } (no retry)
│   └─ Other error → errorFeedback = formatted errors → attempt++ → retry
│
└─ attempt >= maxRetries → return { reason: 'MAX_RETRIES' }
```

## FailureReason Values

| Reason | Meaning |
|---|---|
| `CANNOT_GENERATE` | LLM explicitly said it cannot generate a query for this request |
| `MAX_RETRIES` | Exhausted all retry attempts without success |
| `AUTH` | Authentication/authorization failure — fix credentials |
| `RATE_LIMIT` | API rate limit hit — back off and retry later |
