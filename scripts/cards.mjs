// The order here sets the reading order. New packages get a generic card.
export const cards = {
  'chat-markdown-splitter': {
    summary: 'Split long bot replies for Telegram, Discord and Slack without breaking code blocks, tables or emoji.',
    demo: 'Playground',
    color: '#ff8052',
    icon: '<path d="M5 8h30v21H19l-9 7v-7H5z"/><path d="M11 22v-8l5 5 5-5v8m5-4 3 3 3-3m-3 3v-8"/>'
  },
  'json-field-stream': {
    summary: 'Stream one string from a JSON response. Show the reply while the rest of the document is still arriving.',
    color: '#73e4e6',
    icon: '<path d="M14 4q-6 0-6 7v4q0 5-5 5 5 0 5 5v4q0 7 6 7m12-32q6 0 6 7v4q0 5 5 5-5 0-5 5v4q0 7-6 7"/><path d="M14 20h12m-5-5 5 5-5 5"/>'
  },
  'playwright-worktree': {
    summary: 'Run Playwright in parallel Git worktrees and check that Chromium loaded the right build.',
    color: '#86e4a6',
    workflow: 'ci.yml',
    icon: '<circle cx="10" cy="8" r="4"/><circle cx="10" cy="32" r="4"/><circle cx="30" cy="8" r="4"/><path d="M10 12v16m0-4c0-7 20 0 20-12m-9 17 5 5 10-12"/>'
  },
  'pw-between': {
    summary: 'Catch a flash of “No results” between two passing Playwright assertions, then inspect the timeline offline.',
    demo: 'Live demo',
    color: '#bda2ff',
    icon: '<path d="M5 7v26M35 7v26M5 21h7l4-9 6 17 4-8h9"/><path d="M2 7h6M2 33h6M32 7h6M32 33h6"/>'
  },
  'swagger-to-angular': {
    summary: 'Generate injectable Angular HttpClient services and unit tests from a Swagger or OpenAPI file.',
    color: '#ff7899',
    icon: '<path d="M3 20 9 14M3 20l6 6m28-6-6-6m6 6-6 6M12 32 20 8l8 24m-13-8h10"/>'
  },
  'swagger-to-vue': {
    summary: 'Generate Axios services and Jest tests for Vue from Swagger or OpenAPI, in JavaScript or TypeScript.',
    color: '#55dcbc',
    icon: '<path d="M3 20 9 14M3 20l6 6m28-6-6-6m6 6-6 6M11 8l9 23 9-23m-13 0 4 10 4-10"/>'
  },
  'decimal-from-locale': {
    summary: 'Parse 1.234,50 as 1234.50, keep the trailing zero and flag misplaced separators in forms or CSV files.',
    demo: 'Live demo',
    color: '#ffca69',
    icon: '<path d="M3 12 9 7v21m-5 0h10m3-1h2l-3 6m8-20c0-9 13-9 13-1 0 6-13 9-13 16h13"/>'
  }
}

export const indexCard = {
  title: 'Package index',
  color: '#ff723e',
  summary: 'Compare versions, monthly npm downloads, licenses and the latest test run for each package.',
  icon: '<path d="M5 8h3m8 0h19M5 20h3m8 0h19M5 32h3m8 0h19"/>'
}

const defaultIcon = '<path d="M20 3 36 12v17l-16 9L4 29V12zm0 35V21l16-9M4 12l16 9m-8-13 16 9v8"/>'
export const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

export function header({title, icon = defaultIcon, color = '#73e4e6'}) {
  const size = Math.min(20, Math.floor(269 / (0.61 * title.length)))
  const name = escapeText(title)
  const ink = title === indexCard.title ? '#14171d' : '#fff6e9'
  const paper = title === indexCard.title ? color : '#121419'
  const accent = title === indexCard.title ? ink : color
  const shortName = title.length > 52 ? title.slice(0, 25) + '…' + title.slice(-26) : title
  const split = Math.ceil(shortName.length / 2)
  const label = title.length > 26
    ? `<text x="68" y="33" font-size="16">${escapeText(shortName.slice(0, split))}</text><text x="68" y="53" font-size="16">${escapeText(shortName.slice(split))}</text>`
    : `<text x="68" y="45" font-size="${size}">${name}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="392" height="76" viewBox="0 0 392 76" role="img" aria-labelledby="name">
  <title id="name">${name}</title>
  <rect width="392" height="76" rx="11" fill="${paper}"/>
  <g fill="${accent}">
    <path d="M316 0h38l-36 76h-38z" opacity=".045"/>
    <path d="M349 0h17l-36 76h-17z" opacity=".10"/>
    <path d="M370 0h4l-36 76h-4z" opacity=".28"/>
    <path d="M379 0h2l-36 76h-2z" opacity=".45"/>
  </g>
  <g stroke="${accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <g transform="translate(14 18)">${icon}</g>
    <path d="M353 46l16-16m-14 0h14v14"/>
  </g>
  <g font-family="ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace" font-weight="700" fill="${ink}">${label}</g>
</svg>
`
}

// All four badges describe the same catalog snapshot.
export function badge(label, value, color) {
  const left = Math.ceil(label.length * 6.6) + 14
  const right = Math.ceil(value.length * 6.6) + 14
  const width = left + right
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="20" viewBox="0 0 ${width} 20" role="img">
  <title>${label}: ${escapeText(value)}</title>
  <clipPath id="frame"><rect width="${width}" height="20" rx="3"/></clipPath>
  <g clip-path="url(#frame)">
    <rect width="${width}" height="20" fill="#555"/>
    <rect x="${left}" width="${right}" height="20" fill="#${color}"/>
  </g>
  <g fill="white" font-family="Consolas, 'Liberation Mono', monospace" font-size="11" text-anchor="middle">
    <text x="${left/2}" y="14">${label}</text><text x="${left + right/2}" y="14">${escapeText(value)}</text>
  </g>
</svg>
`
}
