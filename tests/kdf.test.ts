import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_ITERATIONS,
  MAX_ITERATIONS,
  MIN_ITERATIONS,
  validIterations,
} from '../shared/kdf.ts'

test('the default iteration count is in range', () => {
  assert.equal(DEFAULT_ITERATIONS, MIN_ITERATIONS)
  assert.equal(validIterations(DEFAULT_ITERATIONS), true)
})

test('the bounds are accepted', () => {
  assert.equal(validIterations(MIN_ITERATIONS), true)
  assert.equal(validIterations(MAX_ITERATIONS), true)
})

test('numeric strings are accepted', () => {
  assert.equal(validIterations(String(MIN_ITERATIONS)), true)
})

test('values outside the range are rejected', () => {
  assert.equal(validIterations(MIN_ITERATIONS - 1), false)
  assert.equal(validIterations(MAX_ITERATIONS + 1), false)
})

test('fractions and junk are rejected', () => {
  assert.equal(validIterations(MIN_ITERATIONS + 0.5), false)
  assert.equal(validIterations('nope'), false)
  assert.equal(validIterations(null), false)
  assert.equal(validIterations(undefined), false)
})
