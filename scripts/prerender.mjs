import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const template = await readFile('dist/index.html', 'utf8')
const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'))
const asyncStyles = {
  '/': ['Services', 'Advantages', 'Reviews', 'Process', 'BeforeAfter'].map(
    (name) => `src/components/${name}/${name}.tsx`,
  ),
  '/price': ['src/pages/PricePage/PricePage.tsx'],
}

function stylesFor(path) {
  const visited = new Set()
  const css = new Set()
  function visit(key) {
    if (visited.has(key)) return
    visited.add(key)
    const chunk = manifest[key]
    if (!chunk) throw new Error(`Missing Vite manifest entry: ${key}`)
    for (const dep of chunk.imports ?? []) visit(dep)
    for (const style of chunk.css ?? []) css.add(style)
  }
  asyncStyles[path].forEach(visit)
  // Vite already includes the entry stylesheet in index.html.
  return [...css].filter((file) => !template.includes(`href="/${file}"`))
    .map((file) => `<link rel="stylesheet" href="/${file}">`).join('\n')
}

// Framer Motion's entry animations are applied by the client as before.
// While the snapshots are present, their text should be visible without JS.
const snapshotStyle = `<style>
[data-prerendered] { display: contents }
[data-prerendered] [style^="opacity:0;"] { opacity:1!important;transform:none!important;filter:none!important }
</style>`

const mount = '<div id="root"></div>'
if (!template.includes(mount)) throw new Error('Missing React mount in built index.html')

// Keep the server entry outside dist. It is a build tool, not a public asset.
const temp = await mkdtemp(join(process.cwd(), '.prerender-'))
try {
  await build({
    build: {
      ssr: 'src/prerender.tsx',
      outDir: temp,
      copyPublicDir: false,
      emptyOutDir: true,
      rolldownOptions: { output: { entryFileNames: 'render.mjs' } },
    },
  })
  const { renderPage } = await import(pathToFileURL(join(temp, 'render.mjs')).href)
  await mkdir('dist/_prerender', { recursive: true })
  for (const [path, name] of [['/', 'home'], ['/price', 'price']]) {
    const rendered = await renderPage(path)
    const start = rendered.indexOf('<div data-prerendered=""')
    if (start < 0) throw new Error(`Missing prerendered content for ${path}`)
    const head = rendered.slice(0, start)
    const body = rendered.slice(start)
    if (!/<title>/.test(head) || !/<link[^>]*rel="canonical"/.test(head) || !/<h1\b/.test(body)) {
      throw new Error(`Expected title, canonical and H1 in ${path}`)
    }
    // The client replaces only the page metadata, not asset hints or styles.
    const managedHead = head.replace(
      /<(title|meta|script)(?=[\s>])|<(link)(?=\s+rel="canonical")/g,
      (_, tag, link) => `<${tag ?? link} data-prerendered-head=""`,
    )
    const page = template
      .replace(/<title>[^<]*<\/title>/, '')
      .replace(/<meta (?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g, '')
      .replace('</head>', () => `${managedHead}\n${stylesFor(path)}\n${snapshotStyle}\n</head>`)
      .replace(mount, () => `<div id="root">${body}</div>`)
    await writeFile(`dist/_prerender/${name}.html`, page)
    console.log(`Generated HTML: ${path}`)
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
