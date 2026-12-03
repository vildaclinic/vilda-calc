// Match Fetch's streamed body for both binary vaults and JSON protocol responses.
export function fictionalResponseBody(value) {
  const binary = value instanceof ArrayBuffer || ArrayBuffer.isView(value);
  return new Response(binary ? value : JSON.stringify(value)).body;
}
