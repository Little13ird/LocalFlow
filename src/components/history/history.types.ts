import type { ScanHistoryRecord, ScanHistoryStatus } from '../../../shared/types'

export type HistoryLoadStatus = 'loading' | 'ready' | 'error'

export type HistorySortMode = 'newest' | 'oldest' | 'largest'

export type HistoryStatusFilter = 'all' | ScanHistoryStatus

export type HistoryRecord = ScanHistoryRecord
