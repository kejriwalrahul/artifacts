const maxSourceBytes = 1024 * 1024;
const prefix = '#su=v1.';

export async function createShareUrl(pageUrl, source) {
  const contents = new Blob([source]);
  if (contents.size > maxSourceBytes) throw new Error('Shared source must be 1 MiB or smaller.');
  const compressed = new Uint8Array(await new Response(
    contents.stream().pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i += 8192) {
    binary += String.fromCharCode(...compressed.subarray(i, i + 8192));
  }
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = prefix + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return url.href;
}

export async function readSharedSource(hash) {
  const payload = hash.slice(prefix.length);
  if (!hash.startsWith(prefix) || payload.length > 1_400_000 || !/^[a-zA-Z0-9_-]+$/.test(payload)) {
    throw new Error('This Su-Sankey share link is invalid or too large.');
  }
  try {
    const bytes = Uint8Array.from(atob(payload.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    let size = 0;
    let source = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return source + decoder.decode();
        size += value.byteLength;
        if (size > maxSourceBytes) throw new Error('Shared source exceeds 1 MiB.');
        source += decoder.decode(value, { stream: true });
      }
    } finally {
      await reader.cancel();
    }
  } catch (error) {
    throw new Error('Could not decode the shared diagram. The link may be incomplete or too large.', { cause: error });
  }
}

export async function shortenShareUrl(fullUrl) {
  const endpoint = new URL('https://da.gd/s');
  endpoint.searchParams.set('url', fullUrl);
  if (endpoint.href.length > 7000) throw new Error('The diagram is too large to shorten.');
  const response = await fetch(endpoint, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`The link shortener returned HTTP ${response.status}.`);
  const link = (await response.text()).trim();
  if (!/^https:\/\/da\.gd\/[a-zA-Z0-9_-]+$/.test(link)) {
    throw new Error('The link shortener did not return a valid short URL.');
  }
  return link;
}
