// 在线音乐源：双层兜底
//   1) 网易云官方 web 接口（搜索 / 歌词）+ meting 直链（音频流）—— 2026-12 实测可用，不需要 key
//   2) 老的 GD 聚合接口 —— 仍然留着当备用，它挂的时候不至于整个在线音乐不可用
// 说明：meting 直链是 https 的音频流（audio/mpeg），播放器直接吃，不会再撞明文流量限制。
const CONF_KEY = 'muse_source_conf'
import { mvMirrors } from './libs.js'

// 预置：优先网易云官方接口
export const DEFAULT_CONF = {
	enabled: true,
	base: 'https://music-api.gdstudio.xyz/api.php',
	source: 'auto',
	br: 320
}

export const SOURCES = [
	{ v: 'auto', t: '多源自动' },
	{ v: 'netease', t: '网易云' },
	{ v: 'gd', t: 'GD 音乐台' }
]

export function getSourceConf() {
	let c = null
	try {
		c = uni.getStorageSync(CONF_KEY)
	} catch (e) {
		c = null
	}
	if (!c || typeof c !== 'object') return Object.assign({}, DEFAULT_CONF)
	const out = Object.assign({}, DEFAULT_CONF, c)
	out.br = Number(out.br) || 320
	// 老版本存的是单一「网易云 / Joox」，升级后统一兼容
	if (!c.v) out.source = DEFAULT_CONF.source
	if (!SOURCES.some(s => s.v === out.source)) out.source = DEFAULT_CONF.source
	return out
}

export function saveSourceConf(patch) {
	const c = Object.assign(getSourceConf(), patch)
	c.v = 1
	uni.setStorageSync(CONF_KEY, c)
	return c
}

function sleep(ms) {
	return new Promise(r => setTimeout(r, ms))
}

const NET_BASE = 'https://music.163.com'
// meting 直链镜像：按顺序试，前一个不通就用下一个。
// 有哪些镜像、开不开，在「我的 → 资源库 → MV 音乐源」里配（utils/libs.js）。
// 只在第一次取直链时读一次本机配置，之后走内存缓存，避免请求路径上反复做同步存储读取。
const METING_FALLBACK = [
	'https://api.injahow.cn/meting/',
	'https://api.qijieya.cn/meting/'
]
let metingCache = null

function metingList() {
	if (metingCache && metingCache.length) return metingCache
	let list = []
	try {
		list = mvMirrors()
	} catch (e) {}
	metingCache = list.length ? list : METING_FALLBACK
	return metingCache
}

function once(url, timeout = 20000, header) {
	return new Promise((resolve, reject) => {
		const t0 = Date.now()
		let settled = false
		// 自己的看门狗：部分机型上 uni.request 内置 timeout 不回调，
		// 请求会一直挂着，界面就永远停在「搜索中…」
		const timer = setTimeout(() => {
			if (settled) return
			settled = true
			console.log('[source] WATCHDOG', (Date.now() - t0) + 'ms', url)
			// 注意：这里绝对不能手工 abort —— 这些机型上 abort() 是会卡住的同步桥调用，
			// 一卡整个 JS 线程就冻住，界面永远停在「搜索中」。直接判超时放行即可，请求自己挂着无所谓。
			const err = new Error('请求超时，换个网络再试')
			err.status = 0
			reject(err)
		}, Math.max(3000, timeout) + 1500)
		const done = () => {
			if (settled) return false
			settled = true
			clearTimeout(timer)
			return true
		}
		const finish = (code, text) => {
			if (!done()) return
			if (code >= 200 && code < 300) {
				let data = text
				if (typeof text === 'string') {
					try {
						data = JSON.parse(text)
					} catch (e) {
						data = text
					}
				}
				resolve(data)
			} else {
				const err = new Error('接口返回 ' + code + (text ? ' · ' + String(text).slice(0, 60) : ''))
				err.status = code
				console.log('[source] HTTP', code, String(text || '').slice(0, 120), url)
				reject(err)
			}
		}
		// 统一走 uni.request：它在部分机型上会「不回调」，所以上面挂了不看门狗兜底；
		// 但绝不能用 plus.net.XMLHttpRequest —— 那个是同步桥调用，请求一挂连 JS 线程一起冻住。
		const task = uni.request({
			url,
			method: 'GET',
			timeout,
			header: header || {},
			success: res => {
				if (!done()) return
				if (res.statusCode >= 200 && res.statusCode < 300) {
					resolve(res.data)
				} else {
					let body = ''
					try {
						body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data || '')
					} catch (e2) {
						body = ''
					}
					const err = new Error('接口返回 ' + res.statusCode + (body ? ' · ' + body.slice(0, 60) : ''))
					err.status = res.statusCode
					console.log('[source] HTTP', res.statusCode, body.slice(0, 120), url)
					reject(err)
				}
			},
			fail: e => {
				if (!done()) return
				const m = (e && e.errMsg) || ''
				const err = /timeout/i.test(m) ? new Error('请求超时，换个网络再试') : new Error('网络请求失败，检查一下网络连接')
				err.status = 0
				reject(err)
			}
		})
	})
}

// 聚合接口偶尔 502/503，做了退避重试；同一 IP 被限流时全局歇一会儿
let pausedUntil = 0

async function pace() {
	while (Date.now() < pausedUntil) await sleep(400)
}

async function request(url, timeout = 20000, tries = 3, header) {
	let last = null
	for (let i = 0; i < tries; i++) {
		await pace()
		try {
			const data = await once(url, timeout, header)
			await sleep(100)
			return data
		} catch (e) {
			last = e
			const code = e && e.status
			if (code && code >= 400 && code < 500) {
				if (code === 429) pausedUntil = Math.max(pausedUntil, Date.now() + 2500)
				throw e
			}
			if (code === 502 || code === 503) pausedUntil = Math.max(pausedUntil, Date.now() + 1200)
			if (i < tries - 1) await sleep(Math.min(4000, 600 * Math.pow(2, i)))
		}
	}
	throw last || new Error('网络请求失败，检查一下网络连接')
}

function q(base, params) {
	const qs = Object.keys(params)
		.filter(k => params[k] !== undefined && params[k] !== '')
		.map(k => k + '=' + encodeURIComponent(params[k]))
		.join('&')
	return base + (base.indexOf('?') > -1 ? '&' : '?') + qs
}

export const SRC_LABEL = {
	netease: '网易云',
	gd: 'GD音乐台'
}

export const AUTO_ORDER = ['netease', 'gd']

// 归一化：去掉括号备注、标点空白，转小写，用于判重和匹配
function normText(text) {
	const raw = String(text || '').toLowerCase()
	const stripped = raw
		.replace(/[（(【[].*?[)）】\]]/g, '')
		.replace(/[\s\-—_·・'"‘’“”!！?？.,，。&＆+]/g, '')
	return stripped || raw.replace(/[\s\-—_·・'"‘’“”!！?？.,，。&＆+]/g, '')
}

function httpsPic(u) {
	const s = String(u || '')
	if (!s) return ''
	return s.indexOf('http://') === 0 ? 'https://' + s.slice(7) : s
}

// ---------------- 网易云官方接口 ----------------

async function neteaseSearch(kw, count, page) {
	const limit = Math.max(1, Math.min(50, count || 20))
	const offset = (Math.max(1, page || 1) - 1) * limit
	const data = await request(
		q(NET_BASE + '/api/search/get/web', { s: kw, type: 1, limit, offset }),
		12000,
		2
	)
	const songs = data && data.result && data.result.songs
	if (!Array.isArray(songs)) throw new Error('网易云没返回搜索结果')
	return songs.map(it => {
		const artists = Array.isArray(it.artists) ? it.artists.map(a => a && a.name).filter(Boolean) : []
		const album = (it.album && it.album.name) || ''
		const pic = httpsPic((it.album && (it.album.picUrl || it.album.blurPicUrl)) || '')
		return {
			id: 'online_netease_' + it.id,
			title: it.name || '未知歌曲',
			artist: artists.join(' / '),
			album,
			tag: '在线',
			srcLabel: SRC_LABEL.netease,
			cover: pic,
			online: true,
			source: 'netease',
			srcId: it.id,
			urlId: it.id,
			lyricId: it.id,
			picId: pic,
			// 秒；用来判断拿到的地址是不是 30 秒试听片段
			dur: Math.round((Number(it.duration) || 0) / 1000)
		}
	})
}

// ---------------- 酷我：完整音源（首选） ----------------
// 网易云的版权/会员歌，meting 只给 30 秒试听；酷我这边同一首歌往往能拿到整首 mp3，
// 所以在线歌播放时先去酷我按「歌名 + 歌手」找一遍，找到了就用它的直链。
const KUWO_SEARCH = 'https://search.kuwo.cn/r.s'
const KUWO_ANTI = 'https://antiserver.kuwo.cn/anti.s'

// 酷我返回的是单引号伪 JSON，且带 &nbsp;，直接 JSON.parse 会炸；这里先松一层再解析
function looseJson(txt) {
	let s = String(txt || '').replace(/&nbsp;/g, ' ').trim()
	if (!s) return null
	try {
		return JSON.parse(s)
	} catch (e) {}
	try {
		s = s.replace(/\\'/g, '\u0001').replace(/'/g, '"').replace(/\u0001/g, "'")
		return JSON.parse(s)
	} catch (e) {}
	return null
}

function kuwoClean(t) {
	return String(t || '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

async function kuwoSearch(kw, count, page) {
	const data = await request(
		q(KUWO_SEARCH, {
			all: kw,
			ft: 'music',
			itemset: 'web_2013',
			client: 'kt',
			pn: Math.max(0, (page || 1) - 1),
			rn: Math.max(1, Math.min(30, count || 10)),
			rformat: 'json',
			encoding: 'utf8'
		}),
		12000,
		2
	)
	const obj = typeof data === 'string' ? looseJson(data) : data
	const arr = (obj && obj.abslist) || []
	return arr
		.map(it => {
			const rid = String(it.MUSICRID || it.DC_TARGETID || '').replace(/^MUSIC_/i, '')
			if (!/^\d+$/.test(rid)) return null
			return {
				rid,
				title: kuwoClean(it.SONGNAME || it.NAME),
				artist: kuwoClean(it.ARTIST),
				album: kuwoClean(it.ALBUM),
				dur: Number(it.DURATION) || 0
			}
		})
		.filter(Boolean)
}

// rid → 可播放的整首 mp3 地址
async function kuwoUrl(rid) {
	const txt = await request(
		q(KUWO_ANTI, { type: 'convert_url', format: 'mp3', response: 'url', rid: 'MUSIC_' + rid }),
		12000,
		2
	)
	const url = String(typeof txt === 'string' ? txt : '').trim()
	if (!/^https?:\/\//i.test(url)) throw new Error('酷我没给出可播放地址')
	return url.replace(/^http:\/\//i, 'https://')
}

// 找过的结果记一下，同一首歌来回播不用每次再搜
const kuwoRidCache = {}
function kuwoCacheKey(song) {
	return normText(song.title) + '|' + normText(song.artist)
}

async function kuwoFindRid(song) {
	const key = kuwoCacheKey(song)
	if (kuwoRidCache[key] !== undefined) return kuwoRidCache[key]
	const kw = [song.title, String(song.artist || '').replace(/\s*\/\s*/g, ' ')].join(' ').trim()
	let rid = ''
	try {
		const list = await kuwoSearch(kw, 10, 1)
		const best = pickBest(song, list.map(it => Object.assign({}, it, { title: it.title, artist: it.artist })))
		if (best) rid = best.rid
	} catch (e) {}
	kuwoRidCache[key] = rid
	return rid
}

// 试听片段探测：拿 1 个字节，看服务器给的总长度够不够整首
// （128k 约 16KB/秒，低于 9KB/秒 基本就是 30 秒试听）
function probeBytes(url) {
	return new Promise(resolve => {
		let settled = false
		const t = setTimeout(() => {
			if (settled) return
			settled = true
			resolve(0)
		}, 4000)
		try {
			uni.request({
				url,
				method: 'GET',
				header: { Range: 'bytes=0-1' },
				timeout: 4000,
				success: res => {
					if (settled) return
					settled = true
					clearTimeout(t)
					let total = 0
					const h = res.header || {}
					const key = Object.keys(h).find(k => k.toLowerCase() === 'content-range')
					const cr = key ? String(h[key]) : ''
					const m = cr.match(/\/(\d+)\s*$/)
					if (m) total = Number(m[1]) || 0
					resolve(total)
				},
				fail: () => {
					if (settled) return
					settled = true
					clearTimeout(t)
					resolve(0)
				}
			})
		} catch (e) {
			settled = true
			clearTimeout(t)
			resolve(0)
		}
	})
}

// 音频直链：先用酷我整首，再用 meting 兜底；每一条都验一下是不是试听片段
async function neteaseUrl(song) {
	const dur = Number(song.dur) || 0
	const cands = []
	try {
		const rid = await kuwoFindRid(song)
		if (rid) cands.push(await kuwoUrl(rid))
	} catch (e) {}
	const id = song.urlId || song.srcId
	metingList().forEach(base => {
		cands.push(q(base, { type: 'url', id, server: 'netease' }))
	})
	if (!cands.length) throw new Error('没有可用的音源地址')

	let first = ''
	for (const u of cands) {
		if (!first) first = u
		// 知道这首歌多长时，才值得花一次探测去排掉 30 秒试听
		if (dur < 40) return u
		const total = await probeBytes(u)
		if (!total) return u
		if (total / dur >= 9000) return u
		console.log('[source] 试听片段已跳过', total, dur, u.slice(0, 60))
	}
	// 全是片段也只能先给第一个，至少能响
	return first
}

async function neteaseLyric(song) {
	const data = await request(
		q(NET_BASE + '/api/song/lyric', { id: song.lyricId || song.srcId, lv: 1, kv: 1, tv: -1 }),
		10000,
		2
	)
	if (data && data.lrc && typeof data.lrc.lyric === 'string') return data.lrc.lyric
	return ''
}

// ---------------- GD 聚合接口（备用） ----------------

async function gdSearch(kw, count, page, conf) {
	const data = await request(
		q(conf.base, { types: 'search', source: 'netease', name: kw, count: count || 20, pages: page || 1 })
	)
	if (!Array.isArray(data)) throw new Error((data && data.msg) || '接口没有返回结果')
	return data.map(it => {
		const own = 'netease'
		return {
			id: 'online_gd_' + it.id,
			title: it.name || '未知歌曲',
			artist: Array.isArray(it.artist) ? it.artist.join(' / ') : (it.artist || ''),
			album: it.album || '',
			tag: '在线',
			srcLabel: SRC_LABEL.gd,
			cover: '',
			online: true,
			source: 'gd',
			srcId: it.id,
			urlId: it.url_id || it.id,
			lyricId: it.lyric_id || it.id,
			picId: it.pic_id || ''
		}
	})
}

async function gdUrl(song, conf) {
	const res = await request(q(conf.base, { types: 'url', source: 'netease', id: song.urlId, br: conf.br }), 20000, 2)
	if (res && res.url) return res.url
	throw new Error('这个音源没给出可播放地址，换一首或换个音源试试')
}

async function gdLyric(song, conf) {
	const res = await request(q(conf.base, { types: 'lyric', source: 'netease', id: song.lyricId }), 15000, 2)
	if (res && typeof res.lyric === 'string') return res.lyric
	if (typeof res === 'string') return res
	return ''
}

// ---------------- 搜索入口 ----------------

async function searchByProvider(src, kw, count, page, conf) {
	if (src === 'netease') return neteaseSearch(kw, count, page)
	if (src === 'gd') return gdSearch(kw, count, page, conf)
	throw new Error('未知音源')
}

export async function searchSource(keyword, opts = {}) {
	const kw = String(keyword || '').trim()
	if (!kw) return []
	const conf = Object.assign(getSourceConf(), opts)
	const count = opts.count || 20
	const order = conf.source === 'auto'
		? AUTO_ORDER.slice()
		: [conf.source].concat(AUTO_ORDER.filter(s => s !== conf.source))
	const seen = {}
	const out = []
	let firstErr = null

	for (const src of order) {
		try {
			const list = await searchByProvider(src, kw, count, opts.page || 1, conf)
			list.forEach(s => {
				const key = normText(s.title) + '|' + normText(s.artist)
				if (!seen[key]) {
					seen[key] = 1
					out.push(s)
				}
			})
			if (conf.source !== 'auto' && out.length) break
			// 多源自动时，第一个源有结果够用就不再打第二个（省时间、少触发限流）
			if (out.length >= Math.min(count, 10)) break
		} catch (e) {
			if (!firstErr) firstErr = e
		}
	}

	if (!out.length && firstErr) throw firstErr
	return out
}

// 按「歌名 + 歌手」在候选里挑最像的一个，避免解析到翻唱/同名歌
function pickBest(song, list) {
	const wantName = normText(song.title)
	const wantArtists = String(song.artist || '')
		.split('/')
		.map(s => normText(s))
		.filter(Boolean)
	let best = null
	let bestScore = 0

	list.forEach(it => {
		const name = normText(it.title)
		if (!name) return
		const nameExact = name === wantName
		const nameClose = nameExact || name.includes(wantName) || wantName.includes(name)
		if (!nameClose) return
		let score = nameExact ? 2 : 1
		if (wantArtists.length) {
			const hay = normText(it.artist)
			const hit = wantArtists.some(a => a && hay && (hay.includes(a) || a.includes(hay)))
			if (hit) score += 1
			else if (!nameExact) return
		}
		if (score > bestScore) {
			best = it
			bestScore = score
		}
	})
	return best
}

// 取某一首的播放地址 + 歌词 + 封面
async function fetchBy(song, conf) {
	let src = ''
	if (song.source === 'gd') src = await gdUrl(song, conf)
	else src = await neteaseUrl(song)
	if (!src) throw new Error('这个音源没给出可播放地址，换一首或换个音源试试')

	let lrc = ''
	try {
		lrc = song.source === 'gd' ? await gdLyric(song, conf) : await neteaseLyric(song)
	} catch (e) {}
	if (!lrc && song.source === 'netease') {
		// 官方歌词接口偶尔抽风，再兜一次 GD
		try {
			lrc = await gdLyric(song, conf)
		} catch (e) {}
	}

	return Object.assign({}, song, { src, cover: song.cover || '', lrc: lrc || song.lrc || '' })
}

// 播放前解析：先用这首歌自己的源；播不了就按歌名+歌手去其它源再找一遍
export async function resolveOnline(song, opts = {}) {
	const conf = Object.assign(getSourceConf(), opts)
	try {
		return await fetchBy(song, conf)
	} catch (e) {
		const query = [song.title, String(song.artist || '').replace(/\s*\/\s*/g, ' ')].join(' ').trim()
		const order = [song.source].concat(AUTO_ORDER.filter(s => s !== song.source))
		for (const src of order) {
			try {
				const list = await searchSource(query, Object.assign({}, conf, { source: src, count: 5 }))
				const cands = list.filter(it => !(it.source === song.source && String(it.srcId) === String(song.srcId)))
				const best = pickBest(song, cands)
				if (!best) continue
				const full = await fetchBy(best, conf)
				return Object.assign(full, {
					id: song.id,
					title: song.title,
					artist: song.artist,
					cover: full.cover || song.cover || ''
				})
			} catch (e2) {}
		}
		throw e
	}
}

// 设置页的「测试」：搜一个关键词，看能不能拿到结果
export async function testSource(patch = {}) {
	const conf = Object.assign(getSourceConf(), patch)
	const list = await searchSource('晴天', Object.assign({}, conf, { count: 3 }))
	return list.length
}

// ---------- 在线歌单持久化 ----------
// 只存「怎么找到这首歌」的字段，播放地址和歌词每次播放时重新取
const LIB_KEY = 'muse_online_songs'

function slim(song) {
	return {
		id: song.id,
		title: song.title,
		artist: song.artist || '',
		album: song.album || '',
		tag: '在线',
		online: true,
		source: song.source,
		srcId: song.srcId,
		urlId: song.urlId,
		lyricId: song.lyricId,
		picId: song.picId || '',
		cover: song.cover || '',
		dur: Number(song.dur) || 0
	}
}

export function loadOnlineSongs() {
	let list = []
	try {
		list = uni.getStorageSync(LIB_KEY)
	} catch (e) {
		list = []
	}
	return Array.isArray(list) ? list : []
}

export function saveOnlineSong(song) {
	if (!song || !song.online || !song.id) return
	const list = loadOnlineSongs()
	const i = list.findIndex(s => s.id === song.id)
	const item = slim(song)
	if (i > -1) list[i] = item
	else list.unshift(item)
	uni.setStorageSync(LIB_KEY, list.slice(0, 300))
}

export function removeOnlineSong(id) {
	const list = loadOnlineSongs().filter(s => s.id !== id)
	uni.setStorageSync(LIB_KEY, list)
	return list
}

export function clearOnlineSongs() {
	uni.setStorageSync(LIB_KEY, [])
}
