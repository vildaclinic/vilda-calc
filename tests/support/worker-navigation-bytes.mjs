// The worker marks current HTML navigations so the document can recognize
// its controlling release. Precaching and ordinary fetches retain file bytes.
// P-POWLOKA-DOMYSLNA: in the root document (index.html) the worker also marks the shell redirect script, as
// homeNavigationResponse does for ROOT_DOCUMENT.
export function expectedWorkerBytes(response, original) {
  const pathname = new URL(response.url()).pathname;
  if (!response.request().isNavigationRequest() || !pathname.endsWith('.html')) return original;
  let html = original.toString('utf8').replace(
    '<script data-vilda-home-entry>',
    '<script data-vilda-home-entry data-vilda-home-worker>',
  );
  if (pathname === '/index.html') {
    html = html.replace('<script data-vilda-shell-default>', '<script data-vilda-shell-default data-vilda-shell-worker>');
  }
  return Buffer.from(html);
}
