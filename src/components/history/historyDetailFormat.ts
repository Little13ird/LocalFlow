export const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** index
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[index]}`
}

export const formatDateTime = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return '—'
  const date = new Date(value)
  const parts = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')} 年 ${get('month')} 月 ${get('day')} 日 ${get('hour')}:${get('minute')}`
}

export const formatDuration = (durationMs: number) => {
  const seconds = Math.max(0, Math.round(durationMs / 1000))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export const formatFileType = (extension: string) => {
  const normalized = extension.toLowerCase()
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.psd'].includes(normalized)) return '图片 / 设计文件'
  if (['.mp4', '.mov', '.mkv', '.avi', '.webm'].includes(normalized)) return '视频'
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(normalized)) return '压缩文件'
  if (['.db', '.sqlite', '.sqlite3'].includes(normalized)) return '数据库'
  if (['.pdf', '.doc', '.docx', '.txt', '.md'].includes(normalized)) return '文档'
  return normalized ? `${normalized.slice(1).toUpperCase()} 文件` : '文件'
}
