import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cards } from '../scripts/cards.mjs'
import { refresh } from '../scripts/refresh-catalog.mjs'

const names = Object.keys(cards)
const example = '@example/new-lib'
const start = new Date('2026-03-01T22:00:00Z')
const readme = `# Profile
<!-- package-stats:start -->
<!-- package-stats:end -->
Personal intro
<!-- featured-tools:start -->
<!-- featured-tools:end -->
Games and Play Now
`

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'profile-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = pathToFileURL(dir + '/')
  const read = path => readFile(new URL(path, root), 'utf8')
  const write = (path, data) => writeFile(new URL(path, root), data)
  await write('README.md', readme)
  await write('PACKAGES.md', '')
  const state = { titles: [...names], downloads: 10, result: 'success', version: '1.0.0', now: start }
  const reply = (value, status = 200) => Response.json(value, { status })
  const request = async (url, { headers, redirect }) => {
    const { hostname, pathname, searchParams } = new URL(url)
    assert.equal(redirect, 'error')
    if (hostname !== 'api.github.com') assert.equal(headers.Authorization, undefined)
    if (hostname === 'registry.npmjs.org') {
      if (pathname === '/-/v1/search') {
        assert.equal(searchParams.get('text'), 'maintainer:alexgf')
        const from = Number(searchParams.get('from'))
        const objects = state.titles.slice(from, from + 4).map(name => ({ package: { name } }))
        return reply({ objects, total: state.titles.length })
      }
      const name = decodeURIComponent(pathname.split('/')[1])
      if (state.missing === name) return reply({}, 404)
      const repo = name === example ? 'utilities' : name
      return reply({
        name, version: state.version, description: 'Read <tags> & strings.',
        license: 'ISC', maintainers: [{ name: name === 'stranger' ? 'someone-else' : 'alexgf' }],
        repository: { url: `git+https://github.com/${name === 'different-owner' ? 'other' : 'D2ubleAA'}/${repo}.git` }
      })
    }
    if (hostname === 'api.npmjs.org') {
      if (state.offline) return reply({}, 503)
      if (decodeURIComponent(pathname).endsWith('/' + example)) return reply({}, 404)
      return reply({ downloads: state.downloads, start: '2026-01-30', end: '2026-02-28' })
    }
    assert.equal(hostname, 'api.github.com')
    if (pathname.startsWith('/users/')) {
      assert.equal(headers.Authorization, 'Bearer fixture')
      return reply([...names, 'utilities', 'fork', 'hidden', 'stranger', 'different-owner', 'stroop-game'].map(name => ({
        name, owner: { login: 'D2ubleAA' }, private: name === 'hidden', fork: name === 'fork',
        default_branch: name === 'utilities' ? 'stable' : 'main'
      })))
    }
    if (headers.Authorization && state.publicOnly) return reply({}, 403)
    if (pathname.endsWith('/actions/workflows')) {
      return reply({ workflows: [{ state: 'active', path: '.github/workflows/ci.yaml' }] })
    }
    assert.equal(searchParams.get('status'), 'completed')
    const branch = pathname.includes('/utilities/') ? 'stable' : 'main'
    assert.equal(searchParams.get('branch'), branch)
    if (branch === 'stable') assert.ok(pathname.endsWith('/ci.yaml/runs'))
    return reply({ workflow_runs: [{ id: 12345, head_branch: branch, conclusion: state.result }] })
  }
  async function snapshot() {
    const files = ['README.md', 'PACKAGES.md', ...await readdir(new URL('assets/catalog/', root)).then(files => files.sort().map(f => 'assets/catalog/' + f))]
    return Promise.all(files.map(read))
  }
  return { state, read, write, snapshot, run: () => refresh(root, { request, now: state.now, token: 'fixture' }) }
}

test('adds an indexed scoped package, escapes its text and keeps only matching public repositories', async t => {
  const { state, read, run } = await fixture(t)
  assert.equal(await run(), names.length)
  state.titles.push(example, 'fork', 'hidden', 'stranger', 'different-owner', 'stroop-game')
  state.publicOnly = true
  assert.equal(await run(), names.length + 1)
  const profile = await read('README.md')
  assert.match(profile, /Read &lt;tags&gt; &amp; strings\./)
  assert.match(profile, /href="https:\/\/github.com\/D2ubleAA\/utilities"/)
  assert.ok(profile.includes(`href="https://www.npmjs.com/package/${example}"`))
  assert.ok(profile.includes(`downloads: ${names.length * 10}+ / month`))
  assert.match(profile, /Personal intro/)
  assert.match(profile, /Games and Play Now\n$/)
  assert.ok((await read('assets/catalog/pkg-@example~new-lib.svg')).includes(example))
  const index = await read('PACKAGES.md')
  assert.match(index, /@example\/new-lib\/v\/1\.0\.0\) \| Unavailable/)
  assert.match(index, /stable \| \[success\]/)
})

test('updates releases, download totals and the default-branch test result, then stays unchanged', async t => {
  const { state, run, read, snapshot } = await fixture(t)
  await run()
  const before = await snapshot()
  state.now = new Date('2026-03-02T03:00:00Z')
  await run()
  assert.deepEqual(await snapshot(), before)
  state.version = '1.2.3'
  state.downloads = 12
  state.result = 'failure'
  await run()
  const profile = await read('README.md')
  assert.ok(profile.includes(`downloads: ${names.length * 12} / month`))
  assert.ok(profile.includes(`tests: 0/${names.length} passing`))
  assert.match(await read('PACKAGES.md'), /\/v\/1\.2\.3/)
  assert.match(await read('PACKAGES.md'), /\[failure\]/)
  assert.match(await read('assets/catalog/tests.svg'), /#cf222e/)
  const after = await snapshot()
  await run()
  assert.deepEqual(await snapshot(), after)
})

test('keeps new cards through search lag and refuses partial or failed registry responses', async t => {
  const { state, run, snapshot } = await fixture(t)
  state.titles.push(example)
  await run()
  const before = await snapshot()
  state.titles.pop()
  await run()
  assert.deepEqual(await snapshot(), before)
  state.missing = example
  await assert.rejects(run, /Check the public package/)
  assert.deepEqual(await snapshot(), before)
  state.offline = true
  await assert.rejects(run, /503/)
  assert.deepEqual(await snapshot(), before)
})

test('refuses to write outside the marked sections', async t => {
  const { write, read, run } = await fixture(t)
  const damaged = readme.replace('<!-- featured-tools:end -->', '')
  await write('README.md', damaged)
  await assert.rejects(run, /Cannot locate featured-tools safely/)
  assert.equal(await read('README.md'), damaged)
  assert.equal(await read('PACKAGES.md'), '')
})
