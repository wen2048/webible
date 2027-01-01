import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  APK_CDN_BASE,
  APP_VERSION,
  APP_VERSION_CODE,
  GITHUB_RELEASES_API_URL,
  GITHUB_RELEASES_PAGE_URL,
  UPDATE_MANIFEST_URL,
} from '../constants/appVersion';
import { compareSemver, isUpdateAvailable } from '../utils/versionUtils';

export { compareSemver, isUpdateAvailable };

const SKIPPED_VERSION_KEY = 'webible_skipped_version_code_v1';
const LAST_CHECK_AT_KEY = 'webible_last_update_check_v1';

export interface RemoteUpdateInfo {
  version: string;
  versionCode: number;
  downloadUrl: string;
  releasePageUrl: string;
  notes: string;
  publishedAt: string;
  sizeBytes?: number;
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchFromManifest(): Promise<RemoteUpdateInfo | null> {
  try {
    const res = await fetchWithTimeout(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, 8000);
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteUpdateInfo>;
    if (!data.version || !data.downloadUrl) return null;
    return {
      version: data.version,
      versionCode: Number(data.versionCode ?? 0),
      downloadUrl: data.downloadUrl,
      releasePageUrl: data.releasePageUrl || GITHUB_RELEASES_PAGE_URL,
      notes: data.notes || '包含体验优化与问题修复',
      publishedAt: data.publishedAt || '',
      sizeBytes: data.sizeBytes,
    };
  } catch {
    return null;
  }
}

async function fetchFromGitHubRelease(): Promise<RemoteUpdateInfo | null> {
  try {
    const res = await fetchWithTimeout(GITHUB_RELEASES_API_URL, 8000);
    if (!res.ok) return null;
    const rel = (await res.json()) as {
      tag_name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: { name?: string; browser_download_url?: string; size?: number }[];
    };
    const tag = rel.tag_name ?? '';
    const verMatch = tag.match(/v?(\d+\.\d+\.\d+)/i);
    if (!verMatch) return null;
    const version = verMatch[1];
    const buildMatch = tag.match(/build-(\d+)/i);
    const apkAsset = (rel.assets ?? []).find((a) => (a.name ?? '') === 'webible-latest.apk') ??
      (rel.assets ?? []).find((a) => (a.name ?? '').endsWith('.apk'));
    if (!apkAsset?.browser_download_url) return null;
    const fastUrl = tag && apkAsset.name ? `${APK_CDN_BASE}/${tag}/${apkAsset.name}` : apkAsset.browser_download_url;
    return {
      version,
      versionCode: buildMatch ? parseInt(buildMatch[1], 10) : 0,
      downloadUrl: fastUrl,
      releasePageUrl: rel.html_url || GITHUB_RELEASES_PAGE_URL,
      notes: rel.body || '包含体验优化与问题修复',
      publishedAt: rel.published_at || '',
      sizeBytes: apkAsset.size,
    };
  } catch {
    return null;
  }
}

export async function checkForAppUpdate(options?: {
  silent?: boolean;
}): Promise<{ hasUpdate: boolean; remote: RemoteUpdateInfo | null; error?: string }> {
  const silent = Boolean(options?.silent);

  if (silent) {
    try {
      const lastStr = await AsyncStorage.getItem(LAST_CHECK_AT_KEY);
      if (lastStr && Date.now() - Number(lastStr) < 4 * 60 * 60 * 1000) {
        return { hasUpdate: false, remote: null };
      }
    } catch {
      // ignore storage failure
    }
  }

  const remote = (await fetchFromManifest()) ?? (await fetchFromGitHubRelease());
  if (!remote) {
    return { hasUpdate: false, remote: null, error: '检查新版本失败，请检查网络后重试' };
  }

  AsyncStorage.setItem(LAST_CHECK_AT_KEY, String(Date.now())).catch(() => {});

  const newer = isUpdateAvailable(remote, APP_VERSION, APP_VERSION_CODE);
  if (!newer) {
    return { hasUpdate: false, remote };
  }

  if (silent) {
    try {
      const skipped = await AsyncStorage.getItem(SKIPPED_VERSION_KEY);
      if (skipped && Number(skipped) === remote.versionCode && remote.versionCode > 0) {
        return { hasUpdate: false, remote };
      }
    } catch {
      // ignore
    }
  }

  return { hasUpdate: true, remote };
}

export async function dismissUpdateVersion(versionCode: number): Promise<void> {
  if (versionCode > 0) {
    await AsyncStorage.setItem(SKIPPED_VERSION_KEY, String(versionCode)).catch(() => {});
  }
}
