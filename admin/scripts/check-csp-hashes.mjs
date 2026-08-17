#!/usr/bin/env node
// The CSP in vercel.json pins the built index.html's inline boot script by hash.
// Editing that script without recomputing the hash white-screens the SPA on the
// next deploy, so this runs against dist/ after a build.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const distIndex = path.join(appRoot, 'dist', 'index.html')

let html
try {
    html = readFileSync(distIndex, 'utf8')
} catch {
    console.error(`✖ ${path.relative(appRoot, distIndex)} not found — run \`npm run build\` first.`)
    process.exit(1)
}

const vercel = JSON.parse(readFileSync(path.join(appRoot, 'vercel.json'), 'utf8'))
const header = vercel.headers
    ?.flatMap((entry) => entry.headers ?? [])
    .find((h) => h.key.toLowerCase() === 'content-security-policy')

if (!header) {
    console.error('✖ vercel.json has no Content-Security-Policy header.')
    process.exit(1)
}

const scriptSrc = header.value.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src'))
if (!scriptSrc) {
    console.error("✖ the CSP has no script-src directive, so nothing pins the boot script.")
    process.exit(1)
}

const pinned = new Set([...scriptSrc.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map((m) => m[1]))
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])

if (inline.length === 0) {
    console.error('✖ no inline script in the built index.html — the pinned hash is now dead weight.')
    process.exit(1)
}

const missing = inline
    .map((body) => `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`)
    .filter((hash) => !pinned.has(hash))

if (missing.length > 0) {
    console.error('✖ inline script(s) in dist/index.html are not allowed by the CSP in vercel.json.')
    console.error('  Replace the script-src hash with:')
    for (const hash of missing) console.error(`    '${hash}'`)
    process.exit(1)
}

console.log(`✔ CSP script-src pins all ${inline.length} inline script(s) in dist/index.html`)
