export function tagField(field,record) {
  const input=field('Tags (comma separated)','text',record?.tags?.join(', '))
  input.required=false
  input.rows=1
  return ()=>input.value.split(',').map(t=>t.trim()).filter(Boolean)
}
