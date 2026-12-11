const KEY = 'ltv_history_v1';
const MAX = 60;

// 播放历史：一条记录代表「某部片 + 某个源 + 某条线路」，
// 里面带着整条线路的剧集列表，点进去能接着看，也能自动连播。
function read() {
	try {
		const a = uni.getStorageSync(KEY);
		return Array.isArray(a) ? a : [];
	} catch (e) {
		return [];
	}
}

function write(list) {
	try {
		uni.setStorageSync(KEY, list);
	} catch (e) {}
}

export function getHistory() {
	return read();
}

function keyOf(x) {
	return String(x.src || '') + '|' + String(x.id || '') + '|' + String(x.line || 0);
}

// 进播放页、以及播放中每隔几秒调用一次；同一条记录会被覆盖并置顶
export function recordPlay(it) {
	if (!it || !it.title) return;
	const list = read();
	const k = keyOf(it);
	const old = list.find((x) => x.key === k);
	const rec = {
		key: k,
		id: String(it.id || ''),
		src: String(it.src || ''),
		sn: String(it.sn || ''),
		title: String(it.title || ''),
		pic: String(it.pic || ''),
		line: Number(it.line || 0),
		eps: Array.isArray(it.eps) ? it.eps.slice(0, 200) : [],
		ei: Number(it.ei || 0),
		pos: Number(it.pos || 0),
		dur: Number(it.dur || 0),
		upd: Date.now()
	};
	// 进度比原来倒退超过 30 秒、且原记录已看过一半，多半是重新点开，保留新的即可
	if (old && it.keepOld) rec.pos = old.pos;
	const out = [rec].concat(list.filter((x) => x.key !== k)).slice(0, MAX);
	write(out);
}

export function removeHistory(key) {
	write(read().filter((x) => x.key !== key));
}

export function clearHistory() {
	write([]);
}

export function fmtPos(sec) {
	const s = Math.max(0, Math.floor(Number(sec) || 0));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = s % 60;
	const p = (n) => (n < 10 ? '0' + n : '' + n);
	return h > 0 ? h + ':' + p(m) + ':' + p(ss) : p(m) + ':' + p(ss);
}

export function progressText(rec) {
	// 没有剧集列表的是直播频道/单条地址，不显示“第几集”
	if (!Array.isArray(rec.eps) || !rec.eps.length) return '直播频道';
	const xi = Number(rec.ei || 0);
	const ep = (rec.eps && rec.eps[xi] && rec.eps[xi].n) || '第' + (xi + 1) + '集';
	if (!rec.dur || rec.dur < 1) return ep;
	const pct = Math.min(99, Math.round((Number(rec.pos || 0) / rec.dur) * 100));
	return ep + ' · 已看 ' + pct + '%（' + fmtPos(rec.pos) + '）';
}

export function agoText(ts) {
	const d = Date.now() - Number(ts || 0);
	if (d < 60000) return '刚刚';
	if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
	if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
	if (d < 86400000 * 7) return Math.floor(d / 86400000) + ' 天前';
	const t = new Date(Number(ts || 0));
	return t.getMonth() + 1 + '月' + t.getDate() + '日';
}
