import type { Bookmark, Branch } from './types'

export type ExportFormat = 'html' | 'json'

export type ExportScope = {
  filter: 'all' | 'unread' | 'read' | 'stashed'
  branchIds: Set<string>
  includeUnfiled: boolean
}

export type ImportBranch = {
  key: string
  name: string
  parentKey: string | null
}

export type ImportCommit = {
  url: string
  title: string
  description: string
  createdAt: number
  favicon: string
  readAt: number | null
  archived: boolean
  branchKey: string | null
}

export type ImportResult = {
  branches: ImportBranch[]
  commits: ImportCommit[]
}

export type ImportInput = ImportResult & {
  flattenTo?: string | null
  fetchIcons?: boolean
}

export function selectCommits(
  bookmarks: Bookmark[],
  scope: ExportScope,
): Bookmark[] {
  return bookmarks.filter((item) => {
    if (scope.filter === 'stashed') {
      if (!item.archived) return false
    } else {
      if (item.archived) return false
      if (scope.filter === 'unread' && item.readAt) return false
      if (scope.filter === 'read' && !item.readAt) return false
    }

    if (item.branchId === null) return scope.includeUnfiled
    return scope.branchIds.has(item.branchId)
  })
}

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function exportHtml(bookmarks: Bookmark[], branches: Branch[]): string {
  const ids = new Set(branches.map((branch) => branch.id))
  const parentOf = (branch: Branch) =>
    branch.parentId && ids.has(branch.parentId) ? branch.parentId : null

  const children = new Map<string | null, Branch[]>()
  for (const branch of branches) {
    const parentId = parentOf(branch)
    const list = children.get(parentId) ?? []
    list.push(branch)
    children.set(parentId, list)
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name))
  }

  const byBranch = new Map<string | null, Bookmark[]>()
  for (const item of bookmarks) {
    const key = item.branchId && ids.has(item.branchId) ? item.branchId : null
    const list = byBranch.get(key) ?? []
    list.push(item)
    byBranch.set(key, list)
  }

  const link = (item: Bookmark) =>
    `<DT><A HREF="${escape(item.url)}" ADD_DATE="${Math.floor(item.createdAt / 1000)}">${escape(item.title || item.url)}</A>`

  const folder = (branch: Branch): string => {
    const links = (byBranch.get(branch.id) ?? []).map(link)
    const subfolders = (children.get(branch.id) ?? []).map(folder)
    return `<DT><H3>${escape(branch.name)}</H3>\n<DL><p>\n${[...links, ...subfolders].join('\n')}\n</DL><p>`
  }

  const rootLinks = (byBranch.get(null) ?? []).map(link)
  const rootFolders = (children.get(null) ?? []).map(folder)

  return [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Dotlog</TITLE>',
    '<H1>Dotlog</H1>',
    '<DL><p>',
    [...rootLinks, ...rootFolders].join('\n'),
    '</DL><p>',
    '',
  ].join('\n')
}

export function exportJson(bookmarks: Bookmark[], branches: Branch[]): string {
  return JSON.stringify(
    {
      app: 'dotlog',
      version: 1,
      exportedAt: new Date().toISOString(),
      branches,
      bookmarks,
    },
    null,
    2,
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null
}

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function parseJson(text: string): ImportResult {
  const data = JSON.parse(text) as unknown
  const root = asRecord(data)
  const rawBranches = Array.isArray(root?.branches) ? root.branches : []
  const rawCommits = Array.isArray(root?.bookmarks)
    ? root.bookmarks
    : Array.isArray(data)
      ? data
      : []

  const branches: ImportBranch[] = []
  for (const raw of rawBranches) {
    const item = asRecord(raw)
    if (!item) continue
    const id = asText(item.id)
    if (!id) continue
    branches.push({
      key: id,
      name: asText(item.name, 'Untitled'),
      parentKey: item.parentId ? asText(item.parentId) : null,
    })
  }

  const commits: ImportCommit[] = []
  for (const raw of rawCommits) {
    const item = asRecord(raw)
    if (!item) continue
    const url = asText(item.url)
    if (!url) continue
    commits.push({
      url,
      title: asText(item.title),
      description: asText(item.description),
      createdAt: asNumber(item.createdAt, Date.now()),
      favicon: asText(item.favicon),
      readAt: typeof item.readAt === 'number' ? item.readAt : null,
      archived: item.archived === true,
      branchKey: item.branchId ? asText(item.branchId) : null,
    })
  }

  return { branches, commits }
}

function parseHtml(text: string): ImportResult {
  const doc = new DOMParser().parseFromString(text, 'text/html')
  const branches: ImportBranch[] = []
  const commits: ImportCommit[] = []
  let next = 0

  // most browser exports put a folder's DL right after its DT, but some nest it.
  const walk = (dl: Element, parentKey: string | null) => {
    let pending: string | null = null

    for (const node of Array.from(dl.children)) {
      if (node.tagName === 'DL' && pending) {
        walk(node, pending)
        pending = null
        continue
      }
      if (node.tagName !== 'DT') continue

      const link = node.querySelector(':scope > a')
      const heading = node.querySelector(':scope > h3')
      const inner = node.querySelector(':scope > dl')

      if (link) {
        const href = link.getAttribute('href') ?? ''
        if (href) {
          const added = Number(link.getAttribute('add_date')) || 0
          commits.push({
            url: href,
            title: link.textContent?.trim() ?? '',
            description: '',
            createdAt: added ? added * 1000 : Date.now(),
            favicon: link.getAttribute('icon') ?? '',
            readAt: null,
            archived: false,
            branchKey: parentKey,
          })
        }
      }

      if (heading) {
        const key = `b${next++}`
        branches.push({
          key,
          name: heading.textContent?.trim() || 'Untitled',
          parentKey,
        })
        if (inner) walk(inner, key)
        else pending = key
      } else if (inner) {
        walk(inner, parentKey)
      }
    }
  }

  const root = doc.querySelector('dl')
  if (root) walk(root, null)

  return { branches, commits }
}

export function parseImportFile(text: string, name: string): ImportResult {
  const start = text.trimStart()
  if (
    name.toLowerCase().endsWith('.json') ||
    start.startsWith('{') ||
    start.startsWith('[')
  ) {
    return parseJson(text)
  }
  return parseHtml(text)
}
