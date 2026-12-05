import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { customersPath, recordPath, writeRecord, type DirectoryRecord } from './api'
import { ArchiveDialog, ArchiveFilter, ListState, RecordDialog, RecordStatus, TextField, readText, useDirectory } from './directory'
import type { Messages } from './i18n'

export function CustomersPage({ messages }: { messages: Messages }) {
  const { records, status, retry, update } = useDirectory<DirectoryRecord>(customersPath)
  const [showArchived, setShowArchived] = useState(false)
  const customers = records.filter((customer) => showArchived || customer.status === 'ACTIVE')

  function customerForm(customer?: DirectoryRecord) {
    return <RecordDialog
      title={customer ? messages.editCustomer : messages.newCustomer}
      submitLabel={customer ? messages.saveChanges : messages.createCustomer}
      messages={messages}
      trigger={customer ? <Button variant="outline" size="sm">{messages.editCustomer}</Button> : (
        <Button className="primary-action" disabled={status !== 'ready'}><Plus aria-hidden="true" />{messages.newCustomer}</Button>
      )}
      onSubmit={async (data) => {
        const name = readText(data, 'name')
        update(customer
          ? await writeRecord<DirectoryRecord>(recordPath(customersPath, customer.id), 'PATCH', { name, revision: customer.revision })
          : await writeRecord<DirectoryRecord>(customersPath, 'POST', { name }))
      }}
    ><TextField name="name" label={messages.customerName} value={customer?.name} required /></RecordDialog>
  }

  return <>
    <div className="page-heading page-heading--with-action"><h1>{messages.customers}</h1>{customerForm()}</div>
    <section className="surface" aria-label={messages.customers}>
      {status !== 'ready' ? <ListState status={status} retry={retry} messages={messages} /> : <>
        <div className="table-toolbar"><ArchiveFilter enabled={showArchived} onChange={setShowArchived} messages={messages} /></div>
        {customers.length === 0 ? <p className="workspace-state">{messages.noCustomers}</p> : <Table>
          <TableHeader><TableRow>
            <TableHead scope="col">{messages.customerName}</TableHead>
            <TableHead scope="col">{messages.status}</TableHead>
            <TableHead scope="col">{messages.actions}</TableHead>
          </TableRow></TableHeader>
          <TableBody>{customers.map((customer) => <TableRow key={customer.id}>
            <TableCell className="font-medium whitespace-normal">{customer.name}</TableCell>
            <TableCell><RecordStatus record={customer} messages={messages} /></TableCell>
            <TableCell>{customer.status === 'ACTIVE' && <div className="record-actions">
              {customerForm(customer)}
              <ArchiveDialog path={recordPath(customersPath, customer.id)} record={customer} label={messages.archiveCustomer} messages={messages} onArchived={update} />
            </div>}</TableCell>
          </TableRow>)}</TableBody>
        </Table>}
      </>}
    </section>
  </>
}
