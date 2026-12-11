// 播放页参数太多（整条线路的剧集列表），用 storage 中转，页面之间只传一个短 key
const PREFIX = 'ltv_play_';
const KEEP = 6;
let seq = 0;

function keys() {
	try {
		const info = uni.getStorageInfoSync();
		return (info.keys || []).filter((k) => k.indexOf(PREFIX) === 0).sort();
	} catch (e) {
		return [];
	}
}

export function putSession(obj) {
	const k = PREFIX + Date.now() + '_' + seq++;
	try {
		uni.setStorageSync(k, obj);
	} catch (e) {}
	// 只留最近几个，避免占空间
	const all = keys();
	while (all.length > KEEP) {
		const old = all.shift();
		try {
			uni.removeStorageSync(old);
		} catch (e) {}
	}
	return k;
}

export function getSession(k) {
	if (!k) return null;
	try {
		const v = uni.getStorageSync(k);
		return v && typeof v === 'object' ? v : null;
	} catch (e) {
		return null;
	}
}

export function saveSession(k, obj) {
	if (!k) return;
	try {
		uni.setStorageSync(k, obj);
	} catch (e) {}
}
