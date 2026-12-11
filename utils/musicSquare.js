// 音乐站（思路参考 CharlesPikachu/MusicSquare 的 Web 播放器版，接口与结构全部自己重写）
// 能力：网易云 / QQ / 酷我 / JOOX 四源聚合搜索、交错排列、逐源加载更多、
//       播放前现取直链与歌词（直链有时效）、音质标记、收藏与自建歌单（本地持久化）
export const SOURCES = [
	{ key: 'netease', name: '网易云', short: '网易' },
	{ key: 'qq', name: 'QQ', short: 'QQ' },
	{ key: 'kugou', name: '酷狗', short: '酷狗' },
	{ key: 'kuwo', name: '酷我', short: '酷我' },
	{ key: 'migu', name: '咪咕', short: '咪咕' },
	{ key: 'joox', name: 'JOOX', short: 'JOOX' }
]
const SRC_INDEX = { netease: 0, qq: 1, kugou: 2, kuwo: 3, migu: 4, joox: 5 }
const JOOX_TOKEN = 'f84ao9lMF_q7husBWRfgUw'
const JOOX_BR = 4
// 残像接口（酷狗 / 咪咕）用的 token，与 JOOX 同一个
const APICX = 'https://apicx.asia/api/'
const APICX_TOKEN = JOOX_TOKEN
export const MAX_LIMIT = 30

const LIB_KEY = 'ms_lib_v1'
const PL_KEY = 'ms_playlists_v1'
const CONF_KEY = 'ms_conf_v1'
// 「我的」页添加的本地音乐，统一收在第一屏这个歌单里
export const LOCAL_PL_ID = 'pl_local'
export const LOCAL_PL_NAME = '本地音乐'

// 曲库（uid -> 精简后的歌曲）：收藏 / 歌单只记 uid，播放时从这里找回关键词再去取直链
const lib = {}
function readJson(key, def) {
	try {
		const v = uni.getStorageSync(key)
		return v ? (typeof v === 'string' ? JSON.parse(v) : v) : def
	} catch (e) {
		return def
	}
}
function writeJson(key, val) {
	try { uni.setStorageSync(key, JSON.stringify(val)) } catch (e) {}
}

export function loadStore() {
	Object.assign(lib, readJson(LIB_KEY, {}) || {})
	return {
		playlists: readJson(PL_KEY, []) || [],
		enabled: Object.assign({ netease: true, qq: true, kugou: true, kuwo: true, migu: true, joox: true }, (readJson(CONF_KEY, null) || {}).enabled || {})
	}
}
export function saveConf(enabled) { writeJson(CONF_KEY, { enabled: Object.assign({}, enabled) }) }
// 写歌单时把「本地音乐」歌单（由「我的」页本地导入同步过来的）原样带上，避免被覆盖掉
export function savePlaylists(list) {
	const out = list.map(p => ({ id: p.id, name: p.name, tracks: p.tracks.slice() }))
	try {
		const old = readJson(PL_KEY, []) || []
		const lp = old.find(p => p.id === LOCAL_PL_ID)
		if (lp && !out.some(p => p.id === LOCAL_PL_ID)) out.push({ id: lp.id, name: lp.name, tracks: (lp.tracks || []).slice() })
	} catch (e) {}
	writeJson(PL_KEY, out)
}

// ---------- 最近播放 ----------
const RECENT_KEY = 'ms_recent_v1'
export const RECENT_MAX = 100
export function loadRecent() { return readJson(RECENT_KEY, []) || [] }
// 记一首播放：已有的次数 +1 并挪到最前
export function rememberRecent(list, uid) {
	if (!uid) return list
	const i = list.findIndex(r => r.uid === uid)
	const old = i > -1 ? list.splice(i, 1)[0] : null
	list.unshift({ uid, at: Date.now(), n: (old ? old.n : 0) + 1 })
	return list.slice(0, RECENT_MAX)
}
export function removeRecent(list, uid) { return list.filter(r => r.uid !== uid) }
export function saveRecent(list) { writeJson(RECENT_KEY, list) }

// ---------- 搜索历史 ----------
const HIST_KEY = 'ms_history_v1'
export function loadHist() { return readJson(HIST_KEY, []) || [] }
export function pushHist(list, k) {
	const arr = list.filter(x => x !== k)
	arr.unshift(k)
	return arr.slice(0, 10)
}
export function saveHist(list) { writeJson(HIST_KEY, list) }

// ---------- 备份与恢复（收藏 + 全部歌单，导出成一段文本） ----------
export function exportAll(list, favUids) {
	return 'MUSEBACKUP1:' + JSON.stringify({ v: 1, favorites: favUids.slice(), playlists: list.map(p => ({ id: p.id, name: p.name, tracks: p.tracks.slice() })) })
}
// 返回 { favorites, playlists }；文本不对就抛错
export function importAll(text) {
	const s = String(text || '').trim()
	if (s.indexOf('MUSEBACKUP1:') !== 0) throw new Error('不是备份文本')
	const o = JSON.parse(s.slice(12))
	return { favorites: Array.isArray(o.favorites) ? o.favorites : [], playlists: Array.isArray(o.playlists) ? o.playlists : [] }
}

function serialize(t) {
	return {
		uid: t.uid, source: t.source, keyword: t.keyword, songid: t.songid,
		songMid: t.songMid, displayIndex: t.displayIndex, jooxIndex: t.jooxIndex,
		kugouPage: t.kugouPage, kugouIndex: t.kugouIndex, miguIndex: t.miguIndex,
		title: t.title, artist: t.artist, album: t.album, cover: t.cover,
		lrc: t.lrc || '', quality: t.quality || '', qualityLabel: t.qualityLabel || '',
		local: t.local ? true : false, src: t.local ? (t.src || '') : ''
	}
}
export function remember(t) {
	if (!t || !t.uid) return
	lib[t.uid] = serialize(t)
	writeJson(LIB_KEY, lib)
}
export function getTrack(uid) {
	const s = lib[uid]
	if (!s) return null
	return Object.assign({}, s, { detailsLoaded: false, audioUrl: null, src: s.local ? (s.src || '') : '' })
}
export function libHas(uid) { return !!lib[uid] }

// ---------- 本地音乐 → 第一屏歌单 ----------
// 「我的」页一键添加 / 导入的本地歌，同步进固定歌单「本地音乐」，第一屏「歌单」里直接能看到、能播
export function syncLocalPlaylist(songs) {
	const arr = Array.isArray(songs) ? songs : []
	// 先把磁盘上已有的曲库并回来，避免只写本地曲把在线曲库冲掉
	const stored = readJson(LIB_KEY, {}) || {}
	Object.keys(stored).forEach(k => { if (!lib[k]) lib[k] = stored[k] })
	const uids = []
	arr.forEach(s => {
		if (!s || !s.id || !s.src) return
		const uid = 'loc-' + s.id
		lib[uid] = {
			uid, local: true, source: 'local', src: s.src, title: s.title || '', artist: s.artist || '',
			album: s.album || '', cover: s.cover || '', lrc: s.lrc || '', duration: s.duration || 0,
			quality: '', qualityLabel: ''
		}
		uids.push(uid)
	})
	writeJson(LIB_KEY, lib)
	const list = readJson(PL_KEY, []) || []
	let i = list.findIndex(p => p.id === LOCAL_PL_ID)
	if (!uids.length) {
		if (i > -1) list.splice(i, 1)
	} else {
		if (i < 0) {
			list.unshift({ id: LOCAL_PL_ID, name: LOCAL_PL_NAME, tracks: [] })
			i = 0
		}
		list[i].name = LOCAL_PL_NAME
		list[i].tracks = uids
	}
	writeJson(PL_KEY, list)
	return list
}

// ---------- 网络 ----------
// 有的接口（QQ 的 s01s）按 UA 过滤：客户端默认 UA（okhttp/uni-app）会直接返回空数组，统一伪装成浏览器
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
function req(url, opt = {}) {
	// 老机器上 uni.request 偶尔既不回 success 也不回 fail，自己再兜一个超时
	return new Promise((resolve, reject) => {
		let done = false
		const timer = setTimeout(() => {
			if (done) return
			done = true
			reject(new Error('请求超时'))
		}, (opt.timeout || 12000) + 2000)
		uni.request({
			url,
			method: opt.method || 'GET',
			data: opt.data,
			header: Object.assign({ 'Accept': 'application/json, text/plain, */*', 'User-Agent': BROWSER_UA }, opt.header || {}),
			timeout: opt.timeout || 12000,
			dataType: 'text',
			success: res => {
				if (done) return
				done = true
				clearTimeout(timer)
				if (res.statusCode < 200 || res.statusCode >= 300) {
					reject(new Error('接口返回 ' + res.statusCode))
					return
				}
				let body = res.data
				if (opt.raw) { resolve(body); return }
				if (typeof body === 'string') {
					try { body = JSON.parse(body) } catch (e) { resolve(body); return }
				}
				resolve(body)
			},
			fail: err => {
				if (done) return
				done = true
				clearTimeout(timer)
				reject(new Error('网络请求失败 ' + ((err && (err.errMsg || err.message)) || '')))
			}
		})
	})
}
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' }
const NETEASE_H = Object.assign({ 'Referer': 'https://music.163.com/', 'Cookie': 'os=pc; appver=2.9.7' }, FORM)

// 部分安卓（MIUI / Android 9）会拦明文 http 的媒体流，统一升 https
function toHttps(u) { return u ? String(u).replace(/^http:\/\//i, 'https://') : u }
// 网易云官方外链会 302 到 http CDN，手机端 MediaPlayer 跟随后被拦；用公开转链直接拿 https CDN 地址。
// 注意顺序：injahow 现在常回落 30 秒试听（jd-musicrep-ts，只有几百 KB），qijieya 给的是完整文件，放前面
const NETEASE_PROXY = ['https://api.qijieya.cn/meting/?type=url&id=', 'https://api.injahow.cn/meting/?type=url&id=']
const AUDIO_UA = 'Mozilla/5.0 (Linux; Android 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80 Mobile Safari/537.36'
// 取一小段音频探一下这个地址到底能不能放（只认 2xx 且真音频的内容类型）
function probeAudio(url, timeout) {
	return new Promise(resolve => {
		let done = false
		const t = setTimeout(() => { if (!done) { done = true; resolve(false) } }, timeout || 7000)
		uni.request({
			url, method: 'GET', timeout: timeout || 7000,
			header: { Range: 'bytes=0-1023', 'User-Agent': AUDIO_UA },
			success: res => {
				if (done) return
				done = true; clearTimeout(t)
				const ct = String((res.header && (res.header['content-type'] || res.header['Content-Type'])) || '').toLowerCase()
				resolve(res.statusCode >= 200 && res.statusCode < 400 && /audio|octet-stream|mpegurl/.test(ct))
			},
			fail: () => { if (done) return; done = true; clearTimeout(t); resolve(false) }
		})
	})
}
// 按顺序试，返回第一个真能放的；都不行返回 null（最多探 maxProbe 个，别让用户干等）
async function pickPlayable(cands, maxProbe) {
	const cap = Math.min(cands.length, maxProbe || 4)
	for (let i = 0; i < cap; i++) {
		const u = cands[i] && cands[i][0]
		if (!u) continue
		if (await probeAudio(toHttps(u), 5000)) return [toHttps(u), cands[i][1], cands[i][2]]
	}
	return null
}
// 网易云专用：除了能放，还要求「文件总大小对得上歌长」，把 30 秒试听片段挡掉
function probeFull(url, timeout, minBytes) {
	return new Promise(resolve => {
		let done = false
		const t = setTimeout(() => { if (!done) { done = true; resolve(false) } }, timeout || 8000)
		uni.request({
			url, method: 'GET', timeout: timeout || 8000,
			header: { Range: 'bytes=0-1023', 'User-Agent': AUDIO_UA },
			success: res => {
				if (done) return
				done = true; clearTimeout(t)
				const h = res.header || {}
				const ct = String(h['content-type'] || h['Content-Type'] || '').toLowerCase()
				if (!(res.statusCode >= 200 && res.statusCode < 400 && /audio|octet-stream/.test(ct))) { resolve(false); return }
				const cr = String(h['content-range'] || h['Content-Range'] || '')
				const m = cr.match(/\/(\d+)\s*$/)
				const total = m ? +m[1] : Number(h['content-length'] || h['Content-Length'] || 0)
				resolve(!total || total >= minBytes)
			},
			fail: () => { if (done) return; done = true; clearTimeout(t); resolve(false) }
		})
	})
}

function inferQuality(url) {
	if (!url) return { tag: '', label: '' }
	const u = String(url).toLowerCase()
	if (/\.flac(\?|$)|\.wav(\?|$)|\.ape(\?|$)|lossless/.test(u)) return { tag: 'lossless', label: '无损' }
	if (/\.m4a(\?|$)|\.aac(\?|$)/.test(u)) return { tag: 'hq', label: 'HQ' }
	if (/\.ogg(\?|$)/.test(u)) return { tag: 'hq', label: 'OGG' }
	return { tag: 'std', label: 'MP3' }
}

// ---------- 网易云：官方公开接口（搜索 / 封面 / 歌词 / 外链） ----------
async function searchNetease(kw, limit) {
	const j = await req('https://music.163.com/api/search/get/web', {
		method: 'POST', data: { s: kw, type: 1, limit, offset: 0 }, header: NETEASE_H
	})
	const list = (j && j.result && j.result.songs) || []
	return list.map((it, idx) => ({
		uid: 'netease-' + it.id, source: 'netease', displayIndex: idx + 1, keyword: kw, songid: String(it.id),
		title: it.name || '', artist: (it.artists || []).map(a => a.name).join(' / '),
		album: (it.album && it.album.name) || '', duration: Math.round((it.duration || 0) / 1000),
		cover: null, audioUrl: null, lrc: '', detailsLoaded: false, quality: '', qualityLabel: ''
	}))
}
async function detailNetease(t) {
	if (!t.cover || !t.duration) {
		try {
			const d = await req('https://music.163.com/api/song/detail', { method: 'POST', data: { ids: '[' + t.songid + ']' }, header: NETEASE_H })
			const s = d && d.songs && d.songs[0]
			if (s) {
				t.cover = (s.album && s.album.picUrl) || t.cover
				if (!t.duration) t.duration = Math.round((s.duration || 0) / 1000)
			}
		} catch (e) {}
	}
	if (!t.lrc) {
		try {
			const d = await req('https://music.163.com/api/song/lyric', { method: 'POST', data: { id: t.songid, lv: 1, kv: 1, tv: -1 }, header: NETEASE_H })
			t.lrc = (d && d.lrc && d.lrc.lyric) || ''
		} catch (e) {}
	}
	t.audioUrl = null
	// 完整歌按 128kbps 约每秒 16KB；低于一半（8KB/s）基本就是 30 秒试听，宁可不播也不播半截
	const dur = Number(t.duration) || 0
	const minBytes = dur > 0 ? dur * 8000 : 700000
	const cands = NETEASE_PROXY.map(p => p + t.songid)
	cands.push('https://music.163.com/song/media/outer/url?id=' + t.songid + '.mp3')
	let picked = null
	for (let i = 0; i < cands.length; i++) {
		if (await probeFull(toHttps(cands[i]), 8000, minBytes)) { picked = cands[i]; break }
	}
	if (!picked) throw new Error('这首歌只有试听片段或暂不可播')
	t.audioUrl = toHttps(picked)
	t.quality = 'std'
	t.qualityLabel = 'MP3'
	t.detailsLoaded = true
}

// ---------- QQ ----------
// tang 这台机器的证书链不全，部分安卓（含本机）https 直接校验失败、http 反而通；两种协议都试一遍
const TANG = 'tang.api.s01s.cn/music_open_api.php'
async function tangReq(qs) {
	try {
		return await req('https://' + TANG + qs)
	} catch (e) {}
	return req('http://' + TANG + qs)
}
async function searchQQ(kw, limit) {
	const j = await tangReq('?msg=' + encodeURIComponent(kw) + '&type=json')
	const list = Array.isArray(j) ? j : (Array.isArray(j && j.data) ? j.data : [])
	return list.slice(0, limit).filter(it => it.song_mid).map((it, idx) => ({
		uid: 'qq-' + it.song_mid, source: 'qq', displayIndex: idx + 1, keyword: kw,
		songid: it.song_mid, songMid: it.song_mid, title: it.song_title || '', artist: it.singer_name || '',
		album: '', cover: null, audioUrl: null, lrc: '', detailsLoaded: false, quality: '', qualityLabel: ''
	}))
}
async function detailQQ(t) {
	const d = await tangReq('?msg=' + encodeURIComponent(t.keyword || '') + '&type=json&mid=' + encodeURIComponent(t.songMid || t.songid))
	if (!d || typeof d !== 'object' || !d.song_mid) throw new Error('QQ 详情拿不到')
	const raw = [
		[d.song_play_url_hq, 'hq', 'HQ'], [d.song_play_url_standard, 'std', '标准'], [d.song_play_url_fq, 'low', '低'],
		[d.song_play_url_sq, 'lossless', '无损'], [d.song_play_url_pq, 'lossless', '无损'],
		[d.song_play_url_accom, 'hq', 'OGG'], [d.song_play_url, '', '']
	].filter(c => c[0])
	if (!raw.length) throw new Error('QQ 这首歌没有可用的播放地址')
	// 同一首的每个音质都给出 http / https 两种写法（qqmusic 的 CDN 有的机器认 http，有的只认 https）
	const cands = []
	raw.forEach(c => {
		const u = String(c[0])
		cands.push([u, c[1], c[2]])
		const alt = u.replace(/^http:\/\//i, 'https://')
		if (alt !== u) cands.push([alt, c[1], c[2]])
	})
	const best = await pickPlayable(cands, 6) || [raw[0][0], raw[0][1], raw[0][2]]
	t.title = d.song_title || d.song_name || t.title
	t.artist = d.singer_name || t.artist
	t.album = d.album_name || d.album_title || t.album
	t.cover = toHttps(d.album_pic || d.singer_pic || t.cover)
	t.audioUrl = best[0]
	t.lrc = d.song_lyric || d.lyric || t.lrc
	t.quality = best[1] || inferQuality(t.audioUrl).tag
	t.qualityLabel = best[2] || inferQuality(t.audioUrl).label
	t.detailsLoaded = true
}

// ---------- 酷我 ----------
// 酷我官方歌词接口返回 [{time:'秒', lineLyric:'词'}]，转成标准 LRC 时间轴
function lrcFromList(list) {
	if (!Array.isArray(list) || !list.length) return ''
	const pad = (n, w) => { let s = String(n); while (s.length < w) s = '0' + s; return s }
	return list.map(it => {
		const s = Number(it.time) || 0
		const mm = pad(Math.floor(s / 60), 2)
		const ss = pad((s % 60).toFixed(2), 5)
		return '[' + mm + ':' + ss + ']' + (it.lineLyric || '')
	}).join('\n')
}
async function searchKuwo(kw, limit) {
	const j = await req('https://oiapi.net/api/Kuwo?msg=' + encodeURIComponent(kw) + '&page=1&limit=' + limit)
	const d = j && j.data
	const list = Array.isArray(d) ? d : ((d && Array.isArray(d.items)) ? d.items : [])
	return list.filter(it => it.rid).map((it, idx) => ({
		uid: 'kuwo-' + it.rid, source: 'kuwo', displayIndex: idx + 1, keyword: kw, songid: String(it.rid),
		title: it.song || '', artist: it.singer || '', album: it.album || '', duration: Number(it.time) || 0,
		cover: it.picture || null, audioUrl: null, lrc: '', detailsLoaded: false, quality: '', qualityLabel: ''
	}))
}
async function detailKuwo(t) {
	const j = await req('https://oiapi.net/api/Kuwo?msg=' + encodeURIComponent(t.keyword || '') + '&n=' + (t.displayIndex || 1) + '&br=1')
	const d = j && j.data
	if (!d || Array.isArray(d)) throw new Error('酷我详情拿不到')
	t.title = d.song || t.title
	t.artist = d.singer || t.artist
	t.album = d.album || t.album
	t.cover = d.picture || t.cover
	// 工程默认禁止明文流量（新系统会拦 http），酷我给的是 http 直链，换成 https 同路径
	t.audioUrl = String(d.url || t.audioUrl || '').replace(/^http:\/\//i, 'https://') || null
	t.lrc = d.lyric || d.lyrics || t.lrc
	// oiapi 的详情不带歌词：先走酷我官方歌词接口，拿不到再按歌名+歌手去网易云兜底
	if (!t.lrc) {
		const rid = String(d.rid || t.songid || '').replace(/\D/g, '')
		if (rid) {
			try {
				const lj = await req('https://kuwo.cn/openapi/v1/www/lyric/getlyric?musicId=' + rid, { header: { Referer: 'https://kuwo.cn/' } })
				t.lrc = lrcFromList(lj && lj.data && lj.data.lrclist) || ''
			} catch (e) {}
		}
	}
	if (!t.lrc) {
		try {
			const s = await req('https://music.163.com/api/search/get/web', {
				method: 'POST', data: { s: (t.title || '') + ' ' + (t.artist || ''), type: 1, limit: 1, offset: 0 }, header: NETEASE_H
			})
			const id = s && s.result && s.result.songs && s.result.songs[0] && s.result.songs[0].id
			if (id) {
				const lj = await req('https://music.163.com/api/song/lyric', { method: 'POST', data: { id, lv: 1, kv: 1, tv: -1 }, header: NETEASE_H })
				t.lrc = (lj && lj.lrc && lj.lrc.lyric) || ''
			}
		} catch (e) {}
	}
	const qtext = ((d.level || '') + ' ' + (d.format || '')).toLowerCase()
	if (/lossless|无损|flac|wav|ape|alac/.test(qtext)) {
		t.quality = 'lossless'
		t.qualityLabel = '无损 ' + (d.format || '').toUpperCase()
	} else {
		const q = inferQuality(t.audioUrl)
		t.quality = q.tag
		t.qualityLabel = (d.level || '') + ' ' + q.label
	}
	t.detailsLoaded = true
}

// ---------- JOOX ----------
async function searchJoox(kw, limit) {
	const j = await req('https://apicx.asia/api/joox_music?msg=' + encodeURIComponent(kw) + '&token=' + JOOX_TOKEN + '&br=' + JOOX_BR)
	const songs = (j && j.code === 200 && j.data && Array.isArray(j.data.songs)) ? j.data.songs : []
	return songs.slice(0, limit).map((it, idx) => ({
		uid: 'joox-' + (it.songmid || it['歌曲ID'] || idx + 1), source: 'joox', displayIndex: idx + 1,
		jooxIndex: idx + 1, keyword: kw, songid: String(it['歌曲ID'] || ''), songMid: it.songmid || '',
		title: it['歌曲名称'] || '', artist: it['歌手'] || '', album: it['专辑'] || '', duration: it['时长'] || '',
		cover: null, audioUrl: null, lrc: it['歌词内容'] || '', detailsLoaded: false, quality: '', qualityLabel: ''
	}))
}
async function detailJoox(t) {
	const j = await req('https://apicx.asia/api/joox_music?msg=' + encodeURIComponent(t.keyword || '') + '&n=' + (t.jooxIndex || 1) + '&token=' + JOOX_TOKEN + '&br=' + JOOX_BR)
	if (!j || j.code !== 200 || !j.data) throw new Error('JOOX 详情拿不到')
	const d = j.data
	const links = d['播放链接'] || {}
	const order = ['Atmos全景声', '无损FLAC', 'Hi-Res无损', '母带无损', 'OGG 320', 'MP3 320', 'AAC 192', 'OGG 192', 'MP3 128', 'AAC 96', 'AAC 48']
	let pick = null
	for (const name of order) { if (links[name]) { pick = { url: links[name], name }; break } }
	t.title = d['歌曲名称'] || t.title
	t.artist = d['歌手'] || t.artist
	t.album = d['专辑'] || t.album
	t.lrc = d['歌词内容'] || t.lrc
	t.audioUrl = pick ? pick.url : t.audioUrl
	if (pick) {
		if (/无损|FLAC|Atmos|Hi-Res/i.test(pick.name)) { t.quality = 'lossless'; t.qualityLabel = '无损' }
		else {
			const m = pick.name.match(/(\d+)\s*$/)
			t.quality = m ? m[1] + 'k' : 'std'
			t.qualityLabel = m ? m[1] + 'K' : pick.name
		}
	}
	t.detailsLoaded = true
}

// ---------- 酷狗（残像接口：搜索列表 + 按序号取直链和歌词） ----------
async function searchKugou(kw, limit) {
	const want = Math.max(1, Number(limit) || 10)
	const pages = Math.min(4, Math.ceil(want / 20))
	const out = []
	for (let p = 1; p <= pages; p++) {
		const j = await req(APICX + 'kugou.music?name=' + encodeURIComponent(kw) + '&page=' + p + '&token=' + APICX_TOKEN)
		if (!j || j.code !== 200 || !j.data) throw new Error((j && j.msg) || '酷狗接口没返回')
		const list = j.data['歌曲列表'] || []
		list.forEach(it => {
			if (!it || !it.song_hash) return
			out.push({
				uid: 'kugou-' + it.song_hash, source: 'kugou', keyword: kw, songid: it.song_hash,
				kugouPage: p, kugouIndex: it.index, displayIndex: out.length + 1,
				title: it.song_name || it.name || '', artist: it.artist || '', album: it.album || '',
				duration: Number(it.duration_seconds) || 0, cover: it.cover || null,
				audioUrl: null, lrc: '', detailsLoaded: false, quality: '', qualityLabel: ''
			})
		})
		if (!list.length) break
	}
	return out.slice(0, want)
}
async function detailKugou(t) {
	const u = APICX + 'kugou.music?name=' + encodeURIComponent(t.keyword || '') + '&page=' + (t.kugouPage || 1)
		+ '&n=' + (t.kugouIndex || 1) + '&br=HQ&token=' + APICX_TOKEN
	const j = await req(u)
	const d = j && j.data
	if (!d) throw new Error((j && j.msg) || '酷狗详情拿不到')
	if (!d['播放链接']) throw new Error(d['歌词状态'] || '这首酷狗没有可用音源')
	t.title = d['歌曲名'] || t.title
	t.artist = d['歌手'] || t.artist
	t.album = d['专辑'] || t.album
	t.cover = d['封面'] || t.cover
	t.lrc = d['歌词'] || t.lrc
	// 酷狗直链给的是 http，手机上系统会拦明文媒体流，统一升成 https（同域实测可用）
	t.audioUrl = String(d['播放链接']).replace(/^http:\/\//i, 'https://')
	const q = String(d['音质'] || '')
	if (/无损|flac|hi-?res/i.test(q)) { t.quality = 'lossless'; t.qualityLabel = '无损' }
	else {
		const br = q.match(/(\d{3})/)
		if (br) { t.quality = Number(br[1]) >= 320 ? 'hq' : 'std'; t.qualityLabel = br[1] + 'K' }
		else { const iq = inferQuality(t.audioUrl); t.quality = iq.tag; t.qualityLabel = iq.label }
	}
	t.detailsLoaded = true
}

// ---------- 咪咕（残像接口：一次给整页列表，按 n 取直链和歌词） ----------
function mmssToSec(s) {
	const m = String(s || '').match(/^(\d+):(\d+)$/)
	return m ? Number(m[1]) * 60 + Number(m[2]) : 0
}
async function searchMigu(kw, limit) {
	const j = await req(APICX + 'migu?gm=' + encodeURIComponent(kw) + '&br=HQ&token=' + APICX_TOKEN)
	if (!j || j.code !== 200) throw new Error((j && j.msg) || '咪咕接口没返回')
	const list = Array.isArray(j.data) ? j.data : []
	return list.slice(0, Number(limit) || 10).map((it, idx) => ({
		uid: 'migu-' + (it.id || idx), source: 'migu', keyword: kw, songid: String(it.id || ''),
		miguIndex: it.n || (idx + 1), displayIndex: idx + 1,
		title: it.title || '', artist: it.singer || '', album: it.album || '',
		duration: mmssToSec(it.duration), cover: it.artwork || null,
		audioUrl: null, lrc: '', detailsLoaded: false, quality: '', qualityLabel: ''
	}))
}
async function detailMigu(t) {
	const u = APICX + 'migu?gm=' + encodeURIComponent(t.keyword || '') + '&n=' + (t.miguIndex || 1) + '&br=HQ&token=' + APICX_TOKEN
	const j = await req(u)
	const d = j && j.data
	if (!d) throw new Error((j && j.msg) || '咪咕详情拿不到')
	if (!d.url) throw new Error('这首咪咕没有可用音源')
	t.title = d.title || t.title
	t.artist = d.singer || t.artist
	t.album = d.album || t.album
	t.cover = d.artwork || t.cover
	t.lrc = d.lyric || t.lrc
	t.audioUrl = d.url
	const q = String(d.quality || '')
	const br = String(d.bitrate || '').match(/(\d{3})/)
	if (/无损|flac|hi-?res/i.test(q)) { t.quality = 'lossless'; t.qualityLabel = '无损' }
	else if (br) { t.quality = Number(br[1]) >= 320 ? 'hq' : 'std'; t.qualityLabel = br[1] + 'K' }
	else { t.quality = 'std'; t.qualityLabel = q || 'MP3' }
	t.detailsLoaded = true
}

const SEARCHERS = { netease: searchNetease, qq: searchQQ, kugou: searchKugou, kuwo: searchKuwo, migu: searchMigu, joox: searchJoox }
const DETAILERS = { netease: detailNetease, qq: detailQQ, kugou: detailKugou, kuwo: detailKuwo, migu: detailMigu, joox: detailJoox }

// ---------- 聚合搜索 ----------
// opts: { enabled: {key:bool}, limits: {key:n}, prev: [旧结果] }
// 返回 { results, counts, noMore }
export async function searchAll(kw, opts) {
	const k = String(kw || '').trim()
	const enabled = opts.enabled || {}
	const limits = opts.limits || {}
	const prev = opts.prev || []
	const on = SOURCES.filter(s => enabled[s.key]).map(s => s.key)
	if (!k || !on.length) return { results: prev, counts: {}, noMore: true }
	const jobs = on.map(key => {
		const fn = SEARCHERS[key]
		return fn(k, limits[key] || 10).then(list => ({ key, list })).catch(e => ({ key, list: [], err: e }))
	})
	const outs = await Promise.all(jobs)
	const counts = {}
	const seen = {}
	const all = []
	prev.forEach(t => { seen[t.uid] = 1 })
	outs.forEach(o => {
		counts[o.key] = o.list.length
		o.list.forEach(t => { if (!seen[t.uid]) { seen[t.uid] = 1; all.push(t) } })
	})
	// 交错排列：各源第 1 首排前面，再各源第 2 首……
	all.sort((a, b) => (a.displayIndex - b.displayIndex) || (SRC_INDEX[a.source] - SRC_INDEX[b.source]))
	const results = prev.concat(all)
	// 封面同样避免 http（部分 ROM 会拦明文图）
	results.forEach(t => { if (t.cover && /^http:\/\//i.test(t.cover)) t.cover = t.cover.replace(/^http:\/\//i, 'https://') })
	const noMore = on.every(key => (counts[key] || 0) === 0) || on.every(key => (limits[key] || 10) >= MAX_LIMIT)
	return { results, counts, noMore }
}

export async function ensureDetails(t) {
	if (t.detailsLoaded && t.audioUrl) return t
	await DETAILERS[t.source](t)
	if (!t.audioUrl) throw new Error('这首歌没有可用的播放地址')
	return t
}

// 交给播放内核的「重新解析直链」：直链过期 / 播放报错时再取一次
export function resolveMsSrc(song) {
	const base = getTrack(song.id) || song
	const t = Object.assign({}, base, { detailsLoaded: false, audioUrl: null })
	return ensureDetails(t).then(x => {
		remember(x)
		return { src: x.audioUrl, lrc: x.lrc || '', cover: x.cover || '' }
	})
}

// ---------- 歌单 ----------
export function newPlaylist(list, name) {
	const p = { id: 'pl_' + Date.now().toString(36), name: String(name || '新歌单').slice(0, 20), tracks: [] }
	list.unshift(p)
	savePlaylists(list)
	return p
}
export function deletePlaylist(list, id) {
	const i = list.findIndex(p => p.id === id)
	if (i > -1) list.splice(i, 1)
	savePlaylists(list)
}
export function addToPlaylist(list, p, uid, track) {
	if (p.tracks.indexOf(uid) > -1) return false
	if (track) remember(track)
	p.tracks.push(uid)
	savePlaylists(list)
	return true
}
export function removeFromPlaylist(list, p, uid) {
	const i = p.tracks.indexOf(uid)
	if (i > -1) p.tracks.splice(i, 1)
	savePlaylists(list)
}
export function exportPlaylist(p) {
	const tracks = p.tracks.map(u => lib[u]).filter(Boolean)
	return JSON.stringify({ app: 'muse-ms', name: p.name, tracks })
}
export function importPlaylist(list, text) {
	const d = JSON.parse(text)
	if (!d || !Array.isArray(d.tracks)) throw new Error('不是歌单数据')
	const p = newPlaylist(list, d.name ? d.name + ' · 导入' : '导入歌单')
	d.tracks.forEach(s => {
		if (!s || !s.uid) return
		if (!lib[s.uid]) lib[s.uid] = s
		p.tracks.push(s.uid)
	})
	writeJson(LIB_KEY, lib)
	savePlaylists(list)
	return p
}
