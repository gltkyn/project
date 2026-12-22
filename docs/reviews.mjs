import {find} from './model.mjs'

// Store the action numbers only. Recalculate suggestions against current
// availability when opened, using the original entry date for relative words.
export function rememberReview(entry,analysis) {
  if (analysis?.question) entry.question=analysis.question
  if (analysis?.drafts.length && !analysis.automatic)
    entry.reviewParts=analysis.drafts.map(d=>d.part)
}
export function resolveReview(entry,part) {
  if (part==null) {
    delete entry.reviewParts
    delete entry.question
  } else if (entry.reviewParts) {
    entry.reviewParts=entry.reviewParts.filter(i=>i!==part)
    if (!entry.reviewParts.length) delete entry.reviewParts
  }
}
export function dismiss(book,{entryId,part}) {
  const entry=find(book,'entries',entryId)
  if (part!=null && !entry.reviewParts?.includes(part))
    throw Error('This action has already been reviewed.')
  resolveReview(entry,part)
}
