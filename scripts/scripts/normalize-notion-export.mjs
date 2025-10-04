// scripts/normalize-notion-export.mjs
// Convierte export Notion → content/es|en/*.md + media/*
// - Inyecta front-matter (title, lang, tags, created, permalink)
// - Mueve imágenes a /media y reescribe rutas
// - Separa por idioma (heurística + propiedad 'idioma' si viene en CSV)
//
// Variables de entorno (el entrypoint las define):
//   SRC, DST_ES, DST_EN, MEDIA

import fs from 'node:fs/promises'
import path from 'node:path'

const SRC = process.env.SRC || path.resolve('tmp/notion-export')
const DST_ES = process.env.DST_ES || path.resolve('content/es')
const DST_EN = process.env.DST_EN || path.resolve('content/en')
const MEDIA = process.env.MEDIA || path.resolve('media')

const ensure = async p => fs.mkdir(p, { recursive: true })

const slugify = s => s.toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

const guessLang = (title, props) => {
  const raw = (props['idioma'] || props['Idioma'] || '').toString().toLowerCase()
  if (raw.includes('english') || raw === 'en') return 'en'
  if (raw.includes('español') || raw === 'es') return 'es'
  // Heurística por caracteres
  return /[áéíóúñ¿¡]/i.test(title) ? 'es' : 'en'
}

const readCsvIndex = async () => {
  // Indexa CSVs para mapear Título -> Propiedades
  const idx = {}
  const files = await fs.readdir(SRC)
  for (const f of files) {
    if (!f.endsWith('.csv')) continue
    const csv = await fs.readFile(path.join(SRC, f), 'utf8')
    const lines = csv.split(/\r?\n/).filter(Boolean)
    if (!lines.length) continue
    const header = lines[0]
    const cols = header.match(/("([^"]|"")*"|[^,]+)/g)?.map(c => c.replace(/^"|"$/g,'').replace(/""/g,'"')) ?? []
    for (const line of lines.slice(1)) {
      const cells = line.match(/("([^"]|"")*"|[^,]+)/g)?.map(c => c.replace(/^"|"$/g,'').replace(/""/g,'"')) ?? []
      const obj = Object.fromEntries(cols.map((k,i)=>[k, cells[i] ?? '']))
      const name = obj['Name'] || obj['Nombre / Name'] || obj['Nombre'] || obj['Título'] || ''
      if (!name) continue
      idx[name.trim()] = obj
    }
  }
  return idx
}

const rewriteImageLinks = (md, moveMap) =>
  md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, p) => {
    const base = decodeURIComponent(path.basename(p))
    const out = moveMap.get(base) || p
    return `![${alt}](${out})`
  })

const fm = ({title, lang, slug, props, tags}) => `---\ntitle: "${title.replace(/"/g,'\\"')}"\nlang: ${lang}\npublish: true\ncreated: ${props['Created']||props['Created Date']||props['Fecha de creación']||''}\ntags: ${JSON.stringify(tags)}\npermalink: /${lang}/${slug}/\n---\n\n`

const main = async () => {
  await ensure(DST_ES); await ensure(DST_EN); await ensure(MEDIA)
  const csvIdx = await readCsvIndex()

  const processMd = async (mdPath) => {
    let md = await fs.readFile(mdPath, 'utf8')
    const h1 = md.match(/^#\s+(.+)$/m)?.[1]?.trim()
    const title = h1 || path.basename(mdPath, '.md')
    const props = csvIdx[title] || {}

    const tagsRaw = (props['Tags']||props['Tag']||props['Etiquetas']||'')
      .toString().split(',').map(t=>t.trim()).filter(Boolean)

    const lang = guessLang(title, props)
    const slug = slugify(title)

    // Mover imágenes hermanas: "<archivo>.assets/*"
    const moveMap = new Map()
    const assetsDir = path.join(path.dirname(mdPath), `${path.basename(mdPath, '.md')}.assets`)
    try {
      const imgs = await fs.readdir(assetsDir)
      for (const img of imgs) {
        const src = path.join(assetsDir, img)
        const destName = `${slug}-${img}`
        await fs.copyFile(src, path.join(MEDIA, destName))
        moveMap.set(img, path.posix.join('../../media', destName))
      }
    } catch {}

    md = rewriteImageLinks(md, moveMap)

    // Inyectar front-matter
    const out = fm({title, lang, slug, props, tags: tagsRaw}) + md
    const dstDir = lang === 'en' ? DST_EN : DST_ES
    await fs.writeFile(path.join(dstDir, `${slug}.md`), out, 'utf8')
  }

  const walk = async dir => {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const e of entries) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) await walk(p)
      else if (e.isFile() && e.name.endsWith('.md')) await processMd(p)
    }
  }

  await walk(SRC)
  console.log('Normalización completada.')
}

main().catch(err => { console.error(err); process.exit(1) })
