// 歌词识别：把音频文件丢给「OpenAI 兼容的语音识别接口」，拿回带时间戳的歌词
// 支持：OpenAI Whisper / 硅基流动 SiliconFlow / Groq 等兼容接口
// 原理：uni.uploadFile 上传音频 → 返回 segments（含 start/end）→ 切句后转成 LRC
import { segmentsToLRC, plainToLRC } from './lrc.js'

const CONF_KEY = 'muse_asr_conf'
// 多数 Whisper 兼容接口的硬上限是 25MB
const MAX_BYTES = 25 * 1024 * 1024

const DEFAULT_CONF = {
	base: 'https://api.siliconflow.cn/v1/audio/transcriptions',
	key: '',
	model: 'FunAudioLLM/SenseVoiceSmall',
	language: '' // 空 = 自动识别语言
}

export function getAsrConf() {
	const saved = uni.getStorageSync(CONF_KEY) || {}
	return Object.assign({}, DEFAULT_CONF, saved)
}

export function saveAsrConf(conf) {
	uni.setStorageSync(CONF_KEY, Object.assign({}, getAsrConf(), conf))
}

export function hasAsrKey() {
	const c = getAsrConf()
	return !!(c.key && c.base)
}

// 取音频真实时长：纯文本兜底时用来均匀铺时间轴
export function probeDuration(filePath, timeoutMs = 8000) {
	return new Promise(resolve => {
		if (!filePath) {
			resolve(0)
			return
		}
		let done = false
		const finish = v => {
			if (done) return
			done = true
			try { ctx.destroy() } catch (e) {}
			resolve(v > 0 && isFinite(v) ? v : 0)
		}
		let ctx = uni.createInnerAudioContext()
		ctx.autoplay = false
		ctx.onCanplay(() => finish(ctx.duration))
		ctx.onError(() => finish(0))
		try { ctx.src = filePath } catch (e) { finish(0) }
		setTimeout(() => finish(0), timeoutMs)
	})
}

// 取文件体积（App 端才有），拿不到就返回 0，不阻断流程
function getSize(filePath) {
	return new Promise(resolve => {
		// #ifdef APP-PLUS
		try {
			plus.io.resolveLocalFileSystemURL(filePath, entry => {
				entry.file(f => resolve(f.size || 0), () => resolve(0))
			}, () => resolve(0))
			return
		} catch (e) {
			resolve(0)
		}
		// #endif
		resolve(0)
	})
}

function httpMessage(code) {
	if (code === 401 || code === 403) return 'Key 无效或没有权限，检查一下 API Key'
	if (code === 413) return '音频文件超过 25MB 上限，这首歌识别不了，可以改用「粘贴歌词」'
	if (code === 429) return '接口限流或额度用完了，稍后再试'
	if (code === 404) return '接口地址不对，检查一下地址（结尾要带 /audio/transcriptions）'
	if (code >= 500) return '识别服务暂时不可用（' + code + '），稍后再试'
	return '识别失败（HTTP ' + code + '）'
}

/**
 * 识别歌词
 * @param {String} filePath 音频本地路径
 * @param {Number} duration 音频时长（秒），用于纯文本结果的时间分配
 * @param {Object} opts { onStage }
 * @returns Promise<{ lrc: String, text: String, lines: Number, mode: 'segment'|'text' }>
 */
export async function recogniseLyrics(filePath, duration, opts = {}) {
	const conf = getAsrConf()
	if (!conf.key) throw new Error('还没有配置识别服务的 API Key')
	if (!filePath) throw new Error('音频路径无效')

	const size = await getSize(filePath)
	if (size > MAX_BYTES && !opts.force) {
		const mb = (size / 1024 / 1024).toFixed(1)
		const err = new Error('这首歌有 ' + mb + 'MB，超过多数识别接口 25MB 上限')
		err.code = 'TOO_LARGE'
		err.sizeMB = Number(mb)
		throw err
	}

	const form = {
		model: conf.model,
		response_format: 'verbose_json',
		'timestamp_granularities[]': 'segment'
	}
	// 自动语言时不传 language，让模型自己判断（英文歌硬塞 zh 会识别成中文）
	if (conf.language) form.language = conf.language

	return new Promise((resolve, reject) => {
		let settled = false
		const done = (fn, arg) => {
			if (settled) return
			settled = true
			fn(arg)
		}
		uni.uploadFile({
			url: conf.base,
			filePath: filePath,
			name: 'file',
			header: {
				Authorization: 'Bearer ' + conf.key
			},
			formData: form,
			timeout: 180000,
			success: res => {
				const code = res.statusCode || 0
				if (code && code !== 200) {
					done(reject, new Error(httpMessage(code)))
					return
				}
				let data = res.data
				try {
					data = typeof data === 'string' ? JSON.parse(data) : data
				} catch (e) {
					done(reject, new Error('接口返回不是 JSON：' + String(res.data).slice(0, 120)))
					return
				}
				if (data && data.error) {
					done(reject, new Error(data.error.message || httpMessage(code)))
					return
				}
				const text = String((data && data.text) || '').trim()
				if (data && data.segments && data.segments.length) {
					const lrc = segmentsToLRC(data.segments)
					if (!lrc) {
						done(reject, new Error('识别结果里没有有效歌词（可能是纯音乐）'))
						return
					}
					done(resolve, {
						lrc,
						text,
						lines: lrc.split('\n').length,
						mode: 'segment'
					})
					return
				}
				if (text) {
					const lrc = plainToLRC(text, duration || 0)
					done(resolve, {
						lrc,
						text,
						lines: lrc.split('\n').length,
						mode: 'text'
					})
					return
				}
				done(reject, new Error('没有识别出内容（可能是纯音乐或接口未返回文本）'))
			},
			fail: err => {
				const msg = String((err && err.errMsg) || '网络错误')
				if (/timeout/i.test(msg)) {
					done(reject, new Error('识别超时（3 分钟），这首歌可能太长，可以换短一点的音频试试'))
				} else if (/cancel/i.test(msg)) {
					done(reject, new Error('已取消识别'))
				} else {
					done(reject, new Error('上传失败：' + msg))
				}
			}
		})
	})
}
