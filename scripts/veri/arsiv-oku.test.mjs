import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { arsivOku } from './arsiv-oku.mjs';

test('arsivOku: dosya yoksa yedek, sağlam dosya olduğu gibi, bozuk dosyada hata', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'arsiv-oku-'));
  try {
    assert.deepEqual(await arsivOku(path.join(dir, 'yok.json'), { a: 1 }), { a: 1 });
    await writeFile(path.join(dir, 'iyi.json'), '{"b":2}');
    assert.deepEqual(await arsivOku(path.join(dir, 'iyi.json'), null), { b: 2 });
    await writeFile(path.join(dir, 'bozuk.json'), '{"b":');
    await assert.rejects(arsivOku(path.join(dir, 'bozuk.json'), null), SyntaxError);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
