import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');

export function transformSource(source, reverse, layer) {
  const expected = reverse ? layer.integratedSHA256 : layer.baseSHA256;
  const target = reverse ? layer.baseSHA256 : layer.integratedSHA256;
  const input = Buffer.from(source, 'utf8');
  if (hash(input) !== expected) throw new Error('Unexpected source input image.');
  const output = [];
  let cursor = 0, shift = 0;
  for (const {offset, before, after} of layer.changes) {
    const old = Buffer.from(reverse ? after : before), replacement = Buffer.from(reverse ? before : after);
    const start = offset + (reverse ? shift : 0), end = start + old.length;
    if (!Number.isSafeInteger(start) || start < cursor || end > input.length || !input.subarray(start, end).equals(old)) {
      throw new Error('Invalid source replacement at ' + offset);
    }
    output.push(input.subarray(cursor, start), replacement);
    if (reverse) shift += old.length - replacement.length;
    cursor = end;
  }
  output.push(input.subarray(cursor));
  const result = Buffer.concat(output);
  if (hash(result) !== target) throw new Error('Source delta did not reproduce the expected output image.');
  return result.toString('utf8');
}
