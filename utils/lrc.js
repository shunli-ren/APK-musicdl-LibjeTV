// LRC 歌词解析 / 生成 / 定位
export function parseLRC(text) {
	const lines = []
	if (!text) return lines
	const tagRe = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
	const rows = String(text).split(/\r?\n/)
	rows.forEach(raw => {
		const tags = []
		let m
		tagRe.lastIndex = 0
		while ((m = tagRe.exec(raw)) !== null) {
			tags.push(m)
		}
		const content = raw.replace(tagRe, '').trim()
		if (!tags.length || !content) return
		if (/^\[/.test(content)) return
		tags.forEach(t => {
			const min = parseInt(t[1], 10)
			const sec = parseInt(t[2], 10)
			let ms = 0
			if (t[3]) {
				const d = t[3]
				ms = d.length === 1 ? Number(d) / 10 : d.length === 2 ? Number(d) / 100 : Number(d) / 1000
			}
			lines.push({ time: min * 60 + sec + ms, text: content })
		})
	})
	lines.sort((a, b) => a.time - b.time)
	return lines
}

// 当前时间对应的歌词行索引（-1 表示还没到第一句）
export function indexAt(lines, t) {
	if (!lines || !lines.length) return -1
	let idx = -1
	for (let i = 0; i < lines.length; i++) {
		if (lines[i].time <= t + 0.05) {
			idx = i
		} else {
			break
		}
	}
	return idx
}

// 识别结果里的长句按标点拆成短句：一句一行更适合滚动，也更贴合演唱节奏
const SPLIT_RE = /[，,。.！!？?；;、：:\n]/
function splitSentence(text) {
	const raw = String(text || '').trim()
	if (!raw) return []
	// 保留标点断句
	const parts = raw.split(/([，,。.！!？?；;、：:])/).reduce((acc, piece, i, arr) => {
		if (!piece) return acc
		if (SPLIT_RE.test(piece)) {
			if (acc.length) acc[acc.length - 1] += piece
			else acc.push(piece)
		} else {
			acc.push(piece)
		}
		return acc
	}, [])
	const cleaned = parts.map(s => s.trim()).filter(Boolean)
	// 个别超长且没有标点的段，再按 18 字左右硬切，避免一行占满整屏
	const out = []
	cleaned.forEach(p => {
		if (p.length <= 24) {
			out.push(p)
			return
		}
		let buf = ''
		Array.from(p).forEach(ch => {
			buf += ch
			if (buf.length >= 18) {
				out.push(buf)
				buf = ''
			}
		})
		if (buf) out.push(buf)
	})
	return out.length ? out : [raw]
}

function toLrcTime(t) {
	const v = Math.max(0, Number(t) || 0)
	const m = Math.floor(v / 60)
	const sec = (v % 60).toFixed(2)
	return `[${String(m).padStart(2, '0')}:${Number(sec) < 10 ? '0' + sec : sec}]`
}

// 把"带时间戳的识别结果"转成 LRC 文本
// 每个 segment 内部按字数把 start~end 的时长分给各个短句，滚动不会一顿一顿
export function segmentsToLRC(segments, opts = {}) {
	if (!segments || !segments.length) return ''
	const rows = []
	segments.forEach((seg, idx) => {
		const text = String(seg.text || '').trim()
		if (!text) return
		const start = Number(seg.start) || 0
		let end = Number(seg.end)
		if (!(end > start)) {
			const nextStart = segments[idx + 1] ? Number(segments[idx + 1].start) : 0
			end = nextStart > start ? nextStart : start + 2.5
		}
		const parts = opts.split === false ? [text] : splitSentence(text)
		const totalChars = parts.reduce((n, p) => n + Array.from(p).length, 0) || 1
		let cursor = start
		parts.forEach(p => {
			const weight = Array.from(p).length / totalChars
			rows.push({ time: cursor, text: p })
			cursor += Math.max(0.4, (end - start) * weight)
		})
	})

	// 去掉相邻重复行，并保证时间严格递增
	const cleaned = []
	rows.forEach(r => {
		const last = cleaned[cleaned.length - 1]
		if (last && last.text === r.text) return
		if (last && r.time < last.time + 0.3) r.time = last.time + 0.3
		cleaned.push(r)
	})
	return cleaned.map(r => toLrcTime(r.time) + r.text).join('\n')
}

// 纯文本换行转 LRC（没有时间戳时，按固定间隔平均分配）
export function plainToLRC(text, totalSeconds = 0) {
	let rows = String(text || '')
		.split(/\r?\n/)
		.map(s => s.trim())
		.filter(Boolean)
	if (!rows.length) return ''
	// 接口只回了一段长文本时，按标点拆句，别整首挤成一行
	if (rows.length < 3) rows = splitSentence(rows.join(' '))
	const gap = totalSeconds > 0 ? Math.max(1.2, totalSeconds / rows.length) : 3
	return rows
		.map((row, i) => {
			const t = Math.min(i * gap, totalSeconds > 0 ? Math.max(0, totalSeconds - 0.5) : i * gap)
			return toLrcTime(t) + row
		})
		.join('\n')
}
