export interface HlsSegment {
  uri: string;
  durationSeconds: number;
}

export async function fetchPlaylist(
  url: string,
  timeoutMs = 900,
): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HLS playlist responded with ${res.status}`);
  return res.text();
}

export function resolveVariantUri(
  masterPlaylist: string,
  baseUrl: string,
): string | null {
  const lines = masterPlaylist.split('\n').map((l) => l.trim());
  const variantLine = lines.find(
    (line, index) =>
      index > 0 &&
      lines[index - 1].startsWith('#EXT-X-STREAM-INF:') &&
      line.length > 0 &&
      !line.startsWith('#'),
  );
  return variantLine ? new URL(variantLine, baseUrl).toString() : null;
}

export function parseSegments(playlist: string, baseUrl: string): HlsSegment[] {
  const segments: HlsSegment[] = [];
  const lines = playlist.split('\n').map((l) => l.trim());

  let pendingDuration: number | null = null;
  for (const line of lines) {
    if (line.startsWith('#EXTINF:')) {
      pendingDuration = parseFloat(line.slice('#EXTINF:'.length));
    } else if (pendingDuration !== null && line && !line.startsWith('#')) {
      segments.push({
        uri: new URL(line, baseUrl).toString(),
        durationSeconds: pendingDuration,
      });
      pendingDuration = null;
    }
  }
  return segments;
}
