import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  descendantsOf,
  flattenBranches,
  sortBranches,
} from '../src/lib/branches.ts'
import type { Branch } from '../src/lib/types.ts'

const branch = (
  id: string,
  name: string,
  parentId: string | null = null,
): Branch => ({
  id,
  name,
  description: '',
  parentId,
  createdAt: 0,
})

test('sortBranches sorts by name without changing the input', () => {
  const input = [branch('b', 'beta'), branch('a', 'alpha')]
  const sorted = sortBranches(input)

  assert.deepEqual(
    sorted.map((item) => item.name),
    ['alpha', 'beta'],
  )
  assert.deepEqual(
    input.map((item) => item.name),
    ['beta', 'alpha'],
  )
})

test('flattenBranches walks parents before children', () => {
  const tree = [
    branch('root', 'root'),
    branch('child', 'child', 'root'),
    branch('grandchild', 'grandchild', 'child'),
    branch('other', 'other'),
  ]

  assert.deepEqual(
    flattenBranches(tree).map((item) => [item.branch.id, item.depth]),
    [
      ['root', 0],
      ['child', 1],
      ['grandchild', 2],
      ['other', 0],
    ],
  )
})

test('flattenBranches starts from the requested parent', () => {
  const tree = [branch('root', 'root'), branch('child', 'child', 'root')]

  assert.deepEqual(
    flattenBranches(tree, 'root').map((item) => item.branch.id),
    ['child'],
  )
})

test('descendantsOf includes the branch and everything under it', () => {
  const tree = [
    branch('root', 'root'),
    branch('child', 'child', 'root'),
    branch('grandchild', 'grandchild', 'child'),
    branch('other', 'other'),
  ]

  assert.deepEqual(
    [...descendantsOf(tree, 'root')].sort(),
    ['child', 'grandchild', 'root'],
  )
})

test('descendantsOf ignores unrelated branches', () => {
  const tree = [branch('root', 'root'), branch('other', 'other')]

  assert.deepEqual([...descendantsOf(tree, 'other')], ['other'])
})
