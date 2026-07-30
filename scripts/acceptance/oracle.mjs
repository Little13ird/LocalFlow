import fs from 'node:fs/promises'
import path from 'node:path'

const categoryFor = (extension) => {
  const value = extension.toLowerCase()
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'].includes(value)) return 'image'
  if (['.mp4', '.mov', '.mkv', '.avi', '.webm'].includes(value)) return 'video'
  if (['.pdf', '.doc', '.docx', '.txt', '.md', '.xls', '.xlsx', '.ppt', '.pptx'].includes(value)) return 'document'
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(value)) return 'archive'
  if (['.mp3', '.wav', '.flac', '.aac', '.m4a'].includes(value)) return 'audio'
  return 'other'
}

export async function calculateOracle(rootPath, thresholdBytes = 100 * 1024 * 1024) {
  const queue = [rootPath]
  const files = []
  let directoryCount = 0
  while (queue.length) {
    const directory = queue.shift()
    let entries
    try {
      entries = await fs.readdir(directory, { withFileTypes: true })
    } catch {
      continue
    }
    directoryCount += 1
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) queue.push(fullPath)
      else {
        try {
          const stat = await fs.stat(fullPath)
          files.push({
            name: entry.name,
            path: fullPath,
            size: stat.size,
            type: path.extname(fullPath).toLowerCase(),
            modifyTime: Math.trunc(stat.mtimeMs)
          })
        } catch {}
      }
    }
  }
  const categories = {}
  const directories = {}
  let totalBytes = 0
  for (const file of files) {
    totalBytes += file.size
    const category = categoryFor(file.type)
    categories[category] ??= { fileCount: 0, totalBytes: 0 }
    categories[category].fileCount += 1
    categories[category].totalBytes += file.size
    const relative = path.relative(rootPath, file.path)
    const first = relative.split(path.sep)[0]
    const key = relative.includes(path.sep) ? first : '[root]'
    directories[key] ??= { fileCount: 0, totalBytes: 0 }
    directories[key].fileCount += 1
    directories[key].totalBytes += file.size
  }
  return {
    rootPath,
    fileCount: files.length,
    directoryCount,
    totalBytes,
    categories,
    directories,
    largeFiles: files.filter((file) => file.size >= thresholdBytes).sort((a, b) => b.size - a.size),
    files
  }
}
