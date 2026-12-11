// EPUB 解析：解压 zip → container.xml → OPF → spine 章节 → 纯文本
// 依赖 utils/vendor/fflate.js（本地打包的 zip 解压库，不依赖 CDN）
import { unzipSync, strFromU8 } from './vendor/fflate.js'

const NS = '(?:[A-Za-z0-9_-]+:)?'

function attr(tag, name) {
	const re = new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i')
	const m = re.exec(tag) || new RegExp(name + "\\s*=\\s*'([^']*)'", 'i').exec(tag)
	return m ? m[1] : ''
}

function stripTags(html) {
	let s = String(html || '')
	s = s.replace(/<!--[\s\S]*?-->/g, '')
	s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
	s = s.replace(/<br\s*\/?>/gi, '\n')
	s = s.replace(/<\/?(div|p|section|article|li|tr|blockquote|pre|h\d)[^>]*>/gi, '\n')
	s = s.replace(/<[^>]+>/g, '')
	s = s.replace(/&nbsp;/gi, ' ')
	s = s.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
	s = s.replace(/&apos;/gi, "'").replace(/&#39;/gi, "'").replace(/&amp;/gi, '&')
	s = s.replace(/&#(\d+);/g, (m, d) => String.fromCharCode(Number(d)))
	s = s.replace(/[ \t\u00a0]+/g, ' ')
	s = s.replace(/\r/g, '')
	s = s.split('\n').map(l => l.trim()).join('\n')
	s = s.replace(/\n{3,}/g, '\n\n')
	return s.trim()
}

// 章节内的标题：优先 h1~h3 的第一行
function guessTitle(html, text) {
	const m = /<(h1|h2|h3)[^>]*>([\s\S]*?)<\/\1>/i.exec(html || '')
	if (m) {
		const t = stripTags(m[2]).replace(/\n/g, ' ').trim()
		if (t && t.length <= 40) return t
	}
	const first = (text || '').split('\n').find(l => l.trim())
	return first ? first.trim().slice(0, 40) : ''
}

function joinPath(base, rel) {
	if (!rel) return base
	if (rel.charAt(0) === '/') return rel.slice(1)
	const parts = base.split('/').slice(0, -1)
	rel.split('/').forEach(p => {
		if (p === '..') parts.pop()
		else if (p && p !== '.') parts.push(p)
	})
	return parts.join('/')
}

function fileText(files, names, path) {
	const key = Object.keys(files).find(k => k === path)
	if (key) return strFromU8(files[key])
	const lower = String(path).toLowerCase()
	const k2 = names.find(n => n.toLowerCase() === lower)
	return k2 ? strFromU8(files[k2]) : ''
}

// bytes: Uint8Array。同步解析，返回 { title, author, chapters:[{title,text}], text }
export function parseEpub(bytes) {
	const files = unzipSync(bytes)
	const names = Object.keys(files)

	// 1. META-INF/container.xml 找到 OPF
	let opfPath = ''
	const containerKey = names.find(n => /meta-inf\/container\.xml/i.test(n))
	if (containerKey) {
		const xml = strFromU8(files[containerKey])
		const m = new RegExp('<' + NS + 'rootfile[^>]*>', 'i').exec(xml)
		if (m) opfPath = attr(m[0], 'full-path')
	}
	if (!opfPath) {
		const anyOpf = names.find(n => /\.opf$/i.test(n))
		if (!anyOpf) throw new Error('不是有效的 EPUB（找不到 .opf）')
		opfPath = anyOpf
	}

	const opf = fileText(files, names, opfPath)
	if (!opf) throw new Error('EPUB 内容损坏（OPF 读取失败）')

	// 2. 书名 / 作者
	const titleM = new RegExp('<' + NS + 'title[^>]*>([\\s\\S]*?)</' + NS + 'title>', 'i').exec(opf)
	const authorM = new RegExp('<' + NS + 'creator[^>]*>([\\s\\S]*?)</' + NS + 'creator>', 'i').exec(opf)
	const bookTitle = titleM ? stripTags(titleM[1]).replace(/\n/g, ' ').trim() : ''
	const bookAuthor = authorM ? stripTags(authorM[1]).replace(/\n/g, ' ').trim() : ''

	// 3. manifest
	const items = {}
	const itemRe = /<item\s+[^>]*>/gi
	let im
	while ((im = itemRe.exec(opf))) {
		const tag = im[0]
		const id = attr(tag, 'id')
		const href = attr(tag, 'href')
		const media = attr(tag, 'media-type')
		const props = attr(tag, 'properties')
		if (!id || !href) continue
		items[id] = {
			href: joinPath(opfPath, decodeURIComponent(href)),
			media: media,
			props: props
		}
	}

	// 4. spine 顺序
	const spineChunk = /<spine[\s\S]*?<\/spine>/i.exec(opf)
	const order = []
	if (spineChunk) {
		const refRe = /<itemref\s+[^>]*>/gi
		let rm
		while ((rm = refRe.exec(spineChunk[0]))) {
			const idref = attr(rm[0], 'idref')
			if (idref && items[idref]) order.push(items[idref])
		}
	}
	if (!order.length) {
		Object.keys(items).forEach(k => {
			const it = items[k]
			if (/(x?html|xml)/i.test(it.media) || /\.(xhtml|html|htm)$/i.test(it.href)) order.push(it)
		})
	}

	// 5. 逐章转文本（跳过目录/封面页）
	const chapters = []
	order.forEach((it, idx) => {
		if (/nav|cover/i.test(it.props) || /(nav|toc|cover|copyright)/i.test(it.href)) return
		if (!/(x?html|xml)/i.test(it.media) && !/\.(xhtml|html|htm)$/i.test(it.href)) return
		const raw = fileText(files, names, it.href)
		if (!raw) return
		const text = stripTags(raw)
		if (text.length < 2) return
		chapters.push({ title: guessTitle(raw, text) || '第 ' + (chapters.length + 1) + ' 章', text: text })
	})

	if (!chapters.length) throw new Error('EPUB 里没有解析到正文')

	const text = chapters.map(c => c.title + '\n\n' + c.text).join('\n\n')
	return {
		title: bookTitle,
		author: bookAuthor || '未知作者',
		chapters: chapters,
		text: text
	}
}

// base64 -> Uint8Array（App 端 plus FileReader 只给 dataURL 时用）
export function base64ToBytes(dataUrl) {
	const s = String(dataUrl || '')
	const b64 = s.indexOf(',') > -1 ? s.slice(s.indexOf(',') + 1) : s
	const bin = atob(b64)
	const len = bin.length
	const out = new Uint8Array(len)
	for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i)
	return out
}

export const EPUB_RE = /\.epub$/i
