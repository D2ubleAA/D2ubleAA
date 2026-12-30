// Run from the profile checkout with Node 22 or newer. This only writes local files.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { cards, indexCard, header, badge, escapeText } from './cards.mjs'

const root = new URL('../', import.meta.url)
const owner = 'D2ubleAA'
const gh = 'https://github.com/' + owner
const home = gh + '/' + owner
const index = home + '/blob/main/PACKAGES.md'
const api = 'https://api.github.com'
const nonLibraries = new Set([owner, 'stroop-game', 'canvas-puzzle'])
const today = new Date().toISOString().slice(0, 10)
const version = today.replaceAll('-', '.')

async function json(url, optional = false) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (optional && response.status === 404) return null
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return response.json()
}

async function libraries() {
  const items = []
  for (let page = 1; ; page++) {
    const repos = await json(`${api}/users/${owner}/repos?type=owner&per_page=100&page=${page}`)
    for (const repo of repos) {
      const { name, default_branch: branch } = repo
      if (repo.owner.login !== owner || repo.private || repo.fork || nonLibraries.has(name)) continue
      if (!/^[\w.-]+$/.test(name)) continue
      const manifest = await json(`https://raw.githubusercontent.com/${owner}/${name}/${encodeURIComponent(branch)}/package.json`, true)
      if (!manifest || manifest.private || !/^(?:@[\w.-]+\/)?[\w.-]+$/.test(manifest.name ?? '')) continue
      const slug = encodeURIComponent(manifest.name)
      const release = await json(`https://registry.npmjs.org/${slug}/latest`, true)
      const source = release?.repository?.url?.replace(/^git\+/, '').replace(/\.git\/?$/, '').replace(/\/$/, '')
      // Avoid linking an unrelated npm package that happens to have the same name.
      if (source?.toLowerCase() !== repo.html_url.toLowerCase()) continue
      const card = Object.hasOwn(cards, name) ? cards[name] : {}
      const workflow = card.workflow ?? 'test.yml'
      const [stats, ci] = await Promise.all([
        json(`https://api.npmjs.org/downloads/point/last-month/${slug}`, true),
        json(`${api}/repos/${owner}/${name}/actions/workflows/${workflow}/runs?branch=${encodeURIComponent(branch)}&status=completed&per_page=1`, true)
      ])
      const run = ci?.workflow_runs[0]
      const summary = (card.summary ?? release.description ?? repo.description ?? manifest.name).replace(/\s+/g, ' ').trim()
      items.push({
        ...card, summary, title: manifest.name, name, branch, url: repo.html_url,
        npm: 'https://www.npmjs.com/package/' + manifest.name,
        version: release.version, license: release.license, stats, run
      })
    }
    if (repos.length < 100) break
  }
  for (const name of Object.keys(cards)) {
    if (!items.some(item => item.name === name)) throw new Error(`Check the public package for ${name} before refreshing.`)
  }
  const order = Object.keys(cards)
  return items.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name) || a.name.localeCompare(b.name))
}

const link = (url, label) => `<a href="${escapeText(url)}">${label}</a>`
const statsCard = { ...indexCard, name: 'package-index', url: index }
const imageFile = item => (item === statsCard ? 'package-index' : 'pkg-' + item.name) + '.svg'

function tile(item) {
  const image = `<img src="./assets/catalog/${imageFile(item)}" width="392" alt="${escapeText(item.title)}">`
  const links = item === statsCard
    ? [link(index, 'Package activity'), link('https://www.npmjs.com/~alexgf', 'npm profile')]
    : [link(item.url, 'GitHub'), link(item.npm, 'npm')]
  if (item.demo) links.push(link(`https://d2ubleaa.github.io/${item.name}/`, item.demo))
  return `    <td width="420" align="center" valign="top">
      ${link(item.url, image)}
      <p>${escapeText(item.summary)}</p>
      <strong>${links.join(' · ')}</strong>
    </td>`
}

function gallery(items) {
  const rows = []
  for (let i = 0; i < items.length; i += 2) {
    rows.push(`  <tr>\n${tile(items[i])}\n${tile(items[i+1] ?? statsCard)}\n  </tr>`)
  }
  return `<table>\n${rows.join('\n')}\n</table>`
}

function snapshot(items) {
  const available = items.filter(item => Number.isInteger(item.stats?.downloads))
  const downloads = available.reduce((sum, item) => sum + item.stats.downloads, 0)
  const passed = items.filter(item => item.run?.conclusion === 'success').length
  const failing = items.some(item => ['failure', 'timed_out'].includes(item.run?.conclusion))
  const allPass = passed === items.length
  const licenses = new Set(items.map(item => item.license))
  const license = licenses.size === 1 ? items[0].license ?? 'unavailable' : 'various'
  const count = downloads.toLocaleString('en-US') + (available.length < items.length ? '+' : '')
  return [
    ['version', `catalog ${version}`, '2563eb', `${home}/commits/main/README.md`],
    ['downloads', available.length ? `${count} / month` : 'unavailable', '0f766e', index + '#downloads'],
    ['tests', `${passed}/${items.length} passing`, allPass ? '238636' : failing ? 'cf222e' : '996700', index + '#tests'],
    ['license', license, '6554c0', license === 'ISC' ? `${home}/blob/main/LICENSE` : index]
  ]
}

function activity(items) {
  const period = items.find(item => item.stats)?.stats
  const rows = items.map(p => {
    const amount = p.stats ? `[${p.stats.downloads.toLocaleString('en-US')}](https://api.npmjs.org/downloads/point/${p.stats.start}:${p.stats.end}/${encodeURIComponent(p.title)})` : 'Unavailable'
    return `| [${p.title}](${p.url}) | [${p.version}](${p.npm}/v/${p.version}) | ${amount} | [${p.license ?? 'Unavailable'}](${p.url}/blob/${p.branch}/LICENSE) |`
  })
  const results = items.map(p => {
    const result = p.run ? `[${p.run.conclusion ?? p.run.status}](${p.run.html_url})` : 'Unavailable'
    return `| [${p.title}](${p.url}/actions) | ${p.branch} | ${result} |`
  })
  return `# Package index

[Back to my profile](${gh}#tools-worth-sharing) · [All packages on npm](https://www.npmjs.com/~alexgf)

Catalog version **${version}** lists the npm releases and test results available on ${today}.

## Downloads

${period ? 'npm reports downloads from ' + period.start + ' through ' + period.end + '.' : 'Monthly npm downloads are unavailable.'} The total on my profile counts packages with published figures. A plus sign means npm hasn’t reported data for every package yet.

| Package | Version | Monthly downloads | License |
| --- | --- | ---: | --- |
${rows.join('\n')}

## Tests

Each result links to the latest completed test run on the package’s default branch when this catalog was generated.

| Package | Branch | Test run |
| --- | --- | --- |
${results.join('\n')}

## Refresh the catalog

Run \`node scripts/refresh-catalog.mjs\` with Node.js 22 or newer in a checkout of [the profile repository](${home}). Review the diff before committing it.

The script checks my public repositories for a root \`package.json\`, skips forks and games, and matches each package to its repository on npm. New entries use their npm description and a default icon. You can customize the wording, icon, demo or test workflow in [cards.mjs](./scripts/cards.mjs).
`
}

function updateBlock(text, name, replacement) {
  const start = `<!-- ${name}:start -->`
  const end = `<!-- ${name}:end -->`
  if (text.split(start).length !== 2 || text.split(end).length !== 2 || text.indexOf(start) >= text.indexOf(end)) {
    throw new Error(`Cannot locate ${name} safely`)
  }
  return text.slice(0, text.indexOf(start) + start.length) + '\n' + replacement + '\n' + text.slice(text.indexOf(end))
}

const items = await libraries()
const badges = snapshot(items)
const badgeRow = badges.map(([label, value, , url]) =>
  `[![${label}: ${value}](./assets/catalog/${label}.svg)](${url})`
).join(' ')
const readme = new URL('README.md', root)
let profile = await readFile(readme, 'utf8')
profile = updateBlock(profile, 'package-stats', badgeRow)
profile = updateBlock(profile, 'featured-tools', gallery(items))
const assets = new URL('assets/catalog/', root)
await mkdir(assets, {recursive: true})
for (const item of [...items, statsCard]) {
  await writeFile(new URL(imageFile(item), assets), header(item))
}
for (const [label, value, color] of badges) {
  await writeFile(new URL(label + '.svg', assets), badge(label, value, color))
}
await writeFile(new URL('PACKAGES.md', root), activity(items))
await writeFile(readme, profile)
console.log(`Updated ${items.length} packages. Review README.md, PACKAGES.md and assets/catalog/.`)
