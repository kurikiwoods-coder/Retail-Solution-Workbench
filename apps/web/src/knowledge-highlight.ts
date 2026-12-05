const searchTokens = /\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}]\p{M}*)+/gu

function tokens(text: string) {
  return Array.from(text.matchAll(searchTokens), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
    key: match[0].toLowerCase().replace(/\p{Script=Latin}\p{M}*/gu, (letter) => letter.normalize('NFD').replace(/\p{M}/gu, '')),
  }))
}

export function citationMatchRanges(text: string, query: string) {
  const terms = Array.from(query.matchAll(/[\p{L}\p{N}]+/gu), (match) => tokens(match[0]).map(({ key }) => key))
  const words = tokens(text)
  const ranges: { start: number; end: number }[] = []
  for (const [index, word] of words.entries()) {
    const length = Math.max(0, ...terms.map((term) => term.every((key, offset) => words[index + offset]?.key === key) ? term.length : 0))
    if (!length) continue
    const end = words[index + length - 1].end
    const previous = ranges.at(-1)
    if (previous && word.start <= previous.end) previous.end = Math.max(previous.end, end)
    else ranges.push({ start: word.start, end })
  }
  return ranges
}
