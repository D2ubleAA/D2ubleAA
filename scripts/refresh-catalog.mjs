// Run with Node.js 24 or newer. This command only updates local files.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { indexCard, header, badge, escapeText } from './cards.mjs'
import { libraries, owner } from './sources.mjs'

const gh = 'https://github.com/' + owner
const home = gh + '/' + owner
const index = home + '/blob/main/PACKAGES.md'

const link = (url, label) => `<a href="${escapeText(url)}">${label}</a>`
const statsCard = { ...indexCard, name: 'package-index', url: index }
const imageFile = item => (item === statsCard ? 'package-index' : 'pkg-' + item.title.replace('/', '~')) + '.svg'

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
  const footer = items.length % 2 ? '' : `\n\n[Package activity](${index}) · [npm profile](https://www.npmjs.com/~alexgf)`
  return `<table>\n${rows.join('\n')}\n</table>${footer}`
}

function snapshot(items, version) {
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

function activity(items, date) {
  const period = items.find(item => item.stats)?.stats
  const rows = items.map(p => {
    const amount = p.stats ? `[${p.stats.downloads.toLocaleString('en-US')}](https://api.npmjs.org/downloads/point/${p.stats.start}:${p.stats.end}/${encodeURIComponent(p.title)})` : 'Unavailable'
    const license = p.license ? `[${p.license}](${p.url}/blob/${encodeURIComponent(p.branch)}/LICENSE)` : 'Unavailable'
    return `| [${p.title}](${p.url}) | [${p.version}](${p.npm}/v/${p.version}) | ${amount} | ${license} |`
  })
  const results = items.map(p => {
    const result = p.run?.conclusion ? `[${p.run.conclusion}](${p.run.url})` : 'Unavailable'
    const branch = escapeText(p.branch).replaceAll('|', '&#124;')
    return `| [${p.title}](${p.url}/actions) | ${branch} | ${result} |`
  })
  return `# Package index

[Back to my profile](${gh}#tools-worth-sharing) · [All packages on npm](https://www.npmjs.com/~alexgf)

Last updated **${date}**.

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

[GitHub Actions](${home}/actions/workflows/refresh-catalog.yml) is scheduled to check npm and GitHub every 12 hours at 07:21 and 19:21 UTC. It only commits changes. Use **Run workflow** to check sooner.

New packages appear once npm lists me as a maintainer and the release links to one of my public GitHub repositories. Forks and games stay out of the catalog. Each new card starts with the npm description and a default icon.

To preview changes locally, run \`node scripts/refresh-catalog.mjs\` with Node.js 24 or newer. Edit [cards.mjs](./scripts/cards.mjs) to customize a summary, icon, demo or test workflow.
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

export async function refresh(root, options = {}) {
  const readme = new URL('README.md', root)
  const packageIndex = new URL('PACKAGES.md', root)
  const [original, previousIndex] = await Promise.all([readFile(readme, 'utf8'), readFile(packageIndex, 'utf8')])
  const previousGallery = original.split('<!-- featured-tools:start -->')[1]?.split('<!-- featured-tools:end -->')[0] ?? ''
  const previous = Array.from(previousGallery.matchAll(/href="https:\/\/www\.npmjs\.com\/package\/([^"]+)">npm<\/a>/g), m => m[1])
  const items = await libraries(previous, options)
  const today = (options.now ?? new Date()).toISOString().slice(0, 10)
  const last = previousIndex.match(/^Last updated \*\*(\d{4}-\d{2}-\d{2})\*\*\./m)?.[1]
  const date = last && activity(items, last) === previousIndex ? last : today
  const badges = snapshot(items, date.replaceAll('-', '.'))
  const badgeRow = badges.map(([label, value, , url]) =>
    `[![${label}: ${value}](./assets/catalog/${label}.svg)](${url})`
  ).join(' ')
  const profile = updateBlock(updateBlock(original, 'package-stats', badgeRow), 'featured-tools', gallery(items))
  const assets = new URL('assets/catalog/', root)
  await mkdir(assets, {recursive: true})
  for (const item of [...items, statsCard]) {
    await writeFile(new URL(imageFile(item), assets), header(item))
  }
  for (const [label, value, color] of badges) {
    await writeFile(new URL(label + '.svg', assets), badge(label, value, color))
  }
  await writeFile(packageIndex, activity(items, date))
  await writeFile(readme, profile)
  return items.length
}

if (import.meta.main) {
  const count = await refresh(new URL('../', import.meta.url))
  console.log(`Checked ${count} npm packages.`)
}
