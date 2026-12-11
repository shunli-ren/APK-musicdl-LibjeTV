// 抖音推荐流（自己实现，思路参考 MyDouyin 的公开接口用法，未引代码）
// 流程：注册一个匿名 ttwid 设备 cookie → 给每个请求算 a_bogus → 拉 /aweme/v1/web/tab/feed/
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
const BROWSER_INFO = '1920|947|1920|1032|1920|1032|1920|1080|Win32'
const TTWID_KEY = 'muse_dy_ttwid'

const SALT = 'dhzx'
const PAYLOAD_KEY = 0xd3
const PAGE_ID = 6241
const AID = 6383
const FORTNIGHT_EPOCH = 1721836800000

const ALPHA_S3 = 'ckdp1h4ZKsUB80/Mfvw36XIgR25+WQAlEi7NLboqYTOPuzmFjJnryx9HVGDaStCe'
const ALPHA_S4 = 'Dkdpgh2ZmsQB80/MfvV36XI1R45-WUAlEixNLwoqYTOPuzKFjJnry79HbGcaStCe'

const NOISE_MASKS = [0x91, 0x42, 0x2c]
const DATA_MASKS = [0x6e, 0xbd, 0xd3]
const FIELD_ORDER = [
	34, 44, 56, 61, 73, 29, 70, 45, 35, 49, 38, 66, 51, 68, 28, 48, 64, 47, 30, 71,
	26, 55, 31, 69, 59, 40, 62, 63, 27, 72, 41, 74, 57, 52, 42, 39, 33, 67, 53, 43,
	65, 46, 36, 24, 60, 32, 79, 80, 84, 85
]

function rotl(x, n) {
	const s = n & 31
	return ((x << s) | (x >>> (32 - s))) >>> 0
}

// SM3（GB/T 32905-2016）
function sm3(bytes) {
	let state = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e]
	const msgLen = bytes.length
	const padded = bytes.slice()
	padded.push(0x80)
	while (padded.length % 64 !== 56) padded.push(0)
	const bits = msgLen * 8
	padded.push(0, 0, 0, 0, (bits >>> 24) & 0xff, (bits >>> 16) & 0xff, (bits >>> 8) & 0xff, bits & 0xff)

	const p1 = x => (x ^ rotl(x, 15) ^ rotl(x, 23)) >>> 0
	for (let off = 0; off < padded.length; off += 64) {
		const w = new Array(68)
		for (let i = 0; i < 16; i++) {
			const p = off + 4 * i
			w[i] = ((padded[p] << 24) | (padded[p + 1] << 16) | (padded[p + 2] << 8) | padded[p + 3]) >>> 0
		}
		for (let j = 16; j < 68; j++) {
			w[j] = (p1((w[j - 16] ^ w[j - 9] ^ rotl(w[j - 3], 15)) >>> 0) ^ rotl(w[j - 13], 7) ^ w[j - 6]) >>> 0
		}
		let [a, b, c, d, e, f, g, h] = state
		for (let j = 0; j < 64; j++) {
			let t = 0x79cc4519
			let ff = (a ^ b ^ c) >>> 0
			let gg = (e ^ f ^ g) >>> 0
			if (j >= 16) {
				t = 0x7a879d8a
				ff = ((a & b) | (a & c) | (b & c)) >>> 0
				gg = ((e & f) | (~e & g)) >>> 0
			}
			const ss1 = rotl((rotl(a, 12) + e + rotl(t, j)) >>> 0, 7)
			const ss2 = (ss1 ^ rotl(a, 12)) >>> 0
			const tt1 = (ff + d + ss2 + ((w[j] ^ w[j + 4]) >>> 0)) >>> 0
			const tt2 = (gg + h + ss1 + w[j]) >>> 0
			d = c
			c = rotl(b, 9)
			b = a
			a = tt1
			h = g
			g = rotl(f, 19)
			f = e
			e = (tt2 ^ rotl(tt2, 9) ^ rotl(tt2, 17)) >>> 0
		}
		const vals = [a, b, c, d, e, f, g, h]
		state = state.map((v, i) => (v ^ vals[i]) >>> 0)
	}
	const out = new Array(32)
	state.forEach((v, i) => {
		out[4 * i] = (v >>> 24) & 0xff
		out[4 * i + 1] = (v >>> 16) & 0xff
		out[4 * i + 2] = (v >>> 8) & 0xff
		out[4 * i + 3] = v & 0xff
	})
	return out
}

// SDK 的 rc4 变体：倒序填 S 盒 + 乘法密钥调度
function rc4(key, data) {
	const box = new Array(256)
	for (let i = 0; i < 256; i++) box[255 - i] = i
	let j = 0
	for (let i = 0; i < 256; i++) {
		j = (j * box[i] + j + key[i % key.length]) % 256
		const t = box[i]
		box[i] = box[j]
		box[j] = t
	}
	const out = new Array(data.length)
	let i2 = 0
	let j2 = 0
	for (let n = 0; n < data.length; n++) {
		i2 = (i2 + 1) % 256
		j2 = (j2 + box[i2]) % 256
		const t = box[i2]
		box[i2] = box[j2]
		box[j2] = t
		out[n] = data[n] ^ box[(box[i2] + box[j2]) % 256]
	}
	return out
}

// 自定义字母表的 base64，带字面量 '=' 补齐
function b64(data, alphabet) {
	let out = ''
	for (let off = 0; off < data.length; off += 3) {
		const chunk = data.slice(off, Math.min(off + 3, data.length))
		const v = ((chunk[0] || 0) << 16) | ((chunk[1] || 0) << 8) | (chunk[2] || 0)
		const shifts = [18, 12, 6, 0]
		for (let i = 0; i < 4; i++) {
			if (i <= chunk.length) out += alphabet[(v >> shifts[i]) & 0x3f]
		}
	}
	while (out.length % 4 !== 0) out += '='
	return out
}

// 字符串按 UTF-16 单元转字节：<0x100 一个字节，否则两个大端字节
function jsBytes(s) {
	const out = []
	for (let i = 0; i < s.length; i++) {
		let u = s.charCodeAt(i)
		if (u & 0xff00) out.push((u >> 8) & 0xff)
		out.push(u & 0xff)
	}
	return out
}

function digestTwice(text) {
	const d = sm3(jsBytes(text + SALT))
	return sm3(d)
}

function canaryOf(d, sentinel, offset, fallback) {
	for (let i = offset; i < d.length; i++) {
		if (d[i] !== sentinel) return d[i]
	}
	return fallback
}

function rndInt(n) {
	return Math.floor(Math.random() * n)
}

function maskPair(a, b, low, high) {
	const noise = rndInt(65535)
	if (low < 0) low = noise & 0xff
	if (high < 0) high = (noise >> 8) & 0xff
	const l = low & 0xff
	const h = high & 0xff
	return [
		((l & 0xaa) | (a & 0x55)) & 0xff,
		((l & 0x55) | (a & 0xaa)) & 0xff,
		((h & 0xaa) | (b & 0x55)) & 0xff,
		((h & 0x55) | (b & 0xaa)) & 0xff
	]
}

function expandNoise(body) {
	const out = []
	for (let off = 0; off < body.length; off += 3) {
		const g = body.slice(off, Math.min(off + 3, body.length))
		if (g.length < 3) {
			out.push(g[0])
			if (g.length > 1 && g[1] !== 0) out.push(g[1])
			continue
		}
		const noise = rndInt(1000)
		for (let i = 0; i < 3; i++) {
			out.push(((noise & NOISE_MASKS[i]) | (g[i] & DATA_MASKS[i])) & 0xff)
		}
		out.push(((g[0] & NOISE_MASKS[0]) | (g[1] & NOISE_MASKS[1]) | (g[2] & NOISE_MASKS[2])) & 0xff)
	}
	return out
}

function probeNoise() {
	let v = rndInt(240)
	if (v > 109) v += (v % 2) + 1
	return v & 0xff
}

function fieldsOf(query, body, now) {
	const qd = digestTwice(query)
	const bd = digestTwice(body)
	const uaBytes = jsBytes(String(UA).trim())
	const udHash = b64(rc4([0, 1, 14], uaBytes), ALPHA_S3)
	const ud = sm3(jsBytes(udHash))

	const f = {
		24: 41,
		26: Math.floor((now - FORTNIGHT_EPOCH) / (1000 * 60 * 60 * 24 * 14)) & 0xff,
		27: 6,
		28: 3,
		35: 1,
		36: 0,
		38: 0x21,
		39: 0,
		66: 3,
		79: jsBytes(BROWSER_INFO).length & 0xff,
		80: (jsBytes(BROWSER_INFO).length >> 8) & 0xff
	}
	const tail = jsBytes(String((now + 3) & 0xff) + ',')
	f[84] = tail.length & 0xff
	f[85] = (tail.length >> 8) & 0xff

	const le = (first, v, n) => {
		let val = v
		for (let i = 0; i < n; i++) {
			f[first + i] = val & 0xff
			val = Math.floor(val / 256)
		}
	}
	le(29, now, 6)
	le(44, 14, 4)
	le(40, 0, 4)
	le(60, now - 1, 6)
	le(67, PAGE_ID, 4)
	le(71, AID, 4)

	const chain = (d, slots, i0, i1, canary) => {
		f[slots[0]] = d[i0]
		f[slots[1]] = d[i1]
		f[slots[2]] = canaryOf(d, canary[1], canary[0], canary[2])
	}
	chain(qd, [48, 49, 51], 9, 18, [3, 11, 12])
	chain(bd, [52, 53, 55], 10, 19, [4, 8, 9])
	chain(ud, [56, 57, 59], 11, 21, [5, 12, 13])
	return f
}

// 生成 a_bogus（query 不含 a_bogus 本身，body 为空串表示 GET）
export function abogus(query, body = '', now = Date.now()) {
	const f = fieldsOf(query, body, now)

	let version = maskPair(1, 0, -1, -1)
	const highByte = (rndInt(255) & 0x4d) | 0xb2
	version = version.concat(maskPair(1, 0, probeNoise(), highByte))

	let checksum = 0
	version.forEach(b => { checksum ^= b })
	let plain = []
	FIELD_ORDER.forEach(n => {
		const v = f[n] || 0
		checksum ^= v
		plain.push(v)
	})
	plain = plain.concat(jsBytes(BROWSER_INFO))
	plain = plain.concat(jsBytes(String((now + 3) & 0xff) + ','))
	plain.push(checksum)

	const header = maskPair(3, 82, -1, rndInt(40))
	const frame = expandNoise(plain)
	const sealed = rc4([PAYLOAD_KEY], version.concat(frame))
	return b64(header.concat(sealed), ALPHA_S4)
}

// ---------- 网络 ----------

function rawRequest(opts) {
	return new Promise((resolve, reject) => {
		uni.request(Object.assign({ timeout: 20000 }, opts, {
			success: resolve,
			fail: e => reject(new Error((e && e.errMsg) || '网络请求失败'))
		}))
	})
}

function headerVal(headers, name) {
	if (!headers) return ''
	const keys = Object.keys(headers)
	const k = keys.find(x => x.toLowerCase() === name.toLowerCase())
	return k ? String(headers[k]) : ''
}

// 换一个匿名 ttwid 设备 cookie（登出状态拉流只需要这个）
async function registerTtwid() {
	const body = '{"region":"cn","aid":1768,"needFid":false,"service":"www.ixigua.com","migrate_info":{"ticket":"","source":"node"},"cbUrlProtocol":"https","union":true}'
	const res = await rawRequest({
		url: 'https://ttwid.bytedance.com/ttwid/union/register/',
		method: 'POST',
		data: body,
		header: { 'content-type': 'application/json', 'User-Agent': UA },
		dataType: 'text'
	})
	const setCookie = headerVal(res.header, 'Set-Cookie') + ';' + headerVal(res.header, 'set-cookie')
	const m = /ttwid=([^;]+)/.exec(setCookie)
	if (!m) throw new Error('没拿到抖音设备 cookie（ttwid）')
	return m[1]
}

async function ensureTtwid() {
	let t = ''
	try {
		t = uni.getStorageSync(TTWID_KEY) || ''
	} catch (e) {}
	if (t) return t
	t = await registerTtwid()
	uni.setStorageSync(TTWID_KEY, t)
	return t
}

function pickAddr(addr) {
	if (!addr) return ''
	const list = addr.url_list || addr.UrlList || []
	return list.length ? String(list[0]).replace(/^http:/, 'https:') : ''
}

// web 端的 douyinvod 直链现在对无 Referer 的请求一律 403，
// 但老的 snssdk 播放接口用同一个 uri 取流仍然 200，且不校验来源。
function playUrl(uri) {
	if (!uri) return ''
	return 'https://aweme.snssdk.com/aweme/v1/play/?video_id=' +
		encodeURIComponent(uri) + '&ratio=720p&line=0'
}

function slimAweme(a) {
	const video = a.video || {}
	const author = a.author || {}
	const stats = a.statistics || {}
	let url = pickAddr(video.play_addr)
	// 带水印的 playwm 直接换无水印域名
	url = url.replace('playwm', 'play')
	const uri = String((video.play_addr && video.play_addr.uri) || '')
	// 优先用不校验来源的老播放接口，web 直链在 App 里必 403
	const play = playUrl(uri) || url
	const images = (a.images || []).map(img => pickAddr(img)).filter(Boolean)
	if (!play && !images.length) return null
	return {
		id: String(a.aweme_id || ''),
		desc: String(a.desc || '')
			.replace(/版本过低[，,]*升级后可展示全部信息/g, '')
			.trim(),
		author: author.nickname || '',
		avatar: pickAddr(author.avatar_thumb),
		cover: pickAddr(video.cover || video.origin_cover),
		url: play,
		rawUrl: url,
		uri,
		images,
		duration: Number(video.duration || 0),
		w: Number(video.width || 0),
		h: Number(video.height || 0),
		likes: Number(stats.digg_count || 0),
		comments: Number(stats.comment_count || 0),
		shares: Number(stats.share_count || 0),
		music: (a.music && a.music.title) || ''
	}
}

// 拉一页推荐流；refreshIndex 递增能换一批
export async function feed(refreshIndex = 1, count = 10) {
	const ttwid = await ensureTtwid()
	const params = 'count=' + count +
		'&refresh_index=' + refreshIndex +
		'&video_type_select=1&aweme_pc_rec_raw_data=%7B%7D&globalwid=&pull_type=0' +
		'&device_platform=webapp&aid=6383&channel=channel_pc_web'
	const query = params + '&a_bogus=' + encodeURIComponent(abogus(params, ''))
	const res = await rawRequest({
		url: 'https://www.douyin.com/aweme/v1/web/tab/feed/?' + query,
		method: 'GET',
		header: {
			'User-Agent': UA,
			Referer: 'https://www.douyin.com/',
			Cookie: 'ttwid=' + ttwid
		}
	})
	const data = res.data || {}
	const list = data.aweme_list || data.awemeList || []
	return list.map(slimAweme).filter(Boolean)
}

// 清掉设备 cookie，出问题时可重来
export function resetTtwid() {
	try { uni.removeStorageSync(TTWID_KEY) } catch (e) {}
}
