import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { checkWriteReceipt, isProviderWrite } from './api'
import type { Messages } from './i18n'
import { forgetPendingWrite, pendingWrites, subscribeToPendingWrites, type PendingWrite } from './write-operation-storage'

function RecoveryEntry({ operation, messages }: { operation: PendingWrite; messages: Messages }) {
  const [status, setStatus] = useState<'committed' | 'pending' | 'absent' | 'unavailable'>()
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    try {
      const receipt = await checkWriteReceipt(operation.id)
      setStatus(receipt?.state ?? 'absent')
    } catch {
      setStatus('unavailable')
    } finally {
      setChecking(false)
    }
  }

  const statusText = {
    committed: messages.writeRecoveryCommitted,
    pending: messages.writeRecoveryPending,
    absent: isProviderWrite(operation.path, operation.method) ? messages.writeRecoveryProviderMissing : messages.writeRecoveryMissing,
    unavailable: messages.writeRecoveryUnavailable,
  }

  return <li className="grid gap-2 border-t py-2">
    <code className="break-all text-xs">{operation.method} {operation.path} · {operation.id}</code>
    {status && <p role="status" className="text-sm">{statusText[status]}</p>}
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" disabled={checking} onClick={() => void check()}>{messages.writeRecoveryCheck}</Button>
      {status === 'committed' && <>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>{messages.writeRecoveryRefresh}</Button>
        <Button variant="outline" size="sm" onClick={() => {
          try {
            forgetPendingWrite(operation.id)
          } catch {
            setStatus('unavailable')
          }
        }}>{messages.writeRecoveryAcknowledge}</Button>
      </>}
    </div>
  </li>
}

export function WriteRecoveryNotice({ messages }: { messages: Messages }) {
  const [operations, setOperations] = useState<PendingWrite[]>([])
  const [storageAvailable, setStorageAvailable] = useState(true)
  useEffect(() => {
    const refresh = () => {
      try {
        setOperations(pendingWrites())
        setStorageAvailable(true)
      } catch {
        setStorageAvailable(false)
      }
    }
    const unsubscribe = subscribeToPendingWrites(refresh)
    refresh()
    return unsubscribe
  }, [])
  if (!storageAvailable) return <p role="alert" className="surface p-4">{messages.recordWriteStorageFailed}</p>
  if (!operations.length) return null
  return <section className="surface p-4" aria-label={messages.writeRecoveryTitle}>
    <h2 className="text-base font-semibold">{messages.writeRecoveryTitle}</h2>
    <ul className="mt-2 grid gap-2">{operations.map((operation) =>
      <RecoveryEntry key={operation.id} operation={operation} messages={messages} />)}
    </ul>
  </section>
}
