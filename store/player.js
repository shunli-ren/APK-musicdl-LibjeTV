// 全局播放内核：一个 innerAudioContext 驱动整个 App
import { reactive } from 'vue'
import { songs } from '@/utils/data.js'
import { getLocalSongs } from '@/utils/localMusic.js'
import { parseLRC, indexAt } from '@/utils/lrc.js'
import { getLyricById } from '@/utils/lyrics.js'
import { addPlay, addSeconds, flushStats } from '@/utils/stats.js'
import { loadOnlineSongs, saveOnlineSong, removeOnlineSong, resolveOnline } from '@/utils/source.js'

const FAV_KEY = 'muse_favorites'
const HIS_KEY = 'muse_history'
const MODE_KEY = 'muse_mode'
const VOL_KEY = 'muse_volume'
const MUTE_KEY = 'muse_muted'
const RATE_KEY = 'muse_rate'

// 启动默认列表：优先用户自己的本地音乐，没有本地歌才用内置示例
// （内置示例曲没有真实音源，放成默认会一点播放就报错）
function buildInitialList() {
	let locals = []
	try {
		locals = getLocalSongs() || []
	} catch (e) {
		locals = []
	}
	return locals.length ? locals.slice() : songs.slice()
}

// 把上次存下来的在线歌单接回播放队列（在线歌只存活在队列里，不进本地曲库）
function mergeOnlineSongs(list) {
	let online = []
	try {
		online = loadOnlineSongs()
	} catch (e) {
		online = []
	}
	const out = list.slice()
	online.forEach(s => {
		if (!out.some(x => x.id === s.id)) out.push(s)
	})
	return out
}

export const state = reactive({
	list: mergeOnlineSongs(buildInitialList()),  // 当前播放列表
	index: 0,                 // 当前下标
	playing: false,
	currentTime: 0,
	duration: 0,
	buffered: 0,
	mode: 0,                  // 0 列表循环 1 单曲循环 2 随机播放
	favorites: [],            // 收藏的歌曲 id
	history: [],              // 最近播放 id
	volume: 1,                // 音量 0~1
	muted: false,             // 是否静音
	rate: 1,                  // 播放倍速（1~3）
	ready: false,
	lyricLines: [],           // 解析后的歌词行 [{time,text}]
	lyricIndex: -1,           // 当前唱到第几行
	sleepMode: 'off',         // 睡眠定时：'off' | 'track'（本曲结束后停）| 数字分钟
	sleepRemaining: 0         // 睡眠定时剩余秒数，0 表示未在倒计时
})

let audio = null
let started = false
let lastErrSrc = ''
// 用户是否主动点了播放：只有主动播才允许弹「音频播放失败」
let intentPlay = false
// 睡眠定时 / 淡出暂停用的计时器
let sleepTimer = null
let fadeTimer = null
// 返回上一首用的播放历史栈（随机播放时也能回到真正听过的那首）
let backStack = []
let suppressBack = false
// 听歌计时用：记录上一次 onTimeUpdate 的播放位置，用增量累加真实收听时长
let lastSample = -1
// 界面刷新节流用：上一次把播放进度写进 state 的时间
let lastUiAt = 0
// 连续放不出来的首数：整条队列都放不了就别再绕圈了
let failStreak = 0
// 当前这首放不了（没有音源 / 播放报错）：提示一下就自动跳下一首，和主流播放器一样；全队列都放不了才停
function skipUnplayable() {
	const n = (state.list && state.list.length) || 0
	if (n < 2) return
	failStreak += 1
	if (failStreak >= n) {
		failStreak = 0
		uni.showToast({ title: '这一队列的歌都放不了，已停下', icon: 'none', duration: 2500 })
		return
	}
	next()
}

function pushBack() {
	if (suppressBack) return
	const s = state.list[state.index]
	if (!s) return
	backStack.push(s.id)
	if (backStack.length > 15) backStack.shift()
}

function resolveSrc(path) {
	// #ifdef APP-PLUS
	try {
		if (/^(file|content):\/\//.test(path)) {
			return path
		}
		if (path.indexOf('/static/') === 0) {
			return plus.io.convertLocalFileSystemURL('_www' + path)
		}
		return path
	} catch (e) {
		return path
	}
	// #endif
	// #ifndef APP-PLUS
	return path
	// #endif
}

// 载入某首歌的歌词
export function loadLyric(song) {
	state.lyricIndex = -1
	if (!song) {
		state.lyricLines = []
		return
	}
	const text = song.lrc || (song.local ? '' : getLyricById(song.id))
	state.lyricLines = text ? parseLRC(text) : []
	// 起始时先把第一句点亮，避免 0s 时整列都没有高亮
	if (state.lyricLines.length) state.lyricIndex = 0
}

// 手动/识别结果写入歌词（本地歌曲会持久化）
export function setLyric(songId, lrcText) {
	state.lyricLines = parseLRC(lrcText)
	state.lyricIndex = indexAt(state.lyricLines, state.currentTime)
	const song = state.list.find(s => s.id === songId)
	if (song && song.local) {
		song.lrc = lrcText
		uni.setStorageSync('muse_lrc_' + songId, lrcText)
	}
}

export function initPlayer() {
	if (started) return
	started = true

	state.favorites = uni.getStorageSync(FAV_KEY) || []
	state.history = uni.getStorageSync(HIS_KEY) || []
	state.mode = uni.getStorageSync(MODE_KEY) || 0
	const vol = uni.getStorageSync(VOL_KEY)
	state.volume = typeof vol === 'number' && vol >= 0 && vol <= 1 ? vol : 1
	state.muted = uni.getStorageSync(MUTE_KEY) === true
	const r = Number(uni.getStorageSync(RATE_KEY))
	state.rate = Number.isFinite(r) && r > 0 ? r : 1

	// 同一条音源只自动重建重试一次（Android MediaPlayer 偶发 -38 后状态就坏了，换个实例还能播）
	let retriedSrc = ''

	function bindAudio(a) {
		a.onPlay(() => { state.playing = true; failStreak = 0; applyRate() })
		a.onPause(() => { state.playing = false; flushStats() })
		a.onStop(() => { state.playing = false; flushStats() })
		a.onCanplay(() => {
			state.duration = a.duration || state.duration
			state.ready = true
		})
		a.onTimeUpdate(() => {
			// 听歌统计要按真实增量累加，所以每次回调都算
			const t = a.currentTime
			const d = lastSample >= 0 && state.playing ? t - lastSample : 0
			if (d > 0 && d < 3) {
				const s = state.list[state.index]
				addSeconds(d, s && s.id)
			}
			lastSample = t
			// 界面刷新做节流：部分 Android 机上 onTimeUpdate 会 50~100ms 回调一次，
			// 每次都写 reactive 会让首页 + 播放页整页重渲染，老机器直接卡到点不动。
			// 250ms 刷一次肉眼完全看不出差别，渲染压力降到 1/3 ~ 1/5。
			const now = Date.now()
			if (now - lastUiAt < 250 && Math.abs(t - state.currentTime) < 1.2) return
			lastUiAt = now
			state.currentTime = t
			if (Number.isFinite(a.duration) && a.duration > 0) state.duration = a.duration
			state.lyricIndex = indexAt(state.lyricLines, t)
		})
		a.onEnded(() => {
			handleEnded()
		})
		a.onError((err) => {
			console.log('audio error', err)
			state.playing = false
			state.ready = false
			const src = (a && a.src) || ''
			// 只有用户主动点播放时才提示失败；启动预置/静默切源报错一律吞掉
			if (!intentPlay) {
				lastErrSrc = src
				return
			}
			const song = state.list[state.index]
			// 在线歌的直链带时效：缓存里的地址过期就重新解析一次，别拿同一个死链反复试
			if (song && song.online && !onlineRefreshed) {
				onlineRefreshed = true
				try { a.stop() } catch (e) {}
				try { a.destroy() } catch (e) {}
				audio = makeAudio()
				const at = state.currentTime || 0
				if (song.ms && msResolver) loadMsSrc(song, loadSeq, at)
				else loadOnlineSrc(song, loadSeq, at)
				return
			}
			// -38 一类系统错误：先换一个全新的播放实例重来一次，多半就好了
			if (src && retriedSrc !== src) {
				retriedSrc = src
				const at = state.currentTime || 0
				try { a.stop() } catch (e) {}
				try { a.destroy() } catch (e) {}
				audio = makeAudio()
				setTimeout(() => {
					try {
						audio.src = src
						audio.play()
						if (at > 1) audio.seek(at)
						applyRate()
					} catch (e) {}
				}, 260)
				return
			}
			// 同一音源连续报错只提示一次，避免 toast 与日志刷屏
			if (src !== lastErrSrc) {
				lastErrSrc = src
				const song = state.list[state.index]
				const demo = song && !song.local
				uni.showToast({ title: demo ? '示例曲目暂无音源' : '音频播放失败', icon: 'none' })
				// 这首放不了：等提示显示完，自动接着播队列里的下一首
				setTimeout(skipUnplayable, 900)
			}
		})
	}

	function makeAudio() {
		const a = uni.createInnerAudioContext()
		a.autoplay = false
		// obeyMuteSwitch 仅 iOS 可写，Android 上是只读 getter，赋值需包容错
		try { a.obeyMuteSwitch = false } catch (e) {}
		bindAudio(a)
		return a
	}

	audio = makeAudio()
	applyVolume()
	applyRate()

	// 默认停在第 0 首，但不自动播放；也不预置 src
	// （预置缺失的内置示例音源会让启动瞬间报错，冒「音频播放失败」）
	if (state.list.length) {
		state.index = 0
		// 本地音乐是真实文件，预置 src 只为了拿到时长；示例曲一律不预置
		const s0 = state.list[0]
		if (s0 && s0.local) {
			try { audio.src = resolveSrc(s0.src) } catch (e) {}
		}
	}
}

function handleEnded() {
	// 睡眠定时设成「本曲结束」时，播完就停，不再自动接下一首
	if (state.sleepMode === 'track') {
		clearSleepTimer()
		try { audio.pause() } catch (e) {}
		uni.showToast({ title: '本曲已播完，晚安', icon: 'none' })
		return
	}
	if (state.mode === 1) {
		audio.seek(0)
		audio.play()
		return
	}
	next()
}

function pushHistory(id) {
	const arr = state.history.filter(x => x !== id)
	arr.unshift(id)
	state.history = arr.slice(0, 20)
	uni.setStorageSync(HIS_KEY, state.history)
}

export function current() {
	return state.list[state.index] || null
}

// 在线歌取地址并起播（首次播放、换源重试都走这里）
// at > 0 表示接着之前的位置播（换源重试时用），按比例映射到新地址
function loadOnlineSrc(song, seq, at) {
	const seekTo = Number(at) || 0
	uni.showLoading({ title: '正在获取音源…', mask: false })
	resolveOnline(song).then(full => {
		if (seq !== loadSeq) return
		uni.hideLoading()
		song.src = full.src
		// 解析可能走了其它音源才能播，把真正可用的音源信息写回，下次直接找它
		if (full.source) song.source = full.source
		if (full.urlId) song.urlId = full.urlId
		if (full.lyricId) song.lyricId = full.lyricId
		if (full.picId !== undefined) song.picId = full.picId || song.picId
		if (full.cover) song.cover = full.cover
		if (full.lrc) song.lrc = full.lrc
		saveOnlineSong(song)
		loadLyric(song)
		audio.src = resolveSrc(song.src)
		audio.play()
		applyRate()
		if (seekTo > 1) {
			setTimeout(() => {
				try { audio.seek(seekTo) } catch (e) {}
			}, 320)
		}
	}).catch(e => {
		if (seq !== loadSeq) return
		uni.hideLoading()
		uni.showToast({
			title: (e && e.message) || '这首暂时放不了，换一首试试',
			icon: 'none',
			duration: 2200
		})
	})
}

// 开始播放某一首：本地歌直接换 src；在线歌每次重新取地址
// （聚合接口给的音频直链带时效，缓存几天后必然 403，所以播放前现取）
let loadSeq = 0
// 这首在线歌是否已经因为播放失败重新解析过一次（避免死循环换源）
let onlineRefreshed = false
// 音乐站（utils/musicSquare.js）的歌曲：直链过期时由它注册的解析器重新取地址
let msResolver = null
export function setMsResolver(fn) { msResolver = typeof fn === 'function' ? fn : null }

function loadMsSrc(song, seq, at) {
	const seekTo = Number(at) || 0
	uni.showLoading({ title: '正在获取音源…', mask: false })
	msResolver(song).then(full => {
		if (seq !== loadSeq) return
		uni.hideLoading()
		if (!full || !full.src) throw new Error('这首歌没有可用的播放地址')
		song.src = full.src
		if (full.lrc) song.lrc = full.lrc
		if (full.cover) song.cover = full.cover
		loadLyric(song)
		audio.src = resolveSrc(song.src)
		audio.play()
		applyRate()
		if (seekTo > 1) {
			setTimeout(() => { try { audio.seek(seekTo) } catch (e) {} }, 320)
		}
	}).catch(e => {
		if (seq !== loadSeq) return
		uni.hideLoading()
		uni.showToast({ title: ((e && e.message) || '这首暂时放不了') + '，自动播放下一首', icon: 'none', duration: 2200 })
		// 取不到音源：自动跳到队列里的下一首
		setTimeout(skipUnplayable, 1500)
	})
}

function startSong(song) {
	intentPlay = true
	lastSample = -1
	lastUiAt = 0
	lastErrSrc = ''
	onlineRefreshed = false
	state.currentTime = 0
	state.ready = false
	const seq = ++loadSeq
	loadLyric(song)

	if (song.online) {
		if (song.ms && msResolver) loadMsSrc(song, seq, 0)
		else loadOnlineSrc(song, seq, 0)
	} else {
		if (song.local && !song.lrc) {
			song.lrc = uni.getStorageSync('muse_lrc_' + song.id) || ''
		}
		audio.src = resolveSrc(song.src)
		audio.play()
		applyRate()
	}

	pushHistory(song.id)
	addPlay(song)
}

export function playList(list, index = 0) {
	state.list = list.slice()
	state.index = index
	backStack = []
	startSong(state.list[state.index])
}

export function playAt(i) {
	if (!state.list.length) return
	const to = Math.max(0, Math.min(i, state.list.length - 1))
	if (to !== state.index) pushBack()
	state.index = to
	startSong(state.list[state.index])
}

export function toggle() {
	if (!state.list.length) return
	if (state.playing) {
		audio.pause()
	} else {
		const s = state.list[state.index]
		if (s && s.online && !s.src) {
			startSong(s)
			return
		}
		if (!audio.src) audio.src = resolveSrc(s.src)
		intentPlay = true
		audio.play()
		applyRate()
	}
}

// 列表里点某一首：点的是当前这首就切换播放/暂停，否则切过去播放
// （用于各页面歌曲行后面的播放按钮，避免同一首被点一次就从头重放）
export function playFrom(list, index) {
	if (!list || !list.length) return
	const i = Math.max(0, Math.min(index, list.length - 1))
	const song = list[i]
	const c = current()
	if (c && c.id === song.id) {
		toggle()
		return
	}
	playList(list, i)
}

// 在线歌曲加进当前播放队列；已经加过就跳过去播
// 在线歌同时写进「在线歌单」，App 重启后还能接着听（地址到时候现取）
export function addTrack(song, playNow = true) {
	if (!song) return -1
	if (song.online) saveOnlineSong(song)
	const exist = state.list.findIndex(s => s.id === song.id)
	if (exist > -1) {
		if (playNow) playAt(exist)
		return exist
	}
	state.list.push(song)
	const at = state.list.length - 1
	if (playNow) playAt(at)
	return at
}

// 从队列和在线歌单里一起删掉（只对在线歌有意义）
export function removeTrack(id) {
	const i = state.list.findIndex(s => s.id === id)
	if (i > -1) {
		const wasCurrent = i === state.index
		state.list.splice(i, 1)
		if (state.list.length === 0) {
			state.index = 0
		} else if (i < state.index) {
			state.index--
		} else if (wasCurrent) {
			// 正在播的这首被删了：停掉声音，队列停在相邻位置不自动切
			try { audio.stop() } catch (e) {}
			state.playing = false
			state.index = Math.min(state.index, state.list.length - 1)
		}
	}
	removeOnlineSong(id)
	return state.list.length
}

export function next() {
	if (!state.list.length) return
	let i
	if (state.mode === 2) {
		// 随机播放尽量不连着同一首
		if (state.list.length === 1) {
			i = 0
		} else {
			do {
				i = Math.floor(Math.random() * state.list.length)
			} while (i === state.index)
		}
	} else {
		i = (state.index + 1) % state.list.length
	}
	playAt(i)
}

export function prev() {
	if (!state.list.length) return
	// 优先回到真正听过的上一首（随机模式下也成立）
	while (backStack.length) {
		const id = backStack.pop()
		const idx = state.list.findIndex(s => s.id === id)
		if (idx > -1 && idx !== state.index) {
			suppressBack = true
			playAt(idx)
			suppressBack = false
			return
		}
	}
	const i = (state.index - 1 + state.list.length) % state.list.length
	playAt(i)
}

// 音量真正生效的地方：静音时写 0，否则写当前音量
function applyVolume() {
	if (!audio) return
	const v = state.muted ? 0 : state.volume
	try { audio.volume = Math.max(0, Math.min(1, v)) } catch (e) {}
}

export function setVolume(v) {
	v = Math.max(0, Math.min(1, Number(v) || 0))
	state.volume = v
	if (v > 0) state.muted = false
	applyVolume()
	uni.setStorageSync(VOL_KEY, state.volume)
	uni.setStorageSync(MUTE_KEY, state.muted)
}

export function toggleMute() {
	state.muted = !state.muted
	// 从静音恢复时如果音量是 0，给一个能听见的默认值
	if (!state.muted && state.volume <= 0) state.volume = 0.6
	applyVolume()
	uni.setStorageSync(MUTE_KEY, state.muted)
	uni.setStorageSync(VOL_KEY, state.volume)
}

// 倍速：innerAudioContext 没有公开的 playbackRate，这里兼容写入并回读校验
let rateSupported = null
function applyRate() {
	if (!audio) return
	try {
		audio.playbackRate = state.rate
		if (rateSupported === null) {
			rateSupported = typeof audio.playbackRate === 'number' && Math.abs(audio.playbackRate - state.rate) < 0.01
			console.log('playbackRate support:', rateSupported, 'readback:', audio.playbackRate)
		}
	} catch (e) {
		if (rateSupported === null) {
			rateSupported = false
			console.log('playbackRate set failed:', e && (e.message || e.errMsg))
		}
	}
}

export function setRate(r) {
	r = Math.max(0.5, Math.min(4, Number(r) || 1))
	state.rate = r
	applyRate()
	uni.setStorageSync(RATE_KEY, state.rate)
	// 音源切换后部分机型会重置倍速，播放开始时再补一次
	applyRate()
}

export function seek(seconds) {	if (!audio) return
	audio.seek(seconds)
	state.currentTime = seconds
	lastSample = seconds
}

export function setMode(mode) {
	state.mode = mode
	uni.setStorageSync(MODE_KEY, mode)
}

// ---------- 睡眠定时（参考纯端播放器的做法：到点渐弱再暂停，不硬切） ----------
export function clearSleepTimer() {
	if (sleepTimer) {
		clearInterval(sleepTimer)
		sleepTimer = null
	}
	if (fadeTimer) {
		clearInterval(fadeTimer)
		fadeTimer = null
	}
	state.sleepMode = 'off'
	state.sleepRemaining = 0
	// 淡出过程改过音量，收尾恢复成用户设置的音量
	applyVolume()
}

export function setSleepTimer(mode) {
	if (mode === 'off' || mode === 'track') {
		clearSleepTimer()
		if (mode === 'track') {
			state.sleepMode = 'track'
			uni.showToast({ title: '本曲播完就停', icon: 'none' })
		} else {
			uni.showToast({ title: '已关闭睡眠定时', icon: 'none' })
		}
		return
	}
	const mins = Math.max(1, Number(mode) || 0)
	clearSleepTimer()
	state.sleepMode = mins
	state.sleepRemaining = mins * 60
	uni.showToast({ title: `睡眠定时 ${mins} 分钟`, icon: 'none' })
	sleepTimer = setInterval(() => {
		if (state.sleepRemaining <= 1) {
			clearInterval(sleepTimer)
			sleepTimer = null
			state.sleepRemaining = 0
			state.sleepMode = 'off'
			fadeOutAndPause(3000)
			uni.showToast({ title: '睡眠定时已到，晚安', icon: 'none' })
			return
		}
		state.sleepRemaining -= 1
	}, 1000)
}

// 3 秒内把音量线性降到 0 再暂停，避免深夜被突然掐断
function fadeOutAndPause(ms = 3000) {
	if (!audio) return
	const target = state.muted ? 0 : state.volume
	if (target <= 0) {
		try { audio.pause() } catch (e) {}
		return
	}
	const steps = 20
	const stepMs = Math.max(30, Math.floor(ms / steps))
	let i = 0
	if (fadeTimer) clearInterval(fadeTimer)
	fadeTimer = setInterval(() => {
		i += 1
		try {
			audio.volume = target * Math.max(0, 1 - i / steps)
		} catch (e) {}
		if (i >= steps) {
			clearInterval(fadeTimer)
			fadeTimer = null
			try { audio.pause() } catch (e) {}
			// 恢复成用户音量，下一次播放不会变成静音
			applyVolume()
		}
	}, stepMs)
}

// ---------- 播放队列管理 ----------
// 从队列里移除一首；移除的是当前这首就顺延到下一首
export function removeAt(i) {
	if (i < 0 || i >= state.list.length) return false
	const wasCurrent = i === state.index
	state.list.splice(i, 1)
	if (!state.list.length) {
		clearSleepTimer()
		try { audio.stop() } catch (e) {}
		state.index = 0
		state.currentTime = 0
		state.duration = 0
		state.playing = false
		state.lyricLines = []
		state.lyricIndex = -1
		return true
	}
	if (i < state.index) {
		state.index -= 1
	} else if (wasCurrent) {
		// 当前曲被移除：接着放原来位置上的下一首
		playAt(Math.min(i, state.list.length - 1))
	}
	return true
}

// 把某一首挪到「下一首播放」
export function moveNext(i) {
	if (i < 0 || i >= state.list.length) return false
	if (i === state.index) return false
	const song = state.list.splice(i, 1)[0]
	if (i < state.index) state.index -= 1
	const at = Math.min(state.list.length, state.index + 1)
	state.list.splice(at, 0, song)
	return true
}

export function toggleFavorite(id) {
	const i = state.favorites.indexOf(id)
	if (i > -1) {
		state.favorites.splice(i, 1)
	} else {
		state.favorites.unshift(id)
	}
	uni.setStorageSync(FAV_KEY, state.favorites)
	return i === -1
}

export function isFavorite(id) {
	return state.favorites.indexOf(id) > -1
}

export function formatTime(sec) {
	sec = Math.max(0, Math.floor(sec || 0))
	const m = Math.floor(sec / 60)
	const s = sec % 60
	return `${m}:${String(s).padStart(2, '0')}`
}

export function destroy() {
	clearSleepTimer()
	if (audio) {
		audio.destroy()
		audio = null
		started = false
	}
}
