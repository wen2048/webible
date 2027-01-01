export const APP_VERSION = '2.0.5';
export const APP_VERSION_CODE = 6;

export const GITHUB_REPO = 'wen2048/webible';
export const WEB_APP_URL = 'https://wen2048.github.io/webible/';
export const UPDATE_MANIFEST_URL = 'https://wen2048.github.io/webible/version.json';
export const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;

// Fast APAC Cloudflare R2 CDN mirror for APK downloads (zero egress fee, direct China access)
export const APK_CDN_BASE = 'https://webible-dl.lovegoodapp.com/apk';

// Ultra-simple unauthenticated family cloud sync (Cloudflare Workers + D1 on lovegoodapp.com)
export const CLOUD_SYNC_URL = 'https://webible-sync.lovegoodapp.com/sync';
