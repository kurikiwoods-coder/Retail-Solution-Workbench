import { Fragment } from 'react'
import type { KnowledgeCitation, KnowledgeText } from './knowledge-data'
import { citationMatchRanges } from './knowledge-highlight'

function HighlightedCitation({ value, query }: { value: string; query: string }) {
  const ranges = citationMatchRanges(value, query)
  return <>{ranges.map(({ start, end }, index) => <Fragment key={start}>
    {value.slice(ranges[index - 1]?.end ?? 0, start)}<mark>{value.slice(start, end)}</mark>
  </Fragment>)}{value.slice(ranges.at(-1)?.end ?? 0)}</>
}

export function Citation({ entry, text, query }: { entry: KnowledgeCitation; text: KnowledgeText; query?: string }) {
  return <div className="grid gap-2 text-sm wrap-anywhere">
    <p className="font-medium">{entry.title} · {text.revision} {entry.source_revision} · {entry.locator}</p>
    <blockquote className="whitespace-pre-wrap border-s-2 ps-3">{query ? <HighlightedCitation value={entry.text} query={query} /> : entry.text}</blockquote>
    <p className="text-muted-foreground">SHA-256 <code>{entry.sha256}</code></p>
  </div>
}
