import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getThaksaInfo, getThaiLunarInfo, getKalayokStatus } from '../js/astro/astro-helpers.js';
import { getNaksatByYear, getZodiacByDate, ZODIAC_SYMBOLS } from '../js/astro/zodiac-data.js';

test('getThaksaInfo returns 8 roles for every day of week', () => {
  for (let dow = 0; dow < 7; dow++) {
    const info = getThaksaInfo(dow);
    assert.equal(info.list.length, 8);
    assert.ok(info.map['ศรี']);
    assert.ok(info.map['เดช']);
    assert.ok(info.map['มนตรี']);
    assert.ok(info.map['กาลกิณี']);
  }
});

test('getThaiLunarInfo and getKalayokStatus return valid metadata', () => {
  const dt = new Date(2026, 11, 16);
  const lunar = getThaiLunarInfo(dt);
  assert.ok(lunar.lunarDay >= 1 && lunar.lunarDay <= 15);
  assert.ok(lunar.phaseName.length > 0);
  const kalayok = getKalayokStatus(dt);
  assert.ok(kalayok.status.length > 0);
});

test('zodiac-data helpers return expected zodiac and naksat', () => {
  const naksat = getNaksatByYear(2026);
  assert.equal(naksat.short, 'มะเมีย');
  assert.equal(naksat.nums.length, 3);

  const z = getZodiacByDate(12, 8);
  assert.equal(z.name, 'พิจิก');
  assert.equal(Object.keys(ZODIAC_SYMBOLS).length, 12);
});

test('index.html has no duplicate element IDs', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const seen = new Set();
  const dups = [];
  for (const id of ids) {
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  assert.deepEqual(dups, [], `Duplicate IDs found: ${dups.join(', ')}`);
});

test('all inline HTML event handlers exist on window in js/main.js', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainJs = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const handlers = [...html.matchAll(/\bon(?:click|change|input|keyup)="([a-zA-Z0-9_]+)\(/g)].map(m => m[1]);
  const uniqueHandlers = [...new Set(handlers)].filter(fn => fn !== 'if');
  const missing = uniqueHandlers.filter(fn => !mainJs.includes(`window.${fn}`));
  assert.deepEqual(missing, [], `Missing window bindings: ${missing.join(', ')}`);
});
