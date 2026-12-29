import { formatDate } from '../../shared/format'

/** Her paper's own sentences, one on each line. Only the line breaks, the date style and the signature change. */
export function points(text: string): string[] {
  return text
    .replace(/^[A-Z][a-z]+ by: .*$/gm, '')
    .replace(/\b\d{4}-\d\d-\d\d\b/g, formatDate)
    .split('•')
    .flatMap((part) => part.replace(/\s+/g, ' ').trim().split(/(?<=[a-z0-9]{3}\.) (?=[A-Z])/))
    .filter(Boolean)
}
