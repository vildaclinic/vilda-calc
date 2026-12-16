import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

it('reconstructs the full-copy reader from release b4f2a307 and back through the reviewed delta',()=>{
  const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  const file='vilda_sync.js';
  const layer=JSON.parse(read('tests/fixtures/sync-newer-snapshot-source-delta.json'))[file];
  expect(layer.baseSHA256).toBe('3ac70d225f7a56c30b76390d8c83306fd03276948d6849e4be550b4b3ba046e4');
  const source=read(file);
  const old=priorSyncImportSource(file,source,layer.baseSHA256);
  const current=priorSyncImportSource(file,source,layer.integratedSHA256);
  expect(transformSource(old,false,layer)).toBe(current);
  expect(transformSource(current,true,layer)).toBe(old);
});
