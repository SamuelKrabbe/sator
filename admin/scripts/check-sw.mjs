#!/usr/bin/env node
// src/lib/pwa.ts registers /sw.js as a classic script, so the built worker must
// parse as one. Rollup's `es` output happens to emit no import/export today
// because Workbox is bundled — a top-level import in sw.ts would break
// registration silently, on devices only. Runs against dist/ after a build.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const swPath = path.join(appRoot, 'dist', 'sw.js')

let sw
try {
    sw = readFileSync(swPath, 'utf8')
} catch {
    console.error(`✖ ${path.relative(appRoot, swPath)} not found — run \`npm run build\` first.`)
    process.exit(1)
}

const offenders = sw.split('\n').flatMap((line, i) => {
    const match = /(?:^|[;}])\s*(import\s|export\s|import\{|export\{)/.exec(line)
    return match ? [`  line ${i + 1}: …${line.slice(Math.max(0, match.index), match.index + 60)}…`] : []
})

if (offenders.length > 0) {
    console.error('✖ dist/sw.js contains module syntax, so it can no longer register as a classic script.')
    console.error('  Either drop the top-level import from src/sw.ts, or set rollupFormat to "iife"')
    console.error("  and add { type: 'module' } to the register() call in src/lib/pwa.ts.")
    for (const offender of offenders) console.error(offender)
    process.exit(1)
}

if (!sw.includes('SKIP_WAITING')) {
    console.error('✖ dist/sw.js has no SKIP_WAITING handler — the update prompt cannot activate a worker.')
    process.exit(1)
}

console.log('✔ dist/sw.js is a classic script and handles SKIP_WAITING')
