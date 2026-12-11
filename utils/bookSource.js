// 网络书源：搜索、目录、正文抓取，下载成书架上可读的本地 txt
// 默认书源 = 笔趣阁（老式模板，GBK 编码），解析规则写在下面，全部自己实现

const SRC_KEY = 'muse_book_src'
import { activeBook } from './libs.js'
const UA = 'Mozilla/5.0 (Linux; Android 7.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90 Mobile Safari/537.36'

export const DEFAULT_SRC = {
	name: '笔趣阁',
	base: 'https://www.biquge5200.cc',
	searchPath: '/modules/article/search.php?searchkey=',
	charset: 'gbk'
}

export function getBookSrc() {
	const s = uni.getStorageSync(SRC_KEY)
	if (s && s.base) return Object.assign({}, DEFAULT_SRC, s)
	// 还没手动配过：用「资源库 → 书源库」里选中的那个
	let b = null
	try {
		b = activeBook()
	} catch (e) {}
	return Object.assign({}, DEFAULT_SRC, b || {})
}

export function saveBookSrc(patch) {
	const s = Object.assign(getBookSrc(), patch || {})
	uni.setStorageSync(SRC_KEY, s)
	return s
}

function baseUrl(s) {
	return String(s.base || '').replace(/\/+$/, '')
}

// 按 BOM / meta 里写的 charset 猜编码：书源没配 charset 时也能读对
function sniffCharset(bytes, fallback) {
	const n = Math.min(bytes.length, 2048)
	if (n > 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'UTF-8'
	if (n > 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return 'UTF-16LE'
	let head = ''
	for (let i = 0; i < n; i++) head += String.fromCharCode(bytes[i])
	const m = /charset\s*=\s*["']?([\w-]+)/i.exec(head)
	if (m) {
		const c = m[1].toLowerCase()
		if (c === 'gb2312' || c === 'gbk') return 'GB18030'
		if (c === 'utf-8' || c === 'utf8') return 'UTF-8'
		if (c === 'big5') return 'Big5'
	}
	return fallback || 'UTF-8'
}

// 把响应字节直接解成字符串：不落盘、只走一次 Java 解码
// （老实现是 downloadFile 写临时文件再整读，一本 200 章的书要 600 次磁盘往返，明显拖慢）
// 注意：importClass 很贵，一次抓上千章时每次都 import 会拖成龟速，这里只导入一次
let JAVA = null
function javaClasses() {
	if (JAVA) return JAVA
	JAVA = {
		base64: plus.android.importClass('android.util.Base64'),
		bais: plus.android.importClass('java.io.ByteArrayInputStream'),
		scanner: plus.android.importClass('java.util.Scanner'),
		jstring: plus.android.importClass('java.lang.String')
	}
	return JAVA
}

function decodeBytes(u8, charset) {
	// #ifdef APP-PLUS
	try {
		const c = javaClasses()
		const bytes = c.base64.decode(uni.arrayBufferToBase64(u8), 0)
		// 优先用 String(byte[], charset)，比 Scanner 轻很多
		try {
			const s1 = new c.jstring(bytes, charset)
			const t1 = String(s1 || '')
			if (t1) return t1
		} catch (e1) {}
		const sc = new c.scanner(new c.bais(bytes), charset)
		sc.useDelimiter('\\A')
		const text = sc.next()
		try {
			plus.android.invoke(sc, 'close')
		} catch (e) {}
		return String(text || '')
	} catch (e) {
		console.log('[booksrc] 字节解码失败', e)
		return ''
	}
	// #endif
	// #ifndef APP-PLUS
	try {
		if (typeof TextDecoder !== 'undefined') return new TextDecoder(charset === 'GB18030' ? 'gbk' : charset).decode(u8)
	} catch (e) {}
	return ''
	// #endif
}

// 抓 HTML，返回 { text, status }
// App 端用原生 XHR + overrideMimeType 让系统按 GBK 解码：
// 一次拿到中文文本，不用把字节搬过 JS 桥再解（那一步每章要 400~500ms，上千章能拖成十几分钟）
function mimeCharset(cs) {
	const s = String(cs || 'gbk').toLowerCase()
	if (s === 'gb2312' || s === 'gb18030' || s === 'gbk') return 'gbk'
	if (s === 'utf8') return 'utf-8'
	return s
}

function fetchRaw(url, charset) {
	return new Promise(resolve => {
		let done = false
		let watchdog = 0
		const finish = r => {
			if (done) return
			done = true
			if (watchdog) clearTimeout(watchdog)
			resolve(r)
		}
		// #ifdef APP-PLUS
		try {
			const x = new plus.net.XMLHttpRequest()
			x.open('GET', url, true)
			x.timeout = 15000
			try {
				x.setRequestHeader('User-Agent', UA)
			} catch (e) {}
			try {
				if (x.overrideMimeType) x.overrideMimeType('text/plain; charset=' + mimeCharset(charset))
			} catch (e) {}
			x.onreadystatechange = () => {
				if (x.readyState !== 4) return
				let code = 0
				let body = ''
				try {
					code = x.status || 0
					body = String(x.responseText || '')
				} catch (e) {}
				finish({ text: code === 200 ? body : '', status: code, raw: body })
			}
			x.ontimeout = () => finish({ text: '', status: 0, raw: '' })
			x.onerror = () => finish({ text: '', status: 0, raw: '' })
			x.send()
			// 兜底看门狗：原生 XHR 的 timeout 在这些机型上偶尔不回调，卡住就是整条下载线挂死
			watchdog = setTimeout(() => {
				try {
					x.abort()
				} catch (e) {}
				finish({ text: '', status: 0, raw: '' })
			}, 16000)
			return
		} catch (e) {
			console.log('[booksrc] 原生请求不可用，退回 uni.request', e && e.message)
		}
		// #endif
		uni.request({
			url,
			method: 'GET',
			timeout: 15000,
			responseType: 'arraybuffer',
			header: { 'User-Agent': UA },
			success: res => {
				if (res.statusCode !== 200) return finish({ text: '', status: res.statusCode, raw: '' })
				const buf = res.data
				if (!buf || !buf.byteLength) return finish({ text: '', status: 200, raw: '' })
				const u8 = new Uint8Array(buf)
				const cs = sniffCharset(u8, charset || 'UTF-8')
				const text = decodeBytes(buf, cs)
				finish({ text, status: 200, raw: text })
			},
			fail: e => {
				console.log('[booksrc] 请求失败', url, e && e.errMsg)
				finish({ text: '', status: 0, raw: '' })
			}
		})
		watchdog = setTimeout(() => finish({ text: '', status: 0, raw: '' }), 16000)
	})
}

// 站点反爬：不给正文，回一个 504 和一串「把地址加上 ?r 重新打开」的脚本。
// 浏览器会自己重载，我们这里直接补上 ?r 再要一次，通常就拿到真内容。
const CHALLENGE_RE = /indexOf\(["']\?r["']\)|location\.href\s*\+=\s*["']\?r/i

function isChallenge(r) {
	if (!r) return false
	if (r.status === 502 || r.status === 503 || r.status === 504) return true
	return CHALLENGE_RE.test(r.raw || '') || CHALLENGE_RE.test(r.text || '')
}

async function fetchHtml(url, charset) {
	const r1 = await fetchRaw(url, charset)
	if (r1.status === 200 && !isChallenge(r1)) return r1
	if (r1.status === 404) return r1
	// 带上 ?r 再要一次（不带过的加 ?r，已经带过的说明真没内容）
	if (/\?r(&|$)/.test(url)) return r1
	const u2 = url + (url.indexOf('?') > -1 ? '&r' : '?r')
	const r2 = await fetchRaw(u2, charset)
	if (r2.status === 200 && !isChallenge(r2)) return r2
	return r2.text ? r2 : r1
}

// 章节正文抓取专用：失败（空/明显是错误页）时重试几次
function looksLikeErrorPage(t) {
	if (!t) return true
	if (CHALLENGE_RE.test(t)) return true
	if (t.length < 600 && /(502 Bad Gateway|503 Service|404 Not Found|访问出错|页面不存在|系统升级)/i.test(t)) return true
	return false
}

async function fetchChapterHtml(url, charset) {
	const src = getBookSrc()
	const cs = charset || src.charset || 'UTF-8'
	for (let i = 0; i < 4; i++) {
		const r = await fetchHtml(url, cs)
		if (r.text && !looksLikeErrorPage(r.text)) return r.text
		// 404 不重试；其余（空包 / 5xx / 错误页）退避后再来
		if (r.status === 404) return ''
		await sleep(350 + i * 450)
	}
	return ''
}


function plain(s) {
	return String(s || '')
		.replace(/<script[\s\S]*?<\/script>/gi, '')
		.replace(/<[^>]*>/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&ldquo;/g, '“')
		.replace(/&rdquo;/g, '”')
		.replace(/\s+/g, ' ')
		.trim()
}

function absUrl(s, path) {
	if (!path) return ''
	if (/^http/i.test(path)) return path
	if (path.charAt(0) === '/') return baseUrl(s) + path
	return baseUrl(s) + '/' + path
}

// 按书名 / 作者搜索
export async function searchBooks(kw) {
	const s = getBookSrc()
	kw = String(kw || '').trim()
	if (!kw) return { list: [], error: '' }
	const url = baseUrl(s) + s.searchPath + encodeURIComponent(kw)
	const r = await fetchHtml(url, s.charset)
	const html = r.text
	if (!html || html.length < 200) {
		return {
			list: [],
			error: r.status === 0
				? '连不上书源站点，检查一下网络（或在「我的 → 书源」换个地址）'
				: (r.status === 404 ? '书源的搜索地址不对（404），去「我的 → 书源」检查一下' : '没抓到搜索结果，稍后再试或换个书源')
		}
	}
	const list = []
	const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
	let m
	while ((m = rowRe.exec(html))) {
		const row = m[1]
		const tds = []
		const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi
		let t
		while ((t = tdRe.exec(row))) tds.push(t[1])
		if (tds.length < 4) continue
		const a = /<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(tds[0])
		if (!a) continue
		const href = a[1]
		// 只认书籍详情页 /12_345/，章节页 /12_345/678.html 跳过
		if (!/\/[0-9_]+(\/)?$/.test(href)) continue
		const title = plain(a[2])
		if (!title) continue
		const author = plain(tds[2] || '') || '未知作者'
		const last = plain(tds[1] || '')
		const status = plain(tds[tds.length - 1] || '')
		list.push({
			title,
			author,
			lastChapter: last,
			status,
			url: absUrl(s, href),
			key: href
		})
		if (list.length >= 40) break
	}
	return { list, error: list.length ? '' : '这个书源里没搜到，换个关键词或换个书源地址' }
}

// 抓目录（站点有时候分页给目录，这里跟一层 index_2.html 之类的「下一页目录」）
export async function fetchChapters(bookUrl) {
	const s = getBookSrc()
	const seenUrl = {}
	const out = []
	let pageUrl = bookUrl
	let pages = 0

	while (pageUrl && pages < 8) {
		pages++
		const r = await fetchHtml(pageUrl, s.charset)
		const html = r.text
		if (!html) break
		seenUrl[pageUrl] = 1
		const re = /<dd>\s*<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/dd>/gi
		let m
		let before = out.length
		while ((m = re.exec(html))) {
			const title = plain(m[2])
			if (!title) continue
			const u = absUrl(s, m[1])
			out.push({ title, url: u })
			if (out.length > 8000) break
		}
		// 本页一个新章节都没见到，说明后面没有目录了
		if (out.length === before) break
		// 找「下一页目录」：常见是 index_2.html / index_2/ 或 目录分页链接
		let next = ''
		const nx = /<a[^>]+href="([^"]*(?:index|list)[_-]?\d+\.html?|index_\d+\/)"[^>]*>\s*(?:下一页|下一頁|下页|»|>>)/i.exec(html)
		if (nx) next = absUrl(s, nx[1])
		if (!next) {
			const guess = /\/index_(\d+)\.html?/i.exec(pageUrl)
			const n = guess ? Number(guess[1]) + 1 : 2
			const cand = pageUrl.replace(/\/(index_\d+\.html?)?$/, '/index_' + n + '.html')
			// 只在猜出来的地址确实还能抓到章节时才继续（避免把同一个目录抓 8 遍）
			if (cand !== pageUrl && !seenUrl[cand]) {
				const probe = await fetchHtml(cand, s.charset)
				if (probe.text && /<dd>\s*<a /i.test(probe.text)) next = cand
			}
		}
		if (!next || seenUrl[next]) break
		pageUrl = next
	}

	// 去重（有的站点第一页会重复贴一次最新章节）
	const uniq = []
	const seenKey = {}
	out.forEach(c => {
		const k = c.url
		if (seenKey[k]) return
		seenKey[k] = 1
		uniq.push(c)
	})
	return uniq
}

// 抓单章正文
export async function fetchChapterText(url) {
	const html = await fetchChapterHtml(url)
	if (!html) return ''
	let box = ''
	const a = /<div[^>]*id="content"[^>]*>([\s\S]*?)<\/div>/i.exec(html)
	if (a) box = a[1]
	if (!box) {
		const b = /<div[^>]*class="[^"]*content[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(html)
		if (b) box = b[1]
	}
	if (!box) {
		const c = /<p[^>]*>([\s\S]{40,}?)<\/p>/gi
		let acc = ''
		let mm
		while ((mm = c.exec(html))) acc += '<p>' + mm[1] + '</p>'
		box = acc
	}
	if (!box) return ''
	let t = box
		.replace(/&nbsp;/g, ' ')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/p>/gi, '\n')
		.replace(/<p[^>]*>/gi, '\n')
		.replace(/<script[\s\S]*?<\/script>/gi, '')
		.replace(/<[^>]*>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
	return t
		.replace(/<\/?[a-zA-Z][^>]*>/g, '')
		.replace(/\S*style="[^"]*"\s*>/g, '')
		.replace(/(^|\n)[,，](?=[\s　])/g, '$1')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
}

function sleep(ms) {
	return new Promise(r => setTimeout(r, ms))
}

// 建目录，返回绝对路径（不带尾部斜杠）
function ensureDir(name) {
	return new Promise(resolve => {
		// #ifdef APP-PLUS
		plus.io.resolveLocalFileSystemURL(
			'_doc/',
			root => {
				root.getDirectory(
					name,
					{ create: true },
					d => {
						let abs = ''
						try {
							abs = plus.io.convertLocalFileSystemURL(d.fullPath || '_doc/' + name)
						} catch (e) {
							abs = ''
						}
						resolve(String(abs).replace(/^file:\/\//, '').replace(/\/+$/, ''))
					},
					() => resolve('')
				)
			},
			() => resolve('')
		)
		// #endif
		// #ifndef APP-PLUS
		resolve('')
		// #endif
	})
}

// 打开一个流式写入器（Java OutputStreamWriter，UTF-8，边下边写，不占内存）
async function openSink(dirAbs, fileName) {
	// #ifdef APP-PLUS
	if (!dirAbs) return null
	try {
		const File = plus.android.importClass('java.io.File')
		const FileOutputStream = plus.android.importClass('java.io.FileOutputStream')
		const OutputStreamWriter = plus.android.importClass('java.io.OutputStreamWriter')
		const abs = dirAbs + '/' + fileName
		const f = new File(abs)
		const fos = new FileOutputStream(f, false)
		// 先写入 BOM 之外什么都不用做，UTF-8 直接写
		const w = new OutputStreamWriter(fos, 'UTF-8')
		return {
			path: 'file://' + abs,
			write(s) {
				plus.android.invoke(w, 'write', s)
				plus.android.invoke(w, 'flush')
			},
			close() {
				try {
					plus.android.invoke(w, 'close')
				} catch (e) {}
				try {
					plus.android.invoke(fos, 'close')
				} catch (e) {}
			}
		}
	} catch (e) {
		console.log('[booksrc] 打开写入器失败', e)
		return null
	}
	// #endif
	// #ifndef APP-PLUS
	return null
	// #endif
}

// 全本下载：边下边写文件，内存只留少量乱序块，能扛住上千章
export async function downloadFullBook(item, onProgress, isCanceled) {
	const chapters = await fetchChapters(item.url)
	if (!chapters.length) throw new Error('目录解析失败，这本书可能不是常规章节结构')
	const total = chapters.length

	const dirAbs = await ensureDir('novels')
	const sink = await openSink(dirAbs, safeName(item.title) + '_' + Date.now() + '.txt')
	if (!sink) throw new Error('手机存储写入失败，无法保存这本书')

	let cursor = 0
	let done = 0
	let failed = 0
	const failedTitles = []
	const buffers = new Array(total)
	let next = 0
	let pending = ''
	const flush = force => {
		while (next < total && buffers[next] !== undefined) {
			pending += buffers[next]
			buffers[next] = undefined
			next++
		}
		// 攒够 12 万字再落盘，减少跨桥调用
		if (pending.length >= 120000 || (force && pending)) {
			sink.write(pending)
			pending = ''
		}
	}
	// 全站限速闸门：站点对单 IP 是「小桶 + 稳态」策略——瞬间能跑十几个请求，持续猛拉就成片 5xx。
	// 所以所有 worker 共用一把闸：请求起点至少间隔 460ms（≈2.2 章/秒），撞到 5xx 就全站停 4s 回血。
	let gateAt = 0
	let cooldownUntil = 0
	const pace = async () => {
		while (true) {
			const now = Date.now()
			if (now < cooldownUntil) {
				await sleep(cooldownUntil - now)
				continue
			}
			const at = Math.max(now, gateAt)
			gateAt = at + 460
			if (at > now) await sleep(at - now)
			return
		}
	}
	const trip = ms => {
		cooldownUntil = Math.max(cooldownUntil, Date.now() + ms)
	}
	// 并发 6 条：因为站点是稳态限速，单条串行也只有 2 章/秒，多开几条把网络抖动/重试的等待吃满，不掉速
	const worker = async (seed) => {
		await sleep(seed * 90)
		while (cursor < total) {
			if (isCanceled && isCanceled()) return
			const i = cursor++
			let body = ''
			// 单章最多试 8 次；撞限速就整体退避（站点是时间窗限流，等一会儿多半能回来）
			for (let k = 0; k < 8 && !body; k++) {
				await pace()
				body = await fetchChapterText(chapters[i].url)
				if (!body) trip(4000 + k * 4000)
			}
			if (!body) {
				failed++
				failedTitles.push(chapters[i].title)
			}
			buffers[i] = chapters[i].title + '\n\n' + (body || '（本章抓取失败，可删掉这本书重下）') + '\n\n'
			done++
			flush()
			if (onProgress) onProgress(done, total, failed)
		}
	}
	const tasks = []
	for (let k = 0; k < 6; k++) tasks.push(worker(k))
	await Promise.all(tasks)
	if (isCanceled && isCanceled()) {
		// 取消：收尾并删掉半截文件，不留垃圾
		try {
			sink.close()
		} catch (e) {}
		removeNovelFile(sink.path)
		return { canceled: true, path: '', total, failed }
	}
	if (failedTitles.length) {
		pending += '\n\n===== 下载说明 =====\n本书共 ' + total + ' 章，其中 ' + failedTitles.length +
			' 章当时没抓到（多为站点限流），书架上可删掉重下补全：\n' + failedTitles.slice(0, 200).join('\n') + '\n'
	}
	flush(true)
	sink.close()
	return { path: sink.path, total, failed }
}

function safeName(t) {
	return String(t || 'book').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40)
}

// 把全文写到本地 txt，返回 file:// 路径（书架里读的就是它，不撑存储 KV）
export function saveNovelText(title, text) {
	return new Promise(resolve => {
		// #ifdef APP-PLUS
		try {
			plus.io.resolveLocalFileSystemURL(
				'_doc/',
				root => {
					root.getDirectory(
						'novels',
						{ create: true },
						dir => {
							const name = safeName(title) + '_' + Date.now() + '.txt'
							dir.getFile(
								name,
								{ create: true },
								entry => {
									entry.createWriter(
										w => {
											w.onwrite = () => {
												let abs = ''
												try {
													abs = plus.io.convertLocalFileSystemURL(entry.fullPath || '_doc/novels/' + name)
												} catch (e) {
													abs = ''
												}
												resolve(abs ? 'file://' + abs.replace(/^file:\/\//, '') : '')
											}
											w.onerror = () => resolve('')
											w.write(text)
										},
										() => resolve('')
									)
								},
								() => resolve('')
							)
						},
						() => resolve('')
					)
				},
				() => resolve('')
			)
		} catch (e) {
			resolve('')
		}
		// #endif
		// #ifndef APP-PLUS
		resolve('')
		// #endif
	})
}

// 删掉下载到本地的正文文件（只用于网络书，不碰用户自己的文件）
export function removeNovelFile(path) {
	// #ifdef APP-PLUS
	try {
		if (!path) return true
		const abs = String(path).replace(/^file:\/\//, '')
		// 只允许删 _doc/novels 下的文件
		if (abs.indexOf('_doc/novels') < 0 && abs.indexOf('/novels/') < 0) return false
		const File = plus.android.importClass('java.io.File')
		const f = new File(abs)
		if (plus.android.invoke(f, 'exists')) plus.android.invoke(f, 'delete')
		return true
	} catch (e) {
		console.log('[booksrc] 删除文件失败', e)
		return false
	}
	// #endif
	// #ifndef APP-PLUS
	return false
	// #endif
}

// 本地文件是否还在（网络书被清理过就会丢）
export function novelFileExists(path) {
	// #ifdef APP-PLUS
	try {
		if (!path) return false
		const abs = String(path).replace(/^file:\/\//, '')
		const File = plus.android.importClass('java.io.File')
		const f = new File(abs)
		return !!plus.android.invoke(f, 'exists')
	} catch (e) {
		return true
	}
	// #endif
	// #ifndef APP-PLUS
	return true
	// #endif
}

// 书源连通性测试
export async function testBookSrc() {
	const r = await searchBooks('斗破')
	if (r.error) return { ok: false, msg: r.error }
	return { ok: true, msg: `通了，搜到 ${r.list.length} 本，示例：《${r.list[0].title}》` }
}
