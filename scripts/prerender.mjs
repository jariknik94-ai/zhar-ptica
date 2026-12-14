import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const template = await readFile('dist/index.html', 'utf8')
const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'))
const politicsEntry = 'src/pages/Politics/Politics.tsx'
const asyncStyles = {
  '/': ['Services', 'Advantages', 'Reviews', 'Process', 'BeforeAfter'].map(
    (name) => `src/components/${name}/${name}.tsx`,
  ),
  '/price': ['src/pages/PricePage/PricePage.tsx'],
  '/privacy': [politicsEntry],
  '/consent': [politicsEntry],
  '/404': [], // The error page's stylesheet is already in the client entry.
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
const temporaryBuildRoot = join(process.cwd(), 'dist-ssr')
await mkdir(temporaryBuildRoot, { recursive: true })
const temp = await mkdtemp(join(temporaryBuildRoot, 'prerender-'))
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
  for (const path of Object.keys(asyncStyles)) {
    const name = path.slice(1) || 'home'
    const rendered = await renderPage(path)
    const start = rendered.indexOf('<div data-prerendered=""')
    if (start < 0) throw new Error(`Missing prerendered content for ${path}`)
    const head = rendered.slice(0, start)
    const body = rendered.slice(start)
    const titles = head.match(/<title(?=[\s>])/g) ?? []
    const canonicals = head.match(/<link[^>]*\brel="canonical"[^>]*>/g) ?? []
    const href = canonicals[0]?.match(/\bhref="([^"]+)"/)?.[1]
    const robots = [...head.matchAll(/<meta name="robots" content="([^"]+)"/g)]
    const expectedRobots = path === '/privacy' || path === '/404' ? 'noindex,follow' : 'index,follow'
    const validRobots = robots.length === 1 && robots[0][1] === expectedRobots
    const validCanonical = path === '/404'
      ? canonicals.length === 0
      : canonicals.length === 1 && href && new URL(href).pathname === path
    if (titles.length !== 1 || !validCanonical || !validRobots || !/<h1\b/.test(body)) {
      throw new Error(`Expected one title, route-specific metadata and an H1 in ${path}`)
    }
    // The client replaces only the page metadata, not asset hints or styles.
    const managedHead = head.replace(
      /<(title|meta|script)(?=[\s>])|<(link)(?=\s+rel="canonical")/g,
      (_, tag, link) => `<${tag ?? link} data-prerendered-head=""`,
    )
    const page = template
      .replace(/<title\b[^>]*>[^<]*<\/title>/, '')
      .replace(/<meta (?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g, '')
      .replace('</head>', () => `${managedHead}\n${stylesFor(path)}\n${snapshotStyle}\n</head>`)
      .replace(mount, () => `<div id="root">${body}</div>`)
    await writeFile(`dist/_prerender/${name}.html`, page)
    console.log(`Generated HTML: ${path}`)
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
