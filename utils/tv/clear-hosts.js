// 由 tools/gen-netsafe.mjs 生成，别手改（改名单请改 utils/tv/live-data.js 后重新运行）
// 这些主机允许明文 http，和 nativeResources 下的 network_security_config.xml 一一对应
export const CLEAR_HOSTS = [
	"107.150.60.122",
	"110.185.237.164",
	"111.59.24.227",
	"113.64.146.48",
	"120.70.60.179",
	"120.76.248.139",
	"192.151.150.154",
	"198.204.228.26",
	"221.7.175.154",
	"38.64.72.148",
	"38.75.136.137",
	"63.141.230.178",
	"ali-m-l.cztv.com",
	"hwapi.yntv.net",
	"live.zohi.tv",
	"m3u8.channel.wsrtv.com.cn",
	"play.kankanlive.com",
	"play1-qk.nmtv.cn",
	"r.jdshipin.com",
	"stream2.jlntv.cn",
	"video10.qtv.com.cn"
];

export function hostOf(u) {
	const s = String(u || '').trim();
	if (!s) return '';
	const i = s.indexOf('//');
	if (i < 0) return '';
	let h = s.slice(i + 2).split('/')[0].split('?')[0];
	h = h.replace(/:\d+$/, '');
	return h.toLowerCase();
}

export function isClearHost(u) {
	return CLEAR_HOSTS.indexOf(hostOf(u)) >= 0;
}
