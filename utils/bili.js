// B 站公开接口：热门列表 + 视频取流（只学 MyDouyin 的分平台思路，代码自写）
// 注意：ranking/v2 现在对无登录游客返回 -352 风控；改走 popular 接口，并带上 spi 拿到的 buvid3。

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
const HDR = {
	'User-Agent': UA,
	Referer: 'https://www.bilibili.com/'
}

let buvid = ''

function raw(url, header) {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method: 'GET',
			header: header || HDR,
			timeout: 20000,
			success: res => {
				if (res.statusCode !== 200) {
					reject(new Error('B站接口 ' + res.statusCode))
					return
				}
				resolve(res.data || {})
			},
			fail: e => reject(new Error((e && e.errMsg) || 'B站请求失败'))
		})
	})
}

async function ensureBuvid() {
	if (buvid) return buvid
	try {
		const d = await raw('https://api.bilibili.com/x/frontend/finger/spi')
		buvid = (d && d.data && d.data.b_3) || ''
	} catch (e) {
		buvid = ''
	}
	return buvid
}

function hdrWithCookie(ck) {
	const h = { ...HDR }
	if (ck) h.Cookie = 'buvid3=' + ck
	return h
}

async function get(url) {
	const ck = await ensureBuvid()
	const data = await raw(url, hdrWithCookie(ck))
	if (data.code !== 0) {
		// 风控时清掉旧 buvid，下次重新取
		if (data.code === -352) buvid = ''
		throw new Error(data.message || ('B站接口 code=' + data.code))
	}
	return data.data || {}
}

// 全站热门，拿前 count 条
export async function ranking(count = 30) {
	const data = await get('https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1')
	const list = data.list || []
	return list.slice(0, count).map(v => {
		const owner = v.owner || {}
		const stat = v.stat || {}
		return {
			id: String(v.bvid || v.aid || ''),
			bvid: String(v.bvid || ''),
			cid: String(v.cid || ''),
			desc: v.title || '',
			author: owner.name || '',
			cover: String(v.pic || '').replace(/^http:/, 'https:'),
			url: '',
			likes: Number(stat.view || 0),
			comments: Number(stat.reply || 0),
			music: v.tname || '',
			w: Number((v.dimension && v.dimension.width) || 0),
			h: Number((v.dimension && v.dimension.height) || 0)
		}
	}).filter(v => v.bvid)
}

// 关键词搜索视频（不带 wbi 签名也能用，但要 buvid3）；剧名/演员/UP主都能搜到
export async function searchVideos(kw, count = 20) {
	const data = await get('https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=' +
		encodeURIComponent(String(kw || '').trim()))
	const list = data.result || []
	return list.slice(0, count).map(v => {
		return {
			id: 'bili-' + String(v.bvid || v.aid || ''),
			bvid: String(v.bvid || ''),
			cid: String(v.cid || ''),
			desc: String(v.title || '')
				.replace(/<[^>]+>/g, '')
				.replace(/&amp;/g, '&')
				.replace(/&quot;/g, '"')
				.replace(/&#39;/g, "'")
				.replace(/&lt;/g, '<')
				.replace(/&gt;/g, '>')
				.replace(/\s+/g, ' ')
				.trim(),
			author: v.author || '',
			cover: String(v.pic || '').replace(/^\/\//, 'https://').replace(/^http:/, 'https:'),
			url: '',
			likes: 0,
			comments: 0,
			music: (v.play ? String(v.play) + ' 播放' : '') + (v.duration ? ' · ' + String(v.duration) : ''),
			w: Number((v.dimension && v.dimension.width) || 0),
			h: Number((v.dimension && v.dimension.height) || 0),
			group: 'bili'
		}
	}).filter(v => v.bvid)
}

// 单条视频取流；cid 缺失时先查 view；返回可直接播放的 mp4 地址
export async function playUrl(bvid, cid) {
	let c = cid
	if (!c) {
		const view = await get('https://api.bilibili.com/x/web-interface/view?bvid=' + encodeURIComponent(bvid))
		c = String((view && view.cid) || '')
	}
	if (!c) return ''
	const data = await get('https://api.bilibili.com/x/player/playurl?bvid=' +
		encodeURIComponent(bvid) + '&cid=' + encodeURIComponent(c) +
		'&platform=html5&high_quality=1')
	const durl = data.durl || []
	return durl.length ? String(durl[0].url) : ''
}
