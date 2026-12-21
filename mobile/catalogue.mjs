import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {contracts} from './contracts.mjs'
import {functions} from '../docs/functions.mjs'
import {events,workflows} from '../docs/protocols.mjs'
import {lists,sharedFields} from '../docs/lists.mjs'

// Use the Node distribution's bundled parser in a build-only process.
// Prefer a locally installed Acorn if available. No parser ships to phones.
function parser() {
  const require=createRequire(import.meta.url)
  try { return require('acorn') } catch {
    if (process.execArgv.includes('--expose-internals'))
      return require('internal/deps/acorn/acorn/dist/acorn')
    execFileSync(process.execPath,['--expose-internals',...process.argv.slice(1)],{stdio:'inherit'})
    process.exit(0)
  }
}
const {parse}=parser()
const out=[], line=s=>out.push(s), ops=functions()
assert.deepEqual(Object.keys(ops).sort(),Object.keys(contracts).sort())
line('# Mobile Library\n')
line('Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.\n')
line('## Lists\n')
line('All records share '+sharedFields.join(', ')+'. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.\n')
line('| Module | List | Additional fields | References |\n|---|---|---|---|')
for (const [name,spec] of Object.entries(lists))
  line('| '+[spec.module,name,spec.fields.join(', ')||'—',Object.entries(spec.links).map(([k,v])=>k+' → '+v).join(', ')||'—'].join(' | ')+' |')
line('\n## Operations\n')
line('[Function registry](../docs/functions.mjs) and [contracts](contracts.mjs)\n')
line('| Function | Returns | Effect |\n|---|---|---|')
for (const [name,[args,result,effect]] of Object.entries(contracts)) {
  const inputs=args?args.split(' '):[]
  assert.equal(ops[name].arity,inputs.length,name)
  assert.equal(typeof ops[name].run,'function',name)
  line('| `'+name+'('+inputs.join(', ')+')` | '+result+' | '+effect+' |')
}
line('\n## Events and protocols\n')
line('[Ordered steps and argument bindings](../docs/protocols.mjs). A question mark marks a conditional step.\n')
line('| Event | Workflow | Ordered calls | Result |\n|---|---|---|---|')
for (const [name,w] of Object.entries(workflows)) {
  const routes=Object.keys(events).filter(k=>events[k]===name)
  line('| '+[routes.join(', ')||'nested',name,w.steps.map(s=>(s.op||s.call)+(s.when||s.unless?'?':'')).join(' → '),w.result?.ref||'void'].join(' | ')+' |')
}
line('\n## Source directory\n')
line('Named JavaScript functions and assigned function expressions in the mobile runtime, including private helpers. Links point to their definitions. Anonymous callbacks stay with their caller.\n')
const dir=new URL('../docs/',import.meta.url)
for (const file of readdirSync(dir).sort()) {
  const link='../docs/'+file
  if (!/\.m?js$/.test(file)) {line('- ['+file+']('+link+')');continue}
  const src=readFileSync(new URL(file,dir),'utf8')
  const tree=parse(src,{ecmaVersion:'latest',sourceType:'module',locations:true})
  const names=[]
  function walk(n) {
    if (!n || typeof n!=='object') return
    const fn=n.type==='FunctionDeclaration'?n:n.type==='VariableDeclarator'?n.init:n.type==='Property'?n.value:null
    if (['ArrowFunctionExpression','FunctionExpression','FunctionDeclaration'].includes(fn?.type)) {
      const name=n.id?.name??n.key?.name??fn.id?.name
      const args=fn.params.map(a=>src.slice(a.start,a.end)).join(', ')
      if (name) names.push('[`'+name+'('+args+')`]('+link+'#L'+fn.loc.start.line+')')
    }
    for (const [key,child] of Object.entries(n)) if (key!=='loc') walk(child)
  }
  walk(tree)
  const deps=tree.body.filter(n=>n.source).map(n=>n.source.value.slice(2))
  line('- ['+file+']('+link+')'+(deps.length?' imports '+deps.join(', '):''))
  if (names.length) line('  - '+names.join(' · '))
}
line("\n## Offline tokenizer\n")
line("[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.")
const target=new URL('CATALOGUE.md',import.meta.url), content=out.join('\n')+'\n'
if (process.argv.includes('--check')) {
  if (readFileSync(target,'utf8')!==content) throw Error('Run node mobile/catalogue.mjs to refresh the catalogue.')
} else writeFileSync(target,content)
