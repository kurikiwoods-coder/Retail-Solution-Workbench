import type { KnowledgeCitation, KnowledgeText } from './knowledge-data'

export function Citation({ entry, text }: { entry: KnowledgeCitation; text: KnowledgeText }) {
  return <div className="grid gap-2 text-sm wrap-anywhere">
    <p className="font-medium">{entry.title} · {text.revision} {entry.source_revision} · {entry.locator}</p>
    <blockquote className="whitespace-pre-wrap border-s-2 ps-3">{entry.text}</blockquote>
    <p className="text-muted-foreground">SHA-256 <code>{entry.sha256}</code></p>
  </div>
}
