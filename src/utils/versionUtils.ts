export function compareSemver(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split(/[-.]/)
    .slice(0, 3)
    .map((x) => parseInt(x, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split(/[-.]/)
    .slice(0, 3)
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isUpdateAvailable(
  remote: { version: string; versionCode?: number },
  localVersion: string,
  localVersionCode: number
): boolean {
  if (typeof remote.versionCode === 'number' && remote.versionCode > 0) {
    if (remote.versionCode !== localVersionCode) {
      return remote.versionCode > localVersionCode;
    }
  }
  return compareSemver(remote.version, localVersion) > 0;
}
