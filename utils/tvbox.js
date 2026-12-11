// TVBox 订阅源（苹果 CMS / MacCMS JSON 接口）：列表 + 搜索 + 取第 1 集播放地址
// 思路参考 MyDouyin 的 CineFlow 内置源，但只取能用 JSON 接口直连的站点，代码自写。

import { vodSources } from './libs.js'

// 影视资源站 = 「我的 → 资源库」里开着的点播源 + 电影源（同一份配置，两处不打架）
function buildSources() {
	let list = []
	try {
		list = vodSources().map((s) => ({ k: s.key, t: s.name, api: s.url }))
	} catch (e) {}
	if (!list.length) list = [{ k: 'guangsu', t: '光速资源', api: 'https://api.guangsuapi.com/api.php/provide/vod' }]
	return list
}

export const TV_SOURCES = buildSources()

const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

function get(url) {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method: 'GET',
			header: { 'User-Agent': UA },
			timeout: 9000,
			success: res => {
				if (res.statusCode !== 200) {
					reject(new Error('订阅源 HTTP ' + res.statusCode))
					return
				}
				const data = res.data
				if (typeof data === 'string') {
					reject(new Error('订阅源返回了非 JSON'))
					return
				}
				resolve(data || {})
			},
			fail: e => reject(new Error((e && e.errMsg) || '订阅源请求失败'))
		})
	})
}

// "第01集$https://...m3u8#第02集$https://..." -> [{name,url}]
function parsePlayUrl(raw) {
	const out = []
	String(raw || '').split('#').forEach(seg => {
		const s = seg.trim()
		if (!s) return
		const idx = s.indexOf('$')
		const name = idx > 0 ? s.slice(0, idx) : ''
		const url = idx > 0 ? s.slice(idx + 1) : s
		if (!/^https?:\/\//.test(url)) return
		out.push({ name: name || ('第' + (out.length + 1) + '集'), url: url.replace(/^http:/, 'https:') })
	})
	return out
}

function slim(v, srcName, srcKey) {
	const eps = parsePlayUrl(v.vod_play_url)
	if (!eps.length) return null
	const remarks = String(v.vod_remarks || '').trim()
	const year = String(v.vod_year || '').trim()
	const actors = String(v.vod_actor || '').trim()
	const sub = [remarks, year].filter(Boolean).join(' · ')
	return {
		id: srcKey + '-' + String(v.vod_id || ''),
		desc: String(v.vod_name || '').trim(),
		author: srcName,
		actors,
		cover: String(v.vod_pic || '').replace(/^http:/, 'https:'),
		url: eps[0].url,
		eps,
		epName: eps[0].name,
		likes: 0,
		comments: eps.length,
		music: sub
	}
}

// 拉一页最新资源
export async function tvList(srcKey, pg = 1) {
	const src = TV_SOURCES.find(s => s.k === srcKey) || TV_SOURCES[0]
	const url = src.api + (src.api.indexOf('?') >= 0 ? '&' : '?') + 'ac=detail&pg=' + pg
	const data = await get(url)
	const list = data.list || data.data || []
	return list.map(v => slim(v, src.t, src.k)).filter(Boolean)
}

// 关键词搜索
export async function tvSearch(srcKey, wd) {
	const src = TV_SOURCES.find(s => s.k === srcKey) || TV_SOURCES[0]
	const url = src.api + (src.api.indexOf('?') >= 0 ? '&' : '?') +
		'ac=detail&wd=' + encodeURIComponent(wd)
	const data = await get(url)
	const list = data.list || data.data || []
	return list.map(v => slim(v, src.t, src.k)).filter(Boolean)
}

// ---- m3u8 探测：解决「时长显示 00:00」和「起播慢」----
// 360 一类的源给的是 master 列表（里面再套一层真正的 index.m3u8），原生播放器要先多走一次请求；
// 这里先把两层都拉一遍：累加 #EXTINF 得到真实时长，同时把连接和清单预热，播放器少等一截。
const m3u8Cache = {}

function reqText(url, timeout) {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method: 'GET',
			header: { 'User-Agent': UA },
			timeout: timeout || 6000,
			success: res => {
				if (res.statusCode !== 200) {
					reject(new Error('清单 HTTP ' + res.statusCode))
					return
				}
				resolve(String(res.data == null ? '' : res.data))
			},
			fail: e => reject(new Error((e && e.errMsg) || '清单请求失败'))
		})
	})
}

// 相对路径拼绝对地址（m3u8 里的 key / 子清单常见这种写法）
function absUrl(base, p) {
	p = String(p || '').trim()
	if (!p) return ''
	if (/^https?:\/\//.test(p)) return p
	try {
		if (p.charAt(0) === '/') {
			const m = /^(https?:\/\/[^/]+)/.exec(base)
			return (m ? m[1] : '') + p
		}
		const cut = base.indexOf('?')
		const clean = cut >= 0 ? base.slice(0, cut) : base
		return clean.slice(0, clean.lastIndexOf('/') + 1) + p
	} catch (e) {
		return p
	}
}

// 解析一份清单：master 就返回第一个变体地址；media 清单就把 EXTINF 加起来
function parsePlaylist(text) {
	const lines = String(text || '').split(/\r?\n/).map(s => s.trim())
	let dur = 0
	let variant = ''
	for (let i = 0; i < lines.length; i++) {
		const l = lines[i]
		if (/^#EXTINF:/.test(l)) {
			const n = parseFloat(l.slice(8))
			if (n > 0 && n < 3600) dur += n
		} else if (l && l.charAt(0) !== '#') {
			if (!variant && (/^#EXT-X-STREAM-INF/i.test(lines[i - 1] || ''))) variant = l
		}
	}
	return { dur: Math.round(dur), variant }
}

// 返回 { duration, playUrl }：duration 单位秒（拿不到就是 0），playUrl 是最终可播的清单地址
export function probeM3u8(url, timeout) {
	const key = String(url || '')
	if (!key) return Promise.reject(new Error('空地址'))
	if (m3u8Cache[key]) return Promise.resolve(m3u8Cache[key])
	return reqText(key, timeout).then(text => {
		const first = parsePlaylist(text)
		if (first.variant) {
			const sub = absUrl(key, first.variant)
			return reqText(sub, timeout).then(t2 => {
				const r = { duration: parsePlaylist(t2).dur, playUrl: sub }
				m3u8Cache[key] = r
				// 顺手把分片前的 key 也取一次，播放器起播时少一次等待
				const keyLine = /#EXT-X-KEY:[^\n]*URI="([^"]+)"/.exec(t2)
				if (keyLine && keyLine[1]) {
					const ku = absUrl(sub, keyLine[1])
					reqText(ku, timeout).catch(() => {})
					m3u8Cache[key].keyUrl = ku
				}
				return r
			})
		}
		const r = { duration: first.dur, playUrl: key }
		m3u8Cache[key] = r
		return r
	})
}

