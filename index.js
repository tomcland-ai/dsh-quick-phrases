/**
 * 快捷短语 —— 宿主半区。
 *
 * 职责：
 *   1. 持有短语列表（$DSH_HOME/quick-phrases/phrases.json），首次使用时写入示例；
 *   2. 用 ctx.webServer 注册 /quick-phrases 路由，给浏览器半区读、存列表。
 *
 * 按钮、面板、追加草稿全在浏览器半区（client.js）。
 * 本文件不 import 任何 @deepseek-ai/* 包，只用 Node 内置模块，避免宿主侧解析失败。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'quick-phrases'

const ROUTE_PATH = '/quick-phrases'
const VERSION = '0.1.0'
const MAX_ITEMS = 20
const MAX_TEXT_LENGTH = 500
const BODY_LIMIT = 64 * 1024

const SEED_ITEMS = [
  { text: '理解并复述一下我上面说的意思，不要做其他多余的操作' },
  { text: '重新输出一下逻辑结构，，不要直接执行' },
  { text: '让我来执行命令，然后反馈结果给你' },
  { text: '不要做其他多余的操作' },
]

function makeLogger(ctx) {
  try {
    const logger = typeof ctx.logger === 'function' ? ctx.logger('quick-phrases') : undefined
    if (logger && typeof logger.info === 'function') return logger
  } catch {
    /* 日志能力不该影响插件 */
  }
  return console
}

/** 短语文件位置：$DSH_HOME/quick-phrases/phrases.json。 */
function storeFile() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(home, 'quick-phrases', 'phrases.json')
}

function newId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** 规范化列表：去空、去重、截断，最多 MAX_ITEMS 条。 */
function normalize(raw) {
  const list = raw && Array.isArray(raw.items) ? raw.items : []
  const items = []
  const seen = new Set()
  for (const entry of list) {
    if (items.length >= MAX_ITEMS) break
    const text = entry && typeof entry === 'object' && typeof entry.text === 'string'
      ? entry.text.trim()
      : ''
    if (text === '' || seen.has(text)) continue
    seen.add(text)
    const id = entry && typeof entry.id === 'string' && entry.id.trim() !== ''
      ? entry.id.trim().slice(0, 80)
      : newId()
    items.push({ id, text: text.slice(0, MAX_TEXT_LENGTH) })
  }
  return { version: 1, items }
}

/** 落盘：先写临时文件再改名，避免读到半个文件。 */
let tmpSeq = 0
function writeStore(value) {
  const file = storeFile()
  mkdirSync(dirname(file), { recursive: true })
  tmpSeq += 1
  const tmp = `${file}.${process.pid}.${tmpSeq}.tmp`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  renameSync(tmp, file)
  return file
}

/** 读列表：文件不存在或损坏时用示例重建（并落盘）。 */
function readStore(log, options) {
  const create = !options || options.create !== false
  let parsed = null
  try {
    parsed = JSON.parse(readFileSync(storeFile(), 'utf8'))
  } catch (error) {
    const code = error && typeof error === 'object' ? error.code : undefined
    if (code !== 'ENOENT') {
      log.warn?.(
        '[quick-phrases] 读短语文件失败，改用示例：',
        error instanceof Error ? error.message : String(error),
      )
    }
  }
  if (parsed !== null) return normalize(parsed)
  const rebuilt = normalize({ items: SEED_ITEMS })
  if (!create) return { version: 1, items: [] }
  try {
    writeStore(rebuilt)
  } catch (error) {
    log.warn?.(
      '[quick-phrases] 示例短语落盘失败（不影响本次使用）：',
      error instanceof Error ? error.message : String(error),
    )
  }
  return rebuilt
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function apply(ctx) {
  const log = makeLogger(ctx)

  async function handleRequest(req, res) {
    let url
    try {
      url = new URL(req.url ?? '/', 'http://localhost')
    } catch {
      sendJson(res, 400, { ok: false, error: 'bad-url' })
      return
    }
    const pathname = url.pathname

    if (pathname !== ROUTE_PATH && pathname !== `${ROUTE_PATH}/`) {
      sendJson(res, 404, { ok: false, error: 'not-found', path: pathname })
      return
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      sendJson(res, 200, { ok: true, value: readStore(log, { create: true }) })
      return
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
      return
    }

    let payload
    try {
      const text = await readBody(req)
      payload = text === '' ? {} : JSON.parse(text)
    } catch (error) {
      sendJson(res, 400, {
        ok: false,
        error: 'bad-body',
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }

    const normalized = normalize(payload)
    const rawCount = payload && Array.isArray(payload.items) ? payload.items.length : 0
    if (rawCount > MAX_ITEMS) {
      sendJson(res, 400, { ok: false, error: 'too-many', message: `最多 ${MAX_ITEMS} 条` })
      return
    }
    try {
      writeStore(normalized)
    } catch (error) {
      sendJson(res, 500, {
        ok: false,
        error: 'write-failed',
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }
    sendJson(res, 200, { ok: true, value: normalized })
  }

  // webServer 是可选的：没有它，插件本身照常加载，只是面板拿不到数据。
  ctx.inject(['webServer'], (scoped) => {
    scoped.effect(
      () => scoped.webServer.register({
        kind: 'prefix',
        path: ROUTE_PATH,
        handler: (req, res) => handleRequest(req, res).catch((error) => {
          log.warn?.(
            '[quick-phrases] 请求处理失败：',
            error instanceof Error ? error.message : String(error),
          )
          try {
            sendJson(res, 500, { ok: false, error: 'internal' })
          } catch {
            /* 响应可能已经发出 */
          }
        }),
      }),
      'quick-phrases.route',
    )
  })

  log.info?.(`[quick-phrases] 短语文件：${storeFile()}`)
}

export const VERSION_INFO = VERSION
