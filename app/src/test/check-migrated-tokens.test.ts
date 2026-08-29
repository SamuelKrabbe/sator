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

it('fails on a Heading size prop split across lines', () => {
    const { code, out } = runAgainst('<Heading\n    size={{ base: "xl", md: "2xl" }}\n>x</Heading>')
    expect(code).toBe(1)
    expect(out).toContain('Heading size')
    expect(out).toContain('__token-probe.tsx:2:')
})

it('fails on a responsive radius object mixing a legacy key with a valid one', () => {
    const { code, out } = runAgainst("<Box borderRadius={{ base: 'md', lg: 'surface' }} />")
    expect(code).toBe(1)
    expect(out).toContain('legacy radius')
})

it('fails on fontSize as a css object key', () => {
    const { code, out } = runAgainst('<Box css={{ fontSize: "14px" }} />')
    expect(code).toBe(1)
    expect(out).toContain('raw fontSize')
})

it('fails on a directional rounded prop', () => {
    const { code, out } = runAgainst('<Box roundedTop="md" />')
    expect(code).toBe(1)
    expect(out).toContain('legacy radius')
})

it('does not match a component whose name merely starts with Heading', () => {
    const { code } = runAgainst('<HeadingIcon size="md" />')
    expect(code).toBe(0)
})
