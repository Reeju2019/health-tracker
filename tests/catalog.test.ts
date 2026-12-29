import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountError, parseAmount, unclearAmount } from '../src/lib/catalog.ts'
import type { Unit } from '../src/lib/types.ts'

test('for reps, a comma or point before three digits separates thousands', () => {
  assert.equal(parseAmount('1,000', 'reps'), 1000)
  assert.equal(parseAmount('1.000', 'reps'), 1000)
  assert.equal(parseAmount('10,000', 'reps'), 10000)
  assert.equal(parseAmount(' 2.500 ', 'reps'), 2500)
})

test('a comma or point is a decimal point when it cannot separate thousands', () => {
  assert.equal(parseAmount('2,5', 'km'), 2.5)
  assert.equal(parseAmount('2.5', 'km'), 2.5)
  assert.equal(parseAmount('72,45'), 72.45)
  assert.equal(parseAmount('0,125', 'km'), 0.13)
  assert.equal(parseAmount('.5', 'km'), 0.5)
  assert.equal(parseAmount('12.', 'min'), 12)
  assert.equal(parseAmount('1234', 'km'), 1234)
  assert.equal(parseAmount('2,5', 'reps'), null)
})

test('an unclear number is refused with a message', () => {
  for (const unit of ['km', 'min', undefined] as (Unit | undefined)[]) {
    for (const text of ['1,000', '1.000', '1,234', '72.125']) {
      assert.equal(parseAmount(text, unit), null, `${text} ${unit}`)
      assert.ok(unclearAmount(text, unit), `${text} ${unit}`)
      assert.equal(amountError(text, unit), unclearAmount(text, unit))
    }
  }
  assert.equal(unclearAmount(' 1,234 ', 'km'), '1,234 can mean two things. Type 1234 or 1.23.')
  for (const text of ['2,5', '0,125', '1234', 'abc', '']) assert.equal(unclearAmount(text, 'km'), null, text)
  assert.equal(unclearAmount('1,000', 'reps'), null)
})

test('amounts at or above the limit explain the upper bound', () => {
  for (const text of ['100,000', '100.000', '100000', ' 100001 ']) {
    assert.equal(parseAmount(text, 'reps'), null, text)
    assert.equal(amountError(text, 'reps'), 'Enter a number below 100,000.', text)
  }
  for (const unit of ['km', 'min', undefined] as const) {
    assert.equal(parseAmount('100000', unit), null)
    assert.equal(amountError('100000', unit), 'Enter a number below 100,000.')
    assert.equal(parseAmount('100,000', unit), null)
    assert.equal(amountError('100,000', unit), unclearAmount('100,000', unit))
  }
})

test('zero and negative amounts explain the lower bound', () => {
  for (const unit of ['reps', 'km', 'min', undefined] as const) {
    for (const text of ['0', '0.00', '-5', '-0,5']) {
      assert.equal(parseAmount(text, unit), null, text)
      assert.equal(amountError(text, unit), 'Enter a number above 0.', text)
    }
  }
})

test('a positive amount that rounds to zero needs a larger value', () => {
  assert.equal(parseAmount('0.001', 'km'), null)
  assert.equal(amountError('0.001', 'km'), 'That rounds to 0. Try 0.01 or more.')
  assert.equal(parseAmount('0.005', 'km'), 0.01)
})

test('only reps need a whole number', () => {
  for (const text of ['2.5', '2,5', '.5']) {
    assert.equal(amountError(text, 'reps'), 'Enter a whole number.', text)
    assert.equal(amountError(text, 'km'), null, text)
  }
})

test('malformed amounts explain which characters to use', () => {
  for (const text of ['abc', '1e3', '0x10', '+5', '--5', '1,000,000', '1.000,5', '1 000', '1_000', 'Infinity', '.']) {
    for (const unit of ['reps', 'km', 'min', undefined] as const) {
      assert.equal(parseAmount(text, unit), null, text)
      assert.equal(amountError(text, unit), 'Use digits with at most one comma or point.', text)
    }
  }
})

test('valid amounts have no error', () => {
  for (const text of ['1,000', '99999']) assert.equal(amountError(text, 'reps'), null, text)
  for (const text of ['0,125', '99999.99']) assert.equal(amountError(text), null, text)
})

test('empty fields keep their own prompts', () => {
  for (const unit of ['reps', 'km', 'min', undefined] as const) {
    assert.equal(parseAmount('', unit), null)
    assert.equal(amountError('  ', unit), null)
  }
})

test('a stored amount put back into a field reads as the same number', () => {
  for (const n of [1, 15, 1000, 99999]) assert.equal(parseAmount(String(n), 'reps'), n)
  for (const n of [0.01, 2.5, 72.45, 1234, 1234.56]) assert.equal(parseAmount(String(n), 'km'), n)
})
