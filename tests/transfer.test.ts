import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  exportHtml,
  exportJson,
  parseImportFile,
  selectCommits,
  type ExportScope,
} from '../src/lib/transfer.ts'
import type { Bookmark, Branch } from '../src/lib/types.ts'

const bookmark = (overrides: Partial<Bookmark> = {}): Bookmark => ({
  id: 'bookmark',
  url: 'https://example.com',
  title: 'Example',
  description: '',
  image: '',
  favicon: '',
  siteName: '',
  branchId: null,
  createdAt: 1_700_000_000_000,
  updatedAt: 0,
  readAt: null,
  archived: false,
  ...overrides,
})

const branch = (id: string, name: string): Branch => ({
  id,
  name,
  description: '',
  parentId: null,
  createdAt: 0,
})

const scope = (overrides: Partial<ExportScope> = {}): ExportScope => ({
  filter: 'all',
  branchIds: new Set(['br']),
  includeUnfiled: true,
  ...overrides,
})

test('selectCommits keeps unread, read, and unfiled commits for all', () => {
  const commits = [
    bookmark({ id: 'unread', branchId: 'br' }),
    bookmark({ id: 'read', branchId: 'br', readAt: 1 }),
    bookmark({ id: 'unfiled' }),
    bookmark({ id: 'stashed', archived: true }),
  ]

  assert.deepEqual(
    selectCommits(commits, scope()).map((item) => item.id),
    ['unread', 'read', 'unfiled'],
  )
})

test('selectCommits filters by read state', () => {
  const commits = [
    bookmark({ id: 'unread', branchId: 'br' }),
    bookmark({ id: 'read', branchId: 'br', readAt: 1 }),
    bookmark({ id: 'stashed', archived: true }),
  ]

  assert.deepEqual(
    selectCommits(commits, scope({ filter: 'unread' })).map((item) => item.id),
    ['unread'],
  )
  assert.deepEqual(
    selectCommits(commits, scope({ filter: 'read' })).map((item) => item.id),
    ['read'],
  )
  assert.deepEqual(
    selectCommits(commits, scope({ filter: 'stashed' })).map((item) => item.id),
    ['stashed'],
  )
})

test('selectCommits respects the branch and unfiled choice', () => {
  const commits = [
    bookmark({ id: 'inside', branchId: 'br' }),
    bookmark({ id: 'outside', branchId: 'other' }),
    bookmark({ id: 'unfiled' }),
  ]

  assert.deepEqual(
    selectCommits(commits, scope({ includeUnfiled: false })).map(
      (item) => item.id,
    ),
    ['inside'],
  )
})

test('exportHtml escapes text and groups commits under branches', () => {
  const commits = [
    bookmark({
      url: 'https://example.com/?a=1&b=2',
      title: 'A & B <C> "D"',
      branchId: 'br',
    }),
    bookmark({ id: 'root', url: 'https://root.test', title: 'Root' }),
  ]
  const html = exportHtml(commits, [branch('br', 'Reading')])

  assert.match(html, /<H3>Reading<\/H3>/)
  assert.match(html, /A &amp; B &lt;C&gt; &quot;D&quot;/)
  assert.match(html, /https:\/\/example\.com\/\?a=1&amp;b=2/)
  assert.match(html, /<A HREF="https:\/\/root\.test"[^>]*>Root<\/A>/)
})

test('exportJson round-trips through parseImportFile', () => {
  const commits = [
    bookmark({
      id: 'one',
      url: 'https://one.test',
      title: 'One',
      description: 'first',
      branchId: 'br',
    }),
  ]
  const parsed = parseImportFile(
    exportJson(commits, [branch('br', 'Reading')]),
    'backup.json',
  )

  assert.equal(parsed.branches.length, 1)
  assert.equal(parsed.branches[0].name, 'Reading')
  assert.equal(parsed.commits.length, 1)
  assert.equal(parsed.commits[0].url, 'https://one.test')
  assert.equal(parsed.commits[0].title, 'One')
  assert.equal(parsed.commits[0].description, 'first')
  assert.equal(parsed.commits[0].branchKey, 'br')
})

test('parseImportFile reads a plain array of commits', () => {
  const parsed = parseImportFile(
    JSON.stringify([
      { url: 'https://one.test', title: 'One', branchId: 'br' },
      { title: 'no url' },
    ]),
    'list.txt',
  )

  assert.equal(parsed.commits.length, 1)
  assert.equal(parsed.commits[0].title, 'One')
  assert.equal(parsed.commits[0].branchKey, 'br')
  assert.equal(parsed.commits[0].readAt, null)
  assert.equal(parsed.commits[0].archived, false)
})
