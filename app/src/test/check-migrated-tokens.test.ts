import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, it, afterEach } from 'vitest'

const appRoot = path.resolve(__dirname, '../..')
const script = path.join(appRoot, 'scripts/check-migrated-tokens.mjs')
const allowlist = path.join(appRoot, 'scripts/migrated-files.json')
const probeRel = 'scripts/__token-probe.tsx'
const probeAbs = path.join(appRoot, probeRel)

afterEach(() => {
    rmSync(probeAbs, { force: true })
})

function runAgainst(source: string) {
    const saved = readFileSync(allowlist, 'utf8')
    writeFileSync(probeAbs, source)
    writeFileSync(allowlist, JSON.stringify([probeRel]))
    try {
        execFileSync('node', [script], { encoding: 'utf8' })
        return { code: 0, out: '' }
    } catch (e) {
        const err = e as { status: number; stderr: string }
        return { code: err.status, out: err.stderr }
    } finally {
        writeFileSync(allowlist, saved)
    }
}

it('fails on a legacy Chakra radius key in a migrated file', () => {
    const { code, out } = runAgainst('<Box borderRadius="2xl" />')
    expect(code).toBe(1)
    expect(out).toContain('legacy radius')
})

it('fails on a raw fontSize in a migrated file', () => {
    const { code, out } = runAgainst('<Text fontSize="sm" />')
    expect(code).toBe(1)
    expect(out).toContain('raw fontSize')
})

it('fails on a raw px radius', () => {
    const { code, out } = runAgainst('<Box borderRadius="16px" />')
    expect(code).toBe(1)
    expect(out).toContain('raw px radius')
})

it('fails on a Heading size prop', () => {
    const { code, out } = runAgainst('<Heading size="md">x</Heading>')
    expect(code).toBe(1)
    expect(out).toContain('Heading size')
})

it('passes on control/surface radii and textStyle roles', () => {
    const { code } = runAgainst('<Box borderRadius="surface"><Heading textStyle="pageTitle" /><Text textStyle="bodySm" /></Box>')
    expect(code).toBe(0)
})
