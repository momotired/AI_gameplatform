export function storageProxyUrl(key: string) {
  return `/api/storage/${normalizeKey(key)}`;
}

export function artifactDisplayUrl(input: { key?: string | null; url?: string | null }) {
  if (input.key) {
    return storageProxyUrl(input.key);
  }
  return displayStorageUrl(input.url);
}

export function displayStorageUrl(url?: string | null) {
  if (!url) {
    return null;
  }

  const publicBase = process.env.STORAGE_PUBLIC_BASE_URL?.replace(/\/$/, "");
  if (publicBase && url.startsWith(`${publicBase}/`)) {
    return storageProxyUrl(url.slice(publicBase.length + 1));
  }

  const bucket = process.env.STORAGE_BUCKET ?? "gameforge";
  const marker = `/${bucket}/`;
  const markerIndex = url.indexOf(marker);
  if (markerIndex >= 0) {
    return storageProxyUrl(url.slice(markerIndex + marker.length));
  }

  return url;
}

function normalizeKey(key: string) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}
