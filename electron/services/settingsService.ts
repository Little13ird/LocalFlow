import { app } from 'electron'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  DEFAULT_APP_SETTINGS,
  LARGE_FILE_THRESHOLD_OPTIONS,
  type AppSettings
} from '../../shared/settings'

type SettingsDocument = Record<string, unknown>

let cachedSettings: AppSettings = { ...DEFAULT_APP_SETTINGS }
let cachedDocument: SettingsDocument = {}
let initialized = false
let writeQueue: Promise<unknown> = Promise.resolve()
let pathLogged = false

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json')
const isDevelopment = () => !app.isPackaged

const logSettingsPath = () => {
  if (!isDevelopment() || pathLogged) return
  pathLogged = true
  console.info('[Settings:Service] file path:', settingsPath())
}

const isObject = (value: unknown): value is SettingsDocument => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

const sanitizeSettings = (value: unknown): AppSettings => {
  const source = isObject(value) ? value : {}
  const largeFileThresholdBytes = typeof source.largeFileThresholdBytes === 'number'
    && Number.isFinite(source.largeFileThresholdBytes)
    && LARGE_FILE_THRESHOLD_OPTIONS.includes(source.largeFileThresholdBytes as never)
    ? source.largeFileThresholdBytes
    : DEFAULT_APP_SETTINGS.largeFileThresholdBytes
  const historyLimit = source.historyLimit === 5 || source.historyLimit === 10 || source.historyLimit === 20
    ? source.historyLimit
    : DEFAULT_APP_SETTINGS.historyLimit
  const reduceMotion = typeof source.reduceMotion === 'boolean'
    ? source.reduceMotion
    : DEFAULT_APP_SETTINGS.reduceMotion

  return { largeFileThresholdBytes, historyLimit, reduceMotion }
}

const validatePatch = (patch: Partial<AppSettings>) => {
  if (!isObject(patch)) throw new TypeError('设置参数无效')
  const keys = Object.keys(patch)
  const supportedKeys = new Set<keyof AppSettings>([
    'largeFileThresholdBytes',
    'historyLimit',
    'reduceMotion'
  ])
  if (keys.some((key) => !supportedKeys.has(key as keyof AppSettings))) {
    throw new TypeError('包含不支持的设置字段')
  }
  if ('largeFileThresholdBytes' in patch
    && !LARGE_FILE_THRESHOLD_OPTIONS.includes(patch.largeFileThresholdBytes as never)) {
    throw new TypeError('大文件判断标准无效')
  }
  if ('historyLimit' in patch
    && patch.historyLimit !== 5 && patch.historyLimit !== 10 && patch.historyLimit !== 20) {
    throw new TypeError('历史记录保留数量无效')
  }
  if ('reduceMotion' in patch && typeof patch.reduceMotion !== 'boolean') {
    throw new TypeError('减少动态效果设置无效')
  }
}

const writeDocument = async (document: SettingsDocument) => {
  const destination = settingsPath()
  const temporary = `${destination}.tmp`
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs.writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, 'utf8')
  await fs.rename(temporary, destination)
}

export async function initializeSettings() {
  if (initialized) return cachedSettings
  logSettingsPath()
  try {
    const content = await fs.readFile(settingsPath(), 'utf8')
    const parsed: unknown = JSON.parse(content)
    cachedDocument = isObject(parsed) ? parsed : {}
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    cachedDocument = {}
  }
  cachedSettings = sanitizeSettings(cachedDocument)
  initialized = true
  return { ...cachedSettings }
}

export async function getSettings() {
  await initializeSettings()
  return { ...cachedSettings }
}

export function getCurrentSettings() {
  return { ...cachedSettings }
}

export function updateSettings(patch: Partial<AppSettings>) {
  validatePatch(patch)
  const operation = writeQueue.then(async () => {
    await initializeSettings()
    const next = sanitizeSettings({ ...cachedSettings, ...patch })
    const document = { ...cachedDocument, ...next }
    await writeDocument(document)
    cachedDocument = document
    cachedSettings = next
    if (isDevelopment()) console.info('[Settings:Service] saved')
    return { ...next }
  })
  writeQueue = operation.catch(() => undefined)
  return operation
}

export function resetSettings() {
  const operation = writeQueue.then(async () => {
    await initializeSettings()
    const next = { ...DEFAULT_APP_SETTINGS }
    const document = { ...cachedDocument, ...next }
    await writeDocument(document)
    cachedDocument = document
    cachedSettings = next
    if (isDevelopment()) console.info('[Settings:Service] saved')
    return { ...next }
  })
  writeQueue = operation.catch(() => undefined)
  return operation
}
