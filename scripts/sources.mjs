import { cards } from './cards.mjs'

export const owner = 'D2ubleAA'
const maintainer = 'alexgf'
const api = 'https://api.github.com'
const registry = 'https://registry.npmjs.org'
const excluded = new Set([owner, 'stroop-game', 'canvas-puzzle'])
const packageName = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i

function client(request, token) {
  return async (url, optional = false) => {
    const authenticated = token && new URL(url).origin === api
    const get = headers => request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) })
    let response = await get(authenticated ? { Authorization: `Bearer ${token}` } : {})
    // A profile token may have less access than an anonymous reader of another public repo.
    if (authenticated && [403, 404].includes(response.status)) response = await get({})
    if (optional && response.status === 404) return null
    if (!response.ok) throw new Error(`${response.status} for ${url}`)
    return response.json()
  }
}

async function repositories(json) {
  const repos = new Map()
  for (let page = 1; ; page++) {
    const batch = await json(`${api}/users/${owner}/repos?type=owner&per_page=100&page=${page}`)
    for (const repo of batch) {
      if (repo.owner.login !== owner || repo.private !== false || repo.fork || excluded.has(repo.name)) continue
      if (!/^[\w.-]+$/.test(repo.name) || !repo.default_branch) continue
      repos.set(repo.name.toLowerCase(), repo)
    }
    if (batch.length < 100) return repos
  }
}

async function packageNames(json, previous) {
  // Keep checking known names even if npm's search index temporarily omits one.
  const names = new Set(previous)
  for (let from = 0; ; ) {
    const { objects, total } = await json(`${registry}/-/v1/search?text=maintainer%3A${maintainer}&size=100&from=${from}`)
    for (const entry of objects) names.add(entry.package.name)
    from += objects.length
    if (!objects.length || from >= total) return names
  }
}

function repositoryName(release) {
  const url = release.repository?.url ?? release.repository
  if (typeof url !== 'string') return
  const path = url.replace(/^(?:git\+)?(?:https?|git|ssh):\/\/(?:git@)?github\.com\//i, '')
    .replace(/^(?:git@github\.com:|github:)/i, '').replace(/\/$/, '').replace(/\.git$/i, '')
  const [user, name, extra] = path.split('/')
  if (user.toLowerCase() === owner.toLowerCase() && !extra) return name?.toLowerCase()
}

async function tests(json, repo, card) {
  const base = `${api}/repos/${owner}/${repo.name}/actions/workflows`
  let workflow = card.workflow
  if (!workflow && Object.hasOwn(cards, repo.name)) workflow = 'test.yml'
  if (!workflow) {
    const list = await json(`${base}?per_page=100`, true)
    const paths = list?.workflows.filter(w => w.state === 'active').map(w => w.path.split('/').pop()) ?? []
    workflow = paths.find(p => /^tests?\.ya?ml$/i.test(p)) ?? paths.find(p => /^ci\.ya?ml$/i.test(p))
    if (!workflow) return
  }
  const branch = encodeURIComponent(repo.default_branch)
  const runs = await json(`${base}/${workflow}/runs?branch=${branch}&status=completed&per_page=1`, true)
  const run = runs?.workflow_runs[0]
  if (!run || run.head_branch !== repo.default_branch || !Number.isSafeInteger(run.id)) return
  return { conclusion: run.conclusion, url: `https://github.com/${owner}/${repo.name}/actions/runs/${run.id}` }
}

export async function libraries(previous, { request = fetch, token = process.env.GITHUB_TOKEN } = {}) {
  const json = client(request, token)
  const [repos, names] = await Promise.all([repositories(json), packageNames(json, previous)])
  const items = []
  const checks = new Map()
  for (const title of names) {
    if (!packageName.test(title)) continue
    const slug = encodeURIComponent(title)
    const release = await json(`${registry}/${slug}/latest`, true)
    if (!release || release.name !== title || release.private || !release.maintainers?.some(m => m.name === maintainer)) continue
    const repo = repos.get(repositoryName(release))
    if (!repo || !/^\d+\.\d+\.\d+[\w.+-]*$/.test(release.version)) continue
    const { name, default_branch: branch } = repo
    const card = Object.hasOwn(cards, title) ? cards[title] : {}
    if (!checks.has(name)) checks.set(name, await tests(json, repo, card))
    const stats = await json(`https://api.npmjs.org/downloads/point/last-month/${slug}`, true)
    if (stats && (!Number.isSafeInteger(stats.downloads) || stats.downloads < 0 ||
        ![stats.start, stats.end].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))) {
      throw new Error(`Invalid download data for ${title}`)
    }
    const summary = (card.summary || release.description || repo.description || title).replace(/\s+/g, ' ').trim()
    const license = typeof release.license === 'string' ? release.license : release.license?.type
    items.push({
      ...card, summary, title, name, branch, url: `https://github.com/${owner}/${name}`,
      npm: `https://www.npmjs.com/package/${title}`, version: release.version,
      license: license && /^[\w.+() -]+$/.test(license) ? license : undefined, stats, run: checks.get(name)
    })
  }
  // An incomplete registry response must never wipe the existing gallery.
  const order = Object.keys(cards)
  for (const title of new Set([...order, ...previous])) {
    if (!items.some(item => item.title === title)) throw new Error(`Check the public package for ${title} before refreshing.`)
  }
  return items.sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title) || a.title.localeCompare(b.title))
}
