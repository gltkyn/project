// Read-only, ID-based preparation graph. No keyword or title guesses.
export function unfinishedPrerequisites(book,task) {
  return (task.prerequisiteIds||[]).filter(id=>book.tasks.find(t=>t.id===id)?.status!=='Completed')
}
export function ready(book,task) {
  return !unfinishedPrerequisites(book,task).length
}
export function reaches(book,from,target) {
  const stack=[from],seen=new Set()
  while (stack.length) {
    const id=stack.pop()
    if (id===target) return true
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...(book.tasks.find(t=>t.id===id)?.prerequisiteIds||[]))
  }
  return false
}
