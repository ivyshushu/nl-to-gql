import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSchema, graphql } from 'graphql'

const __dirname = dirname(fileURLToPath(import.meta.url))
const sdl = readFileSync(join(__dirname, 'schema.graphql'), 'utf8')
const schema = buildSchema(sdl)

// Fixture data
const users = [
  { id: '1', name: 'Alice', email: 'alice@example.com' },
  { id: '2', name: 'Bob', email: 'bob@example.com' },
  { id: '3', name: 'Carol', email: 'carol@example.com' },
]

const posts = [
  { id: '1', title: 'Hello World', body: 'My first post', authorId: '1', createdAt: '2024-01-01' },
  { id: '2', title: 'GraphQL Tips', body: 'Some tips', authorId: '1', createdAt: '2024-01-02' },
  { id: '3', title: 'TypeScript Guide', body: 'TS is great', authorId: '2', createdAt: '2024-01-03' },
  { id: '4', title: 'Node.js Basics', body: 'Node intro', authorId: '2', createdAt: '2024-01-04' },
  { id: '5', title: 'CSS Tricks', body: 'Style tips', authorId: '3', createdAt: '2024-01-05' },
]

const comments = [
  { id: '1', body: 'Great post!', authorId: '2', postId: '1' },
  { id: '2', body: 'Thanks!', authorId: '1', postId: '1' },
  { id: '3', body: 'Very helpful', authorId: '3', postId: '2' },
  { id: '4', body: 'Agreed', authorId: '1', postId: '3' },
  { id: '5', body: 'Nice article', authorId: '3', postId: '3' },
  { id: '6', body: 'Bookmarked!', authorId: '2', postId: '4' },
  { id: '7', body: 'Love this', authorId: '1', postId: '5' },
  { id: '8', body: 'Super useful', authorId: '2', postId: '5' },
]

const rootValue = {
  users: () => users.map(u => ({
    ...u,
    posts: () => posts.filter(p => p.authorId === u.id).map(p => resolvePost(p)),
  })),
  user: ({ id }: { id: string }) => {
    const u = users.find(u => u.id === id)
    if (!u) return null
    return { ...u, posts: () => posts.filter(p => p.authorId === u.id).map(p => resolvePost(p)) }
  },
  posts: ({ authorId, limit }: { authorId?: string; limit?: number }) => {
    let result = authorId ? posts.filter(p => p.authorId === authorId) : posts
    if (limit !== undefined) result = result.slice(0, limit)
    return result.map(p => resolvePost(p))
  },
  post: ({ id }: { id: string }) => {
    const p = posts.find(p => p.id === id)
    return p ? resolvePost(p) : null
  },
  comments: ({ postId }: { postId?: string }) => {
    const result = postId ? comments.filter(c => c.postId === postId) : comments
    return result.map(c => resolveComment(c))
  },
}

function resolvePost(p: typeof posts[0]) {
  return {
    ...p,
    author: () => {
      const u = users.find(u => u.id === p.authorId)!
      return { ...u, posts: () => posts.filter(pp => pp.authorId === u.id).map(pp => resolvePost(pp)) }
    },
    comments: () => comments.filter(c => c.postId === p.id).map(c => resolveComment(c)),
  }
}

function resolveComment(c: typeof comments[0]) {
  return {
    ...c,
    author: () => {
      const u = users.find(u => u.id === c.authorId)!
      return { ...u, posts: () => posts.filter(p => p.authorId === u.id).map(p => resolvePost(p)) }
    },
    post: () => {
      const p = posts.find(p => p.id === c.postId)!
      return resolvePost(p)
    },
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'POST' && req.url === '/graphql') {
    try {
      const body = JSON.parse(await readBody(req)) as { query: string; variables?: Record<string, unknown> }
      const result = await graphql({ schema, source: body.query, rootValue, variableValues: body.variables })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result))
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ errors: [{ message: String(err) }] }))
    }
  } else {
    res.writeHead(404)
    res.end()
  }
}

export async function start(): Promise<{ url: string; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const server = createServer(handleRequest)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number }
      resolve({
        url: `http://127.0.0.1:${addr.port}/graphql`,
        stop: () => server.close(),
      })
    })
    server.on('error', reject)
  })
}
