// 内置资源库：点播 / 电影 / 视频 / 书源 / MV 音源
// 说明：这里的每个源都是「预置条目」，用户可以逐条开关，开关状态存本机。
// 预置源 2026-12 在本机网络下逐个实测过，能返回数据的才默认打开；
// 实测不通的（超时 / 非 JSON）保留条目但默认关闭，注释里写了原因，方便以后换地址。

const OFF_KEY = 'muse_libs_off_v1'

export const LIB_META = {
	vod: { title: '点播源库', tag: '综合点播', desc: '苹果 CMS JSON 接口，剧集 / 综艺 / 动漫都走这里' },
	movie: { title: '电影源库', tag: '电影专线', desc: '电影更新快的站，和点播源一起进「影视」页' },
	video: { title: '视频源库', tag: '短视频 / 影视', desc: '首页左滑那一屏的平台，关掉的不会出现在列表里' },
	book: { title: '书源库', tag: '小说', desc: '书架搜书、整本下载走当前选中的这一个源' },
	mv: { title: 'MV 音乐源', tag: '音源 / MV', desc: '在线音乐取流镜像，按顺序自动换，前面不通就用下一个' }
}

const PRESETS = {
	vod: [
		{ key: 'guangsu', name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod', on: true, note: '实测 18 条/页' },
		{ key: 'hh', name: '豪华资源', url: 'https://hhzyapi.com/api.php/provide/vod', on: true, note: '实测 18 条/页' },
		{ key: 'bdzy', name: '百度云资源', url: 'https://api.apibdzy.com/api.php/provide/vod', on: true, note: '实测 8 条/页' },
		{ key: 'ffzy', name: '非凡资源', url: 'https://api.ffzyapi.com/api.php/provide/vod', on: true, note: '实测 8 条/页' },
		{ key: 'wujin', name: '无尽资源', url: 'https://api.wujinapi.com/api.php/provide/vod', on: false, note: '海报图床被墙，片能播、图不显示，默认关' }
	],
	movie: [
		{ key: 'zuid', name: '最大资源', url: 'https://api.zuidapi.com/api.php/provide/vod', on: true, note: '片量大，实测 20 条/页' },
		{ key: 'jy', name: '金鹰资源', url: 'https://jyzyapi.com/api.php/provide/vod', on: true, note: '实测 18 条/页' },
		{ key: 'md', name: '魔都资源', url: 'https://www.mdzyapi.com/api.php/provide/vod', on: true, note: '实测 6 条/页' },
		{ key: 'dytt', name: '电影天堂', url: 'https://caiji.dyttzyapi.com/api.php/provide/vod', on: false, note: '实测请求超时，先关着' },
		{ key: 'heimuer', name: '黑木耳资源', url: 'https://json.heimuer.xyz/api.php/provide/vod', on: false, note: '实测返回非 JSON，先关着' }
	],
	video: [
		{ key: 'douyin', name: '抖音推荐', icon: '♪', sub: '刷抖音 · 直播 · 精选', on: true, ok: true },
		{ key: 'bili', name: 'B 站热门', icon: 'B', sub: 'B站首页 · 热门 · 弹幕', on: true, ok: true },
		{ key: 'tvbox', name: 'TVBox 影视', icon: 'TV', sub: 'TVBox 订阅 · 苹果CMS 资源站', on: true, ok: true },
		{ key: 'hongguo', name: '红果短剧', icon: '果', sub: '免费短剧 · 要番茄系设备签名', on: false, ok: false, why: '红果要番茄系设备注册 + 签名（f13/gorgon/medusa），还没做' },
		{ key: 'tiktok', name: 'TikTok', icon: 'TT', sub: 'For You · 字幕翻译 · 直播', on: false, ok: false, why: 'TikTok 需要海外网络和登录态' },
		{ key: 'youtube', name: 'YouTube', icon: '▶', sub: 'YouTube · 双语字幕 · 订阅', on: false, ok: false, why: 'YouTube 需要海外网络和登录态' },
		{ key: 'renren', name: '人人视频', icon: 'R', sub: '美剧韩剧 · 要登录账号才能取流', on: false, ok: false, why: '人人接口要登录账号，游客取流一律 403' }
	],
	book: [
		{ key: 'biquge5200', name: '笔趣阁', base: 'https://www.biquge5200.cc', searchPath: '/modules/article/search.php?searchkey=', charset: 'gbk', on: true, note: '老模板，GBK · 已跑通整本下载' },
		{ key: 'bqg9', name: '笔趣阁镜像', base: 'https://www.bqg9.xyz', searchPath: '/modules/article/search.php?searchkey=', charset: 'gbk', on: true, note: '同模板备用站，主站抽风时切这个' },
		{ key: 'm5200', name: '笔趣阁移动', base: 'https://m.biquge5200.cc', searchPath: '/modules/article/search.php?searchkey=', charset: 'gbk', on: false, note: '安卓 7 上证书链不全，默认关' }
	],
	mv: [
		{ key: 'injahow', name: 'Meting · injahow', url: 'https://api.injahow.cn/meting/', on: true, note: '实测 200，音频直链可用' },
		{ key: 'qijieya', name: 'Meting · qijieya', url: 'https://api.qijieya.cn/meting/', on: true, note: '实测 200，备用镜像' },
		{ key: 'gdstudio', name: 'GD Studio', url: 'https://music-api.gdstudio.xyz/api.php', on: false, note: '实测 503，先关着' }
	]
}

function readOff() {
	let v = null
	try {
		v = uni.getStorageSync(OFF_KEY)
	} catch (e) {}
	return v && typeof v === 'object' ? v : {}
}

function writeOff(map) {
	try {
		uni.setStorageSync(OFF_KEY, map || {})
	} catch (e) {}
}

function offOf(id, map) {
	const arr = (map && map[id]) || []
	return Array.isArray(arr) ? arr : []
}

// 读取某一类库：预置条目 + 本机开关
export function getLib(id) {
	const list = PRESETS[id] || []
	const off = offOf(id, readOff())
	return list.map((it) => {
		const enabled = it.on !== false && off.indexOf(it.key) < 0
		return Object.assign({}, it, { enabled })
	})
}

export function libStats(id) {
	const list = getLib(id)
	const on = list.filter((x) => x.enabled).length
	return { total: list.length, on }
}

export function setLibEnabled(id, key, on) {
	const map = readOff()
	const cur = offOf(id, map).filter((k) => k !== key)
	if (!on) cur.push(key)
	map[id] = cur
	writeOff(map)
	if (id === 'book') applyBook();
	if (id === 'vod' || id === 'movie') applyVod();
	return getLib(id)
}

export function resetLib(id) {
	const map = readOff()
	delete map[id]
	writeOff(map)
	if (id === 'book') applyBook();
	if (id === 'vod' || id === 'movie') applyVod();
	return getLib(id)
}

export function resetAllLibs() {
	writeOff({})
	applyBook()
	applyVod()
}

// ---- 各类库给业务模块用的视图 ----

// 点播 + 电影：合成一份 {key,name,url} 列表（同一个地址只留一个）
export function vodSources() {
	const seen = {}
	const out = []
	;['vod', 'movie'].forEach((id) => {
		getLib(id).forEach((it) => {
			if (!it.enabled) return
			const u = String(it.url || '').replace(/\/+$/, '')
			if (!u || seen[u]) return
			seen[u] = 1
			out.push({ key: it.key, name: it.name, url: it.url, enabled: true })
		})
	})
	return out
}

// 视频源库：给首页视频屏用
export function videoPlatforms() {
	return getLib('video').filter((it) => it.enabled)
}

// 书源库：当前生效的书源（按预置顺序取第一个开着的）
export function activeBook() {
	const hit = getLib('book').find((it) => it.enabled)
	if (!hit) return null
	return { name: hit.name, base: hit.base, searchPath: hit.searchPath || '/modules/article/search.php?searchkey=', charset: hit.charset || 'gbk' }
}

// 把当前书源写进 bookSource 的存储，切换书源后书架立刻就换
export function applyBook() {
	const b = activeBook()
	if (!b) return
	try {
		uni.setStorageSync('muse_book_src', b)
	} catch (e) {}
}

// 点播 / 电影库的开关同步到影视页的片源存储（utils/tv/sources.js 读的那个键）
export function applyVod() {
	const list = vodSources().map((s) => ({ name: s.name, url: s.url, enabled: true }))
	try {
		uni.setStorageSync('ltv_sources_v1', list)
		uni.setStorageSync('ltv_src_mig_v3', '1')
	} catch (e) {}
}

// MV / 音源镜像地址（带结尾 / 的 base）
export function mvMirrors() {
	return getLib('mv').filter((it) => it.enabled).map((it) => it.url)
}

// 首页视频屏 / TV 屏用：把库里的开关抄到老的静态配置里
export function libOn(id, key) {
	const hit = getLib(id).find((it) => it.key === key)
	return !!(hit && hit.enabled)
}

export function libSummary() {
	const ids = ['vod', 'movie', 'video', 'book', 'mv']
	return ids.map((id) => Object.assign({ id }, LIB_META[id], libStats(id)))
}
