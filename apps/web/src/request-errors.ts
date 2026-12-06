import { ApiError } from './api'

export type ReadErrorKey = 'requestTimedOut' | 'requestCancelled' | 'requestNetworkFailed' | 'requestServiceUnavailable' | 'recordLoadFailed'

export function readErrorKey(error: unknown): ReadErrorKey {
  if (!(error instanceof ApiError)) return 'recordLoadFailed'
  switch (error.kind) {
    case 'timeout': return 'requestTimedOut'
    case 'cancelled': return 'requestCancelled'
    case 'network': return 'requestNetworkFailed'
    case 'server': return 'requestServiceUnavailable'
    default: return 'recordLoadFailed'
  }
}

export type WriteErrorKey =
  | 'recordConflict'
  | 'recordInvalid'
  | 'recordUnavailable'
  | 'recordWriteUncertain'
  | 'recordWritePending'
  | 'recordWriteCancelled'
  | 'recordWriteStorageFailed'
  | 'recordSaveFailed'

export function writeErrorKey(error: unknown): WriteErrorKey {
  if (!(error instanceof ApiError)) return 'recordSaveFailed'
  if (error.writeOutcomeUnknown) return 'recordWriteUncertain'
  if (error.kind === 'write-pending') return 'recordWritePending'
  if (error.kind === 'write-storage') return 'recordWriteStorageFailed'
  if (error.kind === 'cancelled') return 'recordWriteCancelled'
  if (error.status === 409) return 'recordConflict'
  if (error.status === 422) return 'recordInvalid'
  if (error.status === 404) return 'recordUnavailable'
  return 'recordSaveFailed'
}
