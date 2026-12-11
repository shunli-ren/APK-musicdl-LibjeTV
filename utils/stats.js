// 听歌统计（纯本地存储，不联网）
// 结构：
// { totalSec, plays, since, songs: { id: {n, sec, title, artist} }, days: { 'YYYY-MM-DD': sec } }
const KEY = 'muse_stats'
// 写盘节流：播放中 onTimeUpdate 每秒都在累加，没必要每次都落盘
const FLUSH_MS = 8000

function todayKey(d = new Date()) {
	const p = n => String(n).padStart(2, '0')
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function blank() {
	return { totalSec: 0, plays: 0, since: todayKey(), songs: {}, days: {} }
}

export function loadStats() {
	let s = null
	try {
		s = uni.getStorageSync(KEY)
	} catch (e) {
		s = null
	}
	if (!s || typeof s !== 'object') return blank()
	const out = blank()
	out.totalSec = Math.max(0, Number(s.totalSec) || 0)
	out.plays = Math.max(0, Number(s.plays) || 0)
	out.since = s.since || out.since
	out.songs = s.songs && typeof s.songs === 'object' ? s.songs : {}
	out.days = s.days && typeof s.days === 'object' ? s.days : {}
	return out
}

let cache = null
let dirty = false
let flushTimer = null

function ensure() {
	if (!cache) cache = loadStats()
	return cache
}

export function flushStats(force = false) {
	if (!cache) return
	if (!dirty && !force) return
	dirty = false
	try {
		uni.setStorageSync(KEY, cache)
	} catch (e) {}
}

function touch() {
	dirty = true
	if (flushTimer) return
	flushTimer = setTimeout(() => {
		flushTimer = null
		flushStats()
	}, FLUSH_MS)
}

// 一次新的开始播放：次数 +1，并记住标题供「最常听」用
export function addPlay(song) {
	if (!song || !song.id) return
	const s = ensure()
	s.plays += 1
	const rec = s.songs[song.id] || { n: 0, sec: 0, title: '', artist: '' }
	rec.n += 1
	rec.sec = rec.sec || 0
	if (song.title) rec.title = song.title
	if (song.artist) rec.artist = song.artist
	s.songs[song.id] = rec
	touch()
}

// 播放计时：sec 秒（一般来自 onTimeUpdate 的增量）
export function addSeconds(sec, songId) {
	sec = Number(sec)
	if (!sec || sec <= 0 || sec > 30) return
	const s = ensure()
	s.totalSec += sec
	const k = todayKey()
	s.days[k] = (s.days[k] || 0) + sec
	// days 只留最近 60 天，防止无限膨胀
	const keys = Object.keys(s.days).sort()
	while (keys.length > 60) {
		delete s.days[keys.shift()]
	}
	if (songId && s.songs[songId]) s.songs[songId].sec += sec
	touch()
}

export function todaySeconds() {
	const s = ensure()
	return s.days[todayKey()] || 0
}

// 最近 n 天：[{ key, label, sec }]，旧的在前
export function recentDays(n = 7) {
	const s = ensure()
	const out = []
	const d = new Date()
	for (let i = n - 1; i >= 0; i--) {
		const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)
		const key = todayKey(t)
		out.push({
			key,
			label: `${t.getMonth() + 1}/${t.getDate()}`,
			sec: s.days[key] || 0
		})
	}
	return out
}

export function topSongs(n = 5) {
	const s = ensure()
	return Object.keys(s.songs)
		.map(id => ({ id, ...s.songs[id] }))
		.filter(x => x.n > 0)
		.sort((a, b) => (b.sec - a.sec) || (b.n - a.n))
		.slice(0, n)
}

export function statsSummary() {
	const s = ensure()
	const days = Object.keys(s.days)
	const activeDays = days.filter(k => s.days[k] > 0).length || 1
	return {
		totalSec: s.totalSec,
		plays: s.plays,
		since: s.since,
		songCount: Object.keys(s.songs).filter(id => s.songs[id].n > 0).length,
		today: todaySeconds(),
		activeDays,
		avgSec: Math.round(s.totalSec / activeDays)
	}
}

export function resetStats() {
	cache = blank()
	dirty = true
	flushStats(true)
}

export function formatDuration(sec) {
	sec = Math.max(0, Math.floor(sec || 0))
	const h = Math.floor(sec / 3600)
	const m = Math.floor((sec % 3600) / 60)
	if (h > 0) return `${h} 小时 ${m} 分钟`
	return `${m} 分钟`
}
