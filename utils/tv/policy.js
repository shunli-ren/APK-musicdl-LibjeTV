// 全局安全策略：默认只走加密连接（https），明文只对「内置直播台」放行。
//
// 三层是同一份名单，改名单请改 utils/tv/live-data.js 后运行 node tools/gen-netsafe.mjs：
//   1) nativeResources/android/res/xml/network_security_config.xml  系统层（打包后生效）
//   2) utils/tv/clear-hosts.js（本文件在用）                        页面逻辑
//   3) hybrid/html/netsafe.js                                       播放器页面
//
// ALLOW_INSECURE = true 表示「完全放开明文」，仅在临时排障时用；
// 放开的同时必须把 manifest.json 的 usesCleartextTraffic 也改回 true，
// 否则系统层仍然会拦（Android 5/6 只看这个开关，7 及以上看上面那份 xml）。
import { CLEAR_HOSTS, hostOf, isClearHost } from './clear-hosts.js';

export const ALLOW_INSECURE = false;

export { CLEAR_HOSTS, hostOf, isClearHost };

export function isSecure(u) {
	return /^https:\/\//i.test(String(u || ''));
}

// 分享页 / 详情页这类网页地址，不是媒体流
export function isWebPage(u) {
	return /\.(html?|php|asp|aspx|jsp)(\?|#|$)/i.test(String(u || ''));
}

// 一句话判断：这个地址能不能交给播放器
export function okUrl(u) {
	const s = String(u || '').trim();
	if (!s) return false;
	// rtmp / rtsp 在 webview 里根本播不了，别放进线路列表里占位置
	if (!/^https?:\/\//i.test(s)) return false;
	if (!isSecure(s)) {
		if (!ALLOW_INSECURE && !isClearHost(s)) return false;
	}
	if (isWebPage(s)) return false;
	return true;
}

// 过滤一组地址，返回 { ok: [...], blocked: n }
export function splitUrls(list) {
	const src = Array.isArray(list) ? list : [];
	const ok = src.filter(okUrl);
	return { ok: ok, blocked: src.length - ok.length };
}

// 直播频道：把不加密又没有进白名单、以及播不了的台剔掉，免得点进去黑屏
export function filterChannels(list) {
	const src = Array.isArray(list) ? list : [];
	return src.filter((c) => c && okUrl(c.url));
}
