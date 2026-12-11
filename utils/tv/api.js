import { request, buildUrl } from './http.js';
import { ALLOW_INSECURE } from './policy.js';

// 采集站的简介常带 <p>&nbsp;</p> 之类，转成纯文本
function plainText(s) {
	let t = String(s || '');
	if (!t) return '';
	t = t.replace(/<br\s*\/?>/gi, '\n');
	t = t.replace(/<\/?[a-zA-Z][^>]*>/g, '');
	t = t.replace(/&nbsp;/gi, ' ');
	t = t.replace(/&amp;/gi, '&');
	t = t.replace(/&lt;/gi, '<');
	t = t.replace(/&gt;/gi, '>');
	t = t.replace(/&quot;/gi, '"');
	t = t.replace(/&#39;/gi, "'");
	t = t.replace(/&ldquo;|&rdquo;/gi, '"');
	t = t.replace(/[ \t\u3000]+/g, ' ');
	t = t.replace(/\n{3,}/g, '\n\n');
	return t.trim();
}

// 有的图床整站被墙（DNS 通、TCP 直接被 reset），在手机上永远加载不出来。
// 这些域名直接判死，交给后面的「同名跨源补图」去别的源找图。
const BROKEN_HOSTS = ['pic.youkupic.com', 'pic.wuijintupian.com', 'pic.wujintupian.com', 'pic.feifeixiang.com'];

function picUsable(u) {
	const s = String(u || '');
	if (!/^https?:\/\//i.test(s)) return false;
	const host = s.slice(s.indexOf('//') + 2).split('/')[0].toLowerCase();
	return BROKEN_HOSTS.indexOf(host) < 0;
}

// 把采集站返回的条目统一成 App 内部结构
function normalize(v) {
	if (!v) return null;
	let pic = String(v.vod_pic || v.pic || '');
	if (!picUsable(pic)) pic = '';
	return {
		id: String(v.vod_id || v.id || ''),
		name: String(v.vod_name || v.name || '').trim(),
		pic: pic,
		remarks: String(v.vod_remarks || v.remarks || ''),
		year: String(v.vod_year || v.year || ''),
		area: String(v.vod_area || v.area || ''),
		type: String(v.type_name || v.vod_class || ''),
		playUrl: String(v.vod_play_url || ''),
		desc: plainText(v.vod_content || v.vod_blurb || '')
	};
}

function pickList(data) {
	if (!data) return [];
	const arr = data.list || data.data || data.result || [];
	return Array.isArray(arr) ? arr : [];
}

// 单个源：关键词搜索
export function searchOne(source, wd, pg) {
	const url = buildUrl(source.url, { ac: 'videolist', wd: wd, pg: pg || 1, pagesize: 24 });
	return request(url).then((d) => pickList(d).map(normalize).filter((x) => x && x.name));
}

// 单个源：最新更新（不带关键词）
export function latestOne(source, pg) {
	const url = buildUrl(source.url, { ac: 'videolist', pg: pg || 1, pagesize: 24 });
	return request(url).then((d) => pickList(d).map(normalize).filter((x) => x && x.name));
}

// 多源聚合搜索：任一源失败不影响其它
export function searchAll(sources, wd) {
	const tasks = sources.map((s) =>
		searchOne(s, wd, 1)
			.then((list) => list.map((x) => Object.assign(x, { sourceName: s.name, sourceUrl: s.url })))
			.catch(() => [])
	);
	return Promise.all(tasks).then((all) => {
		const out = [];
		all.forEach((list) => list.forEach((x) => out.push(x)));
		return fillPics(out);
	});
}

// 跨源补图：同一部片在别的源里通常有可用的海报
function cleanKey(s) {
	return String(s || '')
		.toLowerCase()
		.replace(/[\s·:：\-—_,，.。!！?？'"“”‘’《》()（）[\]【】]/g, '');
}

export function fillPics(list) {
	const pool = {};
	list.forEach((it) => {
		if (!it || !it.pic) return;
		const k = cleanKey(it.name);
		if (!k) return;
		if (!pool[k]) pool[k] = it.pic;
	});
	list.forEach((it) => {
		if (!it) return;
		if (it.pic) return;
		const p = pool[cleanKey(it.name)];
		if (p) it.pic = p;
	});
	return list;
}

// 多源最新聚合：四个源一起拉，同名片的图互相补上
export function latestAll(sources) {
	const tasks = sources.map((s) =>
		latestOne(s, 1)
			.then((list) => list.map((x) => Object.assign(x, { sourceName: s.name, sourceUrl: s.url })))
			.catch(() => [])
	);
	return Promise.all(tasks).then((all) => {
		const out = [];
		all.forEach((list) => list.forEach((x) => out.push(x)));
		return fillPics(out);
	});
}

// 详情：拿简介和播放列表
export function fetchDetail(source, id) {
	const url = buildUrl(source.url, { ac: 'detail', ids: id });
	return request(url).then((d) => {
		const list = pickList(d).map(normalize).filter((x) => x);
		return list[0] || null;
	});
}

// 非凡/飞飞系的直链域名用的是新版 Let's Encrypt（YR1/YR2）证书，安卓 7 不信任；
// 这些主机同时开了 http。但「降到明文」这件事本身就是中间人最想要的结果，
// 所以只在 ALLOW_INSECURE 打开时才做这个降级，默认保持 https 原样交给播放器。
function playableUrl(u) {
	let s = String(u || '').trim();
	if (!s) return s;
	if (!ALLOW_INSECURE) return s;
	if (/^https:\/\//i.test(s)) {
		const host = s.slice(8).split('/')[0];
		if (/ffzy|feifei/i.test(host)) s = 'http://' + s.slice(8);
	}
	return s;
}

function oneLine(seg) {
	return String(seg || '')
		.split('#')
		.map((part) => {
			const i = part.indexOf('$');
			if (i < 0) return null;
			const name = part.slice(0, i).trim() || '正片';
			const url = playableUrl(part.slice(i + 1).trim());
			if (!url) return null;
			return { name: name, url: url };
		})
		.filter((x) => x);
}

// 解析 vod_play_url -> [{name, url}]，只取第一条线路
export function parseEpisodes(playUrl) {
	if (!playUrl) return [];
	return oneLine(String(playUrl).split('$$$')[0]);
}

// 解析 vod_play_url -> 多条线路 [{name:'线路1', eps:[{name,url}]}]
// 形如：第01集$http://xxx.m3u8#第02集$http://yyy.m3u8$$$备用线路$...
// 一条片子的多组线路里，第 1 组有时是网页分享页，只有后面几组才是直链 m3u8，
// 因此有直链的线路优先排到最前面
export function parseLines(playUrl) {
	if (!playUrl) return [];
	const groups = String(playUrl)
		.split('$$$')
		.map((seg) => oneLine(seg))
		.filter((eps) => eps.length)
		.map((eps, i) => ({ name: '线路' + (i + 1), eps: eps }));
	if (groups.length > 1) {
		let bestIdx = -1;
		let bestScore = 0;
		groups.forEach((g, i) => {
			const score = g.eps.filter((e) => /\.m3u8|\.mp4/i.test(e.url)).length;
			if (score > bestScore) {
				bestScore = score;
				bestIdx = i;
			}
		});
		if (bestScore > 0 && bestIdx > 0) {
			const best = groups.splice(bestIdx, 1)[0];
			groups.unshift(best);
			groups.forEach((g, i) => (g.name = '线路' + (i + 1)));
		}
	}
	return groups;
}

// 在指定源里找同名片子：先走关键词搜索，搜不到再扫前几页“最新”，
// 兼容部分采集站“能出现在最新列表、但关键词搜不到”的情况
export function findInSource(source, title, year) {
	return searchOne(source, title, 1).then((list) => {
		const hit = pickBest(list, title, year);
		if (hit) return hit;
		let page = 1;
		const step = () =>
			latestOne(source, page).then((l) => {
				const h = pickBest(l, title, year);
				if (h) return h;
				if (page >= 4 || !l.length) return null;
				page += 1;
				return step();
			});
		return step();
	});
}

// 片名归一化：去空格和标点，方便跨源比对
function cleanName(s) {
	return String(s || '')
		.toLowerCase()
		.replace(/[\s·:：\-—_,，.。!！?？'"“”‘’《》()（）[\]【】]/g, '');
}

// 在另一个源的搜索结果里找同名片子：完全同名优先，其次包含，年份相同加分
export function pickBest(list, title, year) {
	const t = cleanName(title);
	if (!t) return null;
	let best = null;
	let bestScore = 0;
	(list || []).forEach((it) => {
		const n = cleanName(it.name);
		if (!n) return;
		let score = 0;
		if (n === t) score = 100;
		else if (n.indexOf(t) >= 0 || t.indexOf(n) >= 0) {
			score = 60 + Math.min(n.length, t.length) / Math.max(n.length, t.length) * 30;
		}
		if (!score) return;
		if (year && String(it.year) === String(year)) score += 10;
		if (score > bestScore) {
			bestScore = score;
			best = it;
		}
	});
	return best;
}
