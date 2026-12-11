// 本地书籍：书架存储、全盘/文件夹扫描、正文读取（txt / md / epub）
import { parseEpub, base64ToBytes } from './epub.js'

const STORE_KEY = 'muse_books'
const BOOK_RE = /\.(txt|md|epub)$/i
const TXT_RE = BOOK_RE // 兼容旧调用

export function isEpub(name) {
	return /\.epub$/i.test(String(name || ''))
}

export function getBooks() {
	const list = uni.getStorageSync(STORE_KEY) || []
	// 清理历史版本可能缓存的超长正文，避免大字符串撑爆内存 / 存储
	list.forEach(b => {
		if (b.content && String(b.content).length > 40000) b.content = ''
	})
	return list
}

export function saveBooks(list) {
	uni.setStorageSync(STORE_KEY, list)
}

export function addBook(book) {
	const list = getBooks()
	const exist = list.findIndex(b => (b.path && b.path === book.path) || b.title === book.title)
	if (exist > -1) {
		list[exist] = Object.assign(list[exist], book)
	} else {
		list.unshift(book)
	}
	saveBooks(list)
	return book
}

export function removeBook(id) {
	const list = getBooks().filter(b => b.id !== id)
	saveBooks(list)
	return list
}

export function updateBook(id, patch) {
	const list = getBooks()
	const item = list.find(b => b.id === id)
	if (item) Object.assign(item, patch)
	saveBooks(list)
	return item
}

export function baseTitle(name) {
	return String(name || '')
		.replace(/^.*[\\/]/, '')
		.replace(/\.(txt|md)$/i, '')
		.trim()
}

// 书架里已经存在的条目是否明显不是书（只看文件名，不读文件、不动原文件）
export function isJunkBook(b) {
	const raw = String((b && (b.path || b.title)) || '').replace(/^file:\/\//, '')
	const name = raw.split('/').pop()
	const base = name.replace(/\.[^.]+$/, '').trim()
	if (!base) return true
	if (/^[.~]/.test(base)) return true
	if (/^[0-9a-f]{8,}$/i.test(base) || /^[0-9a-f-]{16,}$/i.test(base)) return true
	if (NON_BOOK_NAME.test(base) || NON_BOOK_NAME_CN.test(base)) return true
	return false
}

export function bookFromFile(name, path, content) {
	const title = baseTitle(name) || '未命名书籍'
	return {
		id: 'book_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
		title,
		author: '未知作者',
		cover: '',
		path: path || '',
		content: content || '',
		format: isEpub(name) ? 'epub' : 'text',
		size: (content || '').length,
		progress: 0,
		addedAt: Date.now()
	}
}

// 清洗 txt 正文里常见的网页残留实体（书包网等来源常带 &nbsp;）
function cleanText(t) {
	t = String(t || '')
	// 正文不含 HTML 实体时直接返回，避免对超大正文跑多遍全局正则阻塞主线程
	if (t.indexOf('&') < 0) return t
	return t
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&')
}

// App：读文本文件。Java 侧 Scanner 一次性读全本（解码在 Java 完成，仅回传一个字符串，避免逐行往返阻塞主线程）。
// 编码自动探测：优先 UTF-8（含 BOM），若解码出大量替换符说明非 UTF-8，再回退 GB18030（兼容国内 GBK 网文）。
function scanTextOnce(abs, charset) {
	const FileInputStream = plus.android.importClass('java.io.FileInputStream')
	const Scanner = plus.android.importClass('java.util.Scanner')
	const fis = new FileInputStream(abs)
	const sc = new Scanner(fis, charset)
	sc.useDelimiter('\\A')
	const s = sc.next()
	try { sc.close() } catch (e) {}
	return s
}

// 读文件头几个字节，用来认 BOM（UTF-16 / UTF-8 带 BOM 的 txt 以前会被当成 GBK 读成乱码）
function readHeadBytes(abs, n) {
	const out = []
	try {
		const FileInputStream = plus.android.importClass('java.io.FileInputStream')
		const fis = new FileInputStream(abs)
		for (let i = 0; i < n; i++) {
			const b = plus.android.invoke(fis, 'read')
			if (b < 0) break
			out.push(Number(b) & 0xFF)
		}
		try { plus.android.invoke(fis, 'close') } catch (e) {}
	} catch (e) {}
	return out
}

function stripBom(t) {
	let s = String(t || '')
	while (s.length && s.charCodeAt(0) === 0xFEFF) s = s.slice(1)
	return s
}

// ---- 全盘扫描时判断「这个文本文件到底是不是小说」 ----
// 扫描只看扩展名会把 readme、软件说明、日志、配置、源代码一起塞进书架，
// 这里先按文件名否掉一批，再读开头几十行看内容像不像正文。
const NON_BOOK_NAME = /(^|[^a-z0-9])(readme|license|licence|changelog|change[_ -]?log|install|setup|config|settings|logs?|copyright|notice|todo|package|manifest|build|gradle|hosts|key|passwd)([^a-z0-9]|$)/i
const NON_BOOK_NAME_CN = /(安装|使用说明|使用手册|说明书|说明文档|更新日志|更新说明|版本说明|版本信息|免责|声明|协议|隐私|教程|配置|日志|清单|索引|目录|密码|账号|激活|注册码|注意事项|常见问题|问题解答|快捷键)/
const NON_BOOK_TEXT = /(安装步骤|使用方[法式]|更新内容|版本号|下载地址|免责声明|版权所有|客服电话|QQ群|微信群|解压|安装包|授权码|注册码|序列号|激活码|破解版|【下载】|https?:\/\/)/i

// 读开头若干行（逐行 readLine，避免把整本大书拉进内存）
function readHeadLines(abs, charset, maxLines, maxChars) {
	let out = ''
	try {
		const FileInputStream = plus.android.importClass('java.io.FileInputStream')
		const InputStreamReader = plus.android.importClass('java.io.InputStreamReader')
		const BufferedReader = plus.android.importClass('java.io.BufferedReader')
		const fis = new FileInputStream(abs)
		const isr = new InputStreamReader(fis, charset)
		const br = new BufferedReader(isr)
		for (let i = 0; i < maxLines; i++) {
			const line = br.readLine()
			if (line === null) break
			out += String(line) + '\n'
			if (out.length >= maxChars) break
		}
		try { plus.android.invoke(br, 'close') } catch (e) {}
		return out
	} catch (e) {
		return ''
	}
}

function countOf(t, ch) {
	let c = 0
	for (let i = 0; i < t.length; i++) if (t.charAt(i) === ch) c++
	return c
}

// 返回 true 才当作书收进书架
function looksLikeNovel(name, abs, size) {
	const base = String(name || '').replace(/\.[^.]+$/, '')
	if (NON_BOOK_NAME.test(base) || NON_BOOK_NAME_CN.test(base)) return false
	// 隐藏文件、临时文件、哈希命名的缓存（书架里那个「.DC4278477faeb9」就是这么来的）
	if (/^[.~]/.test(base)) return false
	if (/^[0-9a-f]{8,}$/i.test(base) || /^[0-9a-f-]{16,}$/i.test(base)) return false
	if (!/[\u4e00-\u9fa5A-Za-z]/.test(base)) return false
	// 太小的大多是说明、空文件、单个章节残留
	if (size > 0 && size < 600) return false
	let head = readHeadLines(abs, 'UTF-8', 24, 4000)
	if (!head) return false
	// 不是 UTF-8 就按 GB18030 再解一次（国内 txt 网文多为 GBK）
	if (countOf(head, '\uFFFD') / Math.max(1, head.length) > 0.01) {
		const gb = readHeadLines(abs, 'GB18030', 24, 4000)
		if (gb && countOf(gb, '\uFFFD') < countOf(head, '\uFFFD')) head = gb
	}
	head = stripBom(head)
	const n = head.length
	if (n < 60) return false
	if (countOf(head, '\uFFFD') / n > 0.02) return false
	if (head.indexOf('\u0000') >= 0) return false
	// HTML / XML / 源码之类的标记
	if (/<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i.test(head.slice(0, 800))) return false
	if (/^\s*(<\?xml|<!doctype|#include|#!|\{|\[|package\s|import\s|function\s|public\s+class)/i.test(head.slice(0, 200))) return false
	if (NON_BOOK_TEXT.test(head)) return false

	const cjk = (head.match(/[\u4e00-\u9fa5]/g) || []).length
	const letters = (head.match(/[A-Za-z]/g) || []).length
	const codeSyms = (head.match(/[{}<>\[\];=|~^`\\]/g) || []).length
	const lines = head.split('\n').map(s => s.trim()).filter(s => s.length)
	const avg = lines.length ? head.length / lines.length : head.length
	// 代码 / JSON / 表格：符号太密、单行太长
	if (codeSyms / n > 0.05) return false
	if (avg > 400) return false
	// 日志：大量行以时间戳开头
	if (lines.length >= 6) {
		const ts = lines.filter(s => /^[[(]?\d{2,4}[-/:年]\d{1,2}/.test(s)).length
		if (ts / lines.length > 0.3) return false
	}

	let score = 0
	if (cjk / n >= 0.08) score += 3
	else if (cjk / n >= 0.02) score += 1
	if (/第[0-9零一二三四五六七八九十百千万两]{1,6}[章回节卷篇]/.test(head) || /chapter\s+[0-9ivxlcdm]+/i.test(head)) score += 2
	if (avg >= 10 && avg <= 220) score += 1
	if ((head.match(/[“”"「」]/g) || []).length >= 3) score += 1
	if (letters / n >= 0.5 && avg >= 20) score += 1
	return score >= 3
}

export function readBookFile(path, callback) {
	// #ifdef APP-PLUS
	const abs = String(path || '').replace(/^file:\/\//, '')
	try {
		const head = readHeadBytes(abs, 4)
		let charset = 'UTF-8'
		let byBom = false
		if (head[0] === 0xEF && head[1] === 0xBB && head[2] === 0xBF) {
			byBom = true
		} else if (head[0] === 0xFF && head[1] === 0xFE) {
			charset = 'UTF-16LE'
			byBom = true
		} else if (head[0] === 0xFE && head[1] === 0xFF) {
			charset = 'UTF-16BE'
			byBom = true
		}
		let text = scanTextOnce(abs, charset)
		// 没有 BOM 且按 UTF-8 读出来有替换符 => 实为 GBK/GB18030，回退解码
		// 阈值放到 0.1%，避免「大书里只有开头几段乱码」被 0.3% 的门槛漏掉
		if (!byBom && charset === 'UTF-8') {
			const junk = (String(text).match(/\uFFFD/g) || []).length
			if (junk > 0 && junk / Math.max(1, String(text).length) > 0.001) {
				const gb = scanTextOnce(abs, 'GB18030')
				// GB18030 解出来干净就用它，否则保留原文（宁少不乱）
				const gbJunk = (String(gb).match(/\uFFFD/g) || []).length
				if (gbJunk < junk) text = gb
			}
		}
		text = stripBom(text)
		callback(String(text))
	} catch (e) {
		console.log('[reader] 读取书籍失败', e)
		callback('')
	}
	// #endif
	// #ifndef APP-PLUS
	callback('')
	// #endif
}

// App：全盘扫描电子书（优化版：所有文件权限 + 优先扫常用目录 + 去重 + 进度回调）
export function scanDeviceBooks(callback, onProgress) {
	const found = []
	const seen = {}
	const push = (path, name, size) => {
		if (seen[path]) return
		seen[path] = 1
		found.push({ name: name, path: path, size: size || 0 })
	}
	// #ifdef APP-PLUS
	let finished = false
	let skipped = 0
	const finish = () => {
		if (finished) return
		finished = true
		callback(found, { skipped: skipped })
	}
	try {
		const main = plus.android.runtimeMainActivity()
		const Build = plus.android.importClass('android.os.Build')
		const sdk = parseInt(Build.VERSION.SDK_INT || '0', 10)
		const Env = plus.android.importClass('android.os.Environment')
		const File = plus.android.importClass('java.io.File')

		// Android 11+ 读全盘要「所有文件访问权限」，否则看不到 Download/Documents
		if (sdk >= 30) {
			let isManager = false
			try {
				isManager = !!(Env.isExternalStorageManager && Env.isExternalStorageManager())
			} catch (e) {}
			if (!isManager) {
				try {
					const Intent = plus.android.importClass('android.content.Intent')
					const Uri = plus.android.importClass('android.net.Uri')
					const Settings = plus.android.importClass('android.provider.Settings')
					const intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
					intent.setData(Uri.parse('package:' + main.getPackageName()))
					main.startActivity(intent)
				} catch (e) {}
				uni.showModal({
					title: '需要「所有文件访问」权限',
					content: '已经打开系统设置，请允许本应用访问所有文件，然后回来再点一次「全盘扫描」。',
					showCancel: false,
					confirmText: '知道了'
				})
				finish()
				return
			}
		} else {
			try {
				plus.android.requestPermissions(
					['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
					function () {},
					function () {}
				)
			} catch (e) {}
		}

		const started = Date.now()
		// 常用书籍目录优先扫，几秒内就能出结果
		let root = ''
		try {
			root = Env.getExternalStorageDirectory().getAbsolutePath()
		} catch (e) {
			root = '/storage/emulated/0'
		}
		const PRIORITY = [
			root + '/Books', root + '/books', root + '/Documents', root + '/Download',
			root + '/Downloads', root + '/eBooks', root + '/Pictures/Books',
			root + '/tencent/QQBrowser/Download', root + '/tencent/MicroMsg/Download',
			root + '/Android/data/com.tencent.mm/MicroMsg/Download',
			root + '/Kindle', root + '/iReader', root + '/QRead'
		]

		const SKIP = {
			android: 1, data: 1, obb: 1, cache: 1, '.thumbnails': 1, 'lost.dir': 1,
			'.trash': 1, 'miui': 1, '.git': 1, 'node_modules': 1
		}
		let count = 0
		let lastTick = 0

		const walk = (dirPath, depth, maxDepth) => {
			if (depth > maxDepth) return
			if (count > 6000 || Date.now() - started > 60000) return
			let list
			try {
				list = new File(dirPath).listFiles()
			} catch (e) {
				return
			}
			if (!list) return
			const len = list.length
			for (let i = 0; i < len; i++) {
				const f = list[i]
				let name = ''
				try {
					name = String(f.getName())
				} catch (e) {
					continue
				}
				let isDir = false
				try {
					isDir = f.isDirectory()
				} catch (e) {}
				if (isDir) {
					const low = name.toLowerCase()
					if (SKIP[low] || low.charAt(0) === '.') continue
					walk(f.getAbsolutePath(), depth + 1, maxDepth)
					continue
				}
				count++
				if (count - lastTick >= 250) {
					lastTick = count
					if (onProgress) onProgress(count, found.length)
				}
				if (!TXT_RE.test(name)) continue
				let size = 0
				try {
					size = Number(f.length())
				} catch (e) {}
				if (size > 50 * 1024 * 1024) continue
				// epub 本身就是电子书，txt/md 要再看内容像不像正文
				if (!isEpub(name)) {
					let ok = false
					try {
						ok = looksLikeNovel(name, f.getAbsolutePath(), size)
					} catch (e) {
						ok = true
					}
					if (!ok) {
						skipped++
						continue
					}
				}
				push('file://' + f.getAbsolutePath(), name, size)
			}
		}

		// 1) 先扫常用目录（深 3 层）
		PRIORITY.forEach(p => {
			try {
				if (new File(p).exists()) walk(p, 0, 3)
			} catch (e) {}
		})
		// 2) 再扫整个外部存储（深 6 层）
		walk(root, 0, 6)
		// 3) 多用户 / SD 卡
		try {
			const dirs = main.getExternalFilesDirs(null)
			if (dirs) {
				for (let i = 0; i < dirs.length; i++) {
					const p = String(dirs[i].getAbsolutePath())
					const sdRoot = p.split('/Android/')[0]
					if (sdRoot && sdRoot !== root) walk(sdRoot, 0, 6)
				}
			}
		} catch (e) {}

		if (onProgress) onProgress(count, found.length)
	} catch (e) {
		console.log('扫描书籍失败', e)
	}
	finish()
	// #endif
	// #ifndef APP-PLUS
	callback(found)
	// #endif
}

// H5：选文件夹（mode='dir'）或选多个文件（mode='files'），读 txt/md
export function importBooksH5(callback, mode) {
	// #ifdef H5
	const input = document.createElement('input')
	input.type = 'file'
	input.multiple = true
	if (mode !== 'files') {
		input.setAttribute('webkitdirectory', '')
		input.setAttribute('directory', '')
	}
	input.accept = '.txt,.md,.epub,text/plain,text/markdown,application/epub+zip'
	input.style.display = 'none'
	document.body.appendChild(input)
	input.onchange = async e => {
		const files = Array.from((e.target && e.target.files) || [])
		if (input.parentNode) document.body.removeChild(input)
		const books = []
		const seen = {}
		for (let i = 0; i < files.length && books.length < 300; i++) {
			const f = files[i]
			if (!BOOK_RE.test(f.name)) continue
			if (f.size > 30 * 1024 * 1024) continue
			const key = f.name + '_' + f.size
			if (seen[key]) continue
			seen[key] = 1
			let book = null
			if (isEpub(f.name)) {
				try {
					const bytes = new Uint8Array(await f.arrayBuffer())
					const res = parseEpub(bytes)
					book = bookFromFile(f.name, '', res.text)
					book.format = 'epub'
					book.title = res.title || book.title
					book.author = res.author || book.author
					book.chaptersMeta = chaptersWithOffset(res.chapters, res.text)
					book.size = res.text.length
				} catch (err) {
					console.log('epub 解析失败: ' + f.name, err)
					continue
				}
			} else {
				let content = ''
				try {
					content = await f.text()
				} catch (err) {
					continue
				}
				if (content.length > 600000) content = content.slice(0, 600000)
				book = bookFromFile(f.name, '', content)
			}
			book.session = true
			books.push(book)
		}
		callback(books)
	}
	input.click()
	// #endif
	// #ifndef H5
	callback([])
	// #endif
}

// App：读二进制文件（epub 用 dataURL 转字节）
export function readBookBytes(path, callback) {
	// #ifdef APP-PLUS
	try {
		plus.io.resolveLocalFileSystemURL(path, entry => {
			entry.file(file => {
				const reader = new plus.io.FileReader()
				reader.onloadend = e => {
					try {
						const bytes = base64ToBytes(String((e.target && e.target.result) || ''))
						callback(bytes && bytes.length ? bytes : null)
					} catch (err) {
						callback(null)
					}
				}
				reader.onerror = () => callback(null)
				reader.readAsDataURL(file)
			}, () => callback(null))
		}, () => callback(null))
	} catch (e) {
		callback(null)
	}
	// #endif
	// #ifndef APP-PLUS
	callback(null)
	// #endif
}

// epub 章节偏移：按章节标题在合并正文里的位置算
function chaptersWithOffset(chapters, text) {
	const out = []
	let from = 0
	chapters.forEach(c => {
		const pos = text.indexOf(c.title, from)
		const offset = pos > -1 ? pos : from
		out.push({ title: c.title, offset: offset })
		from = offset + 1
	})
	return out
}

// 统一读一本书：返回 { text, chapters }
export function loadBookContent(book, callback) {
	const done = (text, chapters) => {
		// 兜底上限：留足余量容纳常见超大网文（22MB 级 GBK 约 1100 万字），正常整本读出、目录完整
		const MAX_CHARS = 13000000
		let t = cleanText(text)
		if (t.length > MAX_CHARS) t = t.slice(0, MAX_CHARS)
		callback({ text: t, chapters: chapters && chapters.length ? chapters : parseChapters(t) })
	}
	if (book && book.content && !(book && book.path)) {
		done(book.content, book.chaptersMeta)
		return
	}
	const path = (book && book.path) || ''
	const epub = (book && book.format === 'epub') || isEpub(path)
	if (epub) {
		const parse = bytes => {
			try {
				const res = parseEpub(bytes)
				done(res.text, chaptersWithOffset(res.chapters, res.text))
				return
			} catch (e) {
				console.log('epub 解析失败', e)
			}
			done('（EPUB 解析失败，文件可能损坏或加密）')
		}
		// #ifdef APP-PLUS
		readBookBytes(path, bytes => (bytes ? parse(bytes) : done('（读取 EPUB 失败）')))
		// #endif
		// #ifndef APP-PLUS
		done('（浏览器里请用「导入」重新加一次这本书）')
		// #endif
		return
	}
	readBookFile(path, text => done(text))
}

// 解析章节：第X章 / 第X节 / 第X回
export function parseChapters(content) {
	// 只按 \n 切行、并保留行尾 \r，保证累加出来的 offset 与 content 中的真实下标完全一致
	const lines = String(content || '').split('\n')
	const list = []
	let offset = 0
	for (let i = 0; i < lines.length && list.length < 8000; i++) {
		const t = lines[i].trim()
		const titleLike = t && t.length <= 40 && /^第\s*[0-9一二三四五六七八九十百千零〇两]+\s*[章节回卷]/.test(t)
		// 以句读结尾的多为正文段落，不算章节标题，避免误匹配
		const notBody = titleLike && !/[。！？…，、：；]$/.test(t)
		if (notBody) {
			list.push({ title: t, offset: offset })
		}
		offset += lines[i].length + 1
	}
	return list
}
