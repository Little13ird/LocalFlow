import type {
  ScanAnalysisResult,
  ScanCategoryStat,
  ScanInsight
} from '../../shared/types'
import { DEFAULT_APP_SETTINGS } from '../../shared/settings'
import { getFileAggregates } from './database/fileRepository'
import { getTaskLargeFileThreshold } from './database/scanTaskRepository'

const categoryDefinitions = [
  {
    key: 'document',
    label: '文档',
    extensions: new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.rtf'])
  },
  {
    key: 'image',
    label: '图片',
    extensions: new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.heic', '.raw', '.psd'])
  },
  {
    key: 'video',
    label: '视频',
    extensions: new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm', '.wmv', '.flv'])
  },
  {
    key: 'audio',
    label: '音频',
    extensions: new Set(['.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg'])
  },
  {
    key: 'archive',
    label: '压缩包',
    extensions: new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.iso'])
  },
  {
    key: 'code',
    label: '代码',
    extensions: new Set(['.js', '.ts', '.vue', '.jsx', '.tsx', '.html', '.css', '.scss', '.json', '.py', '.java', '.go', '.rs'])
  }
] as const

const formatBytes = (value: number) => {
  if (value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  const amount = value / 1024 ** unitIndex
  return `${amount >= 10 || unitIndex === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[unitIndex]}`
}

export function analyzeScan(taskId: string): ScanAnalysisResult {
  const largeFileThresholdBytes = getTaskLargeFileThreshold(taskId)
    ?? DEFAULT_APP_SETTINGS.largeFileThresholdBytes
  const data = getFileAggregates(taskId, largeFileThresholdBytes)
  const categoryMap = new Map<string, { key: string; label: string; count: number; size: number }>()

  for (const extension of data.extensions) {
    const definition = categoryDefinitions.find((item) => item.extensions.has(extension.extension as never))
    const key = definition?.key ?? 'other'
    const label = definition?.label ?? '其他'
    const current = categoryMap.get(key) ?? { key, label, count: 0, size: 0 }
    current.count += extension.count
    current.size += extension.size
    categoryMap.set(key, current)
  }

  const categories: ScanCategoryStat[] = [...categoryMap.values()]
    .sort((left, right) => right.size - left.size)
    .map((category) => ({
      ...category,
      percentage: data.totals.totalSize > 0
        ? Math.round((category.size / data.totals.totalSize) * 100)
        : 0
    }))

  const duplicateFiles = data.duplicates.reduce((total, item) => total + item.count - 1, 0)
  const reclaimableSize = data.duplicates.reduce(
    (total, item) => total + (item.count - 1) * item.size,
    0
  )
  const topCategory = categories[0]
  const insights: ScanInsight[] = []

  if (duplicateFiles > 0) {
    insights.push({
      type: 'duplicate',
      title: '发现疑似重复文件',
      description: '根据文件名与大小识别，可在确认内容后清理多余副本。',
      value: `${duplicateFiles} 个 · ${formatBytes(reclaimableSize)}`
    })
  }
  if (data.largeFiles.count > 0) {
    insights.push({
      type: 'large',
      title: '大文件占用明显',
      description: '这些文件单个超过 100 MB，建议优先确认是否仍需保留。',
      value: `${data.largeFiles.count} 个 · ${formatBytes(data.largeFiles.size)}`
    })
  }
  if (data.staleFiles.count > 0) {
    insights.push({
      type: 'stale',
      title: '存在长期未修改内容',
      description: '超过一年未修改的内容适合归档到低频目录或外部存储。',
      value: `${data.staleFiles.count} 个 · ${formatBytes(data.staleFiles.size)}`
    })
  }
  if (topCategory) {
    insights.push({
      type: 'structure',
      title: `${topCategory.label}是主要空间来源`,
      description: `该类型约占当前目录容量的 ${topCategory.percentage}%，可作为整理入口。`,
      value: formatBytes(topCategory.size)
    })
  }
  if (insights.length === 0) {
    insights.push({
      type: 'healthy',
      title: '目录状态良好',
      description: '没有发现明显的大文件、旧文件或疑似重复内容。',
      value: '无需立即处理'
    })
  }

  const recommendations: string[] = []
  if (duplicateFiles > 0) recommendations.push('核对疑似重复文件，确认后保留一个版本')
  if (data.largeFiles.count > 0) recommendations.push('按体积查看大文件，迁移不常用的视频或安装包')
  if (data.staleFiles.count > 0) recommendations.push('将一年未修改的内容归档，减少活跃目录噪音')
  if (recommendations.length === 0) recommendations.push('保持当前目录结构，定期重新扫描即可')

  const summary = data.totals.totalFiles === 0
    ? '本次扫描没有可分析的文件，可能是目录为空或文件均无法访问。'
    : `已分析 ${data.totals.totalFiles.toLocaleString()} 个文件，共 ${formatBytes(data.totals.totalSize)}。${topCategory ? `${topCategory.label}占用最高，` : ''}${duplicateFiles > 0 ? `预计可从疑似重复内容中释放 ${formatBytes(reclaimableSize)}。` : '当前未发现明显的重复空间。'}`

  return {
    taskId,
    generatedAt: Date.now(),
    summary,
    totalFiles: data.totals.totalFiles,
    totalSize: data.totals.totalSize,
    duplicateFiles,
    reclaimableSize,
    largeFiles: data.largeFiles.count,
    staleFiles: data.staleFiles.count,
    categories,
    insights: insights.slice(0, 4),
    recommendations
  }
}
