import { buildSchema, parse, validate } from 'graphql'
import type { ValidationErrorCategory, ValidationResult } from './types.js'

const categoryPatterns: Array<{ pattern: RegExp; category: ValidationErrorCategory }> = [
  { pattern: /cannot query field|field .+ does not exist|unknown field/i, category: 'FIELD_NOT_FOUND' },
  { pattern: /expected type|got .+, expected|argument .+ of type/i, category: 'TYPE_MISMATCH' },
  { pattern: /argument .+ is required|unknown argument|provided argument/i, category: 'ARGUMENT' },
  { pattern: /syntax error|expected .+, found/i, category: 'SYNTAX' },
]

function categorize(message: string): ValidationErrorCategory {
  for (const { pattern, category } of categoryPatterns) {
    if (pattern.test(message)) return category
  }
  return 'OTHER'
}

export function validateQuery(queryString: string, fullSdl: string): ValidationResult {
  let schema
  try {
    schema = buildSchema(fullSdl)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      valid: false,
      errors: [{ message: `Schema parse error: ${message}`, locations: null, path: null, category: 'SYNTAX' }],
    }
  }

  let doc
  try {
    doc = parse(queryString)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      valid: false,
      errors: [{ message: `Query parse error: ${message}`, locations: null, path: null, category: 'SYNTAX' }],
    }
  }

  const errors = validate(schema, doc)
  if (errors.length === 0) {
    return { valid: true, errors: [] }
  }

  return {
    valid: false,
    errors: errors.map(e => ({
      message: e.message,
      locations: e.locations ?? null,
      path: e.path ? [...e.path].map(String) : null,
      category: categorize(e.message),
    })),
  }
}
