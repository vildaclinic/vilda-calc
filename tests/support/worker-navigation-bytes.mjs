// The worker marks current HTML navigations so the document can recognize
// its controlling release. Precaching and ordinary fetches retain file bytes.
export function expectedWorkerBytes(response, original) {
  if (!response.request().isNavigationRequest() || !new URL(response.url()).pathname.endsWith('.html')) return original;
  return Buffer.from(original.toString('utf8').replace(
    '<script data-vilda-home-entry>',
    '<script data-vilda-home-entry data-vilda-home-worker>',
  ));
}
