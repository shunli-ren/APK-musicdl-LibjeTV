// 本地音乐：导入、存储、目录扫描
// - H5：uni.chooseFile（仅当前会话有效，预览用），可同时选音频 + 同名 .lrc
// - App：系统文件选择器（取出真实路径）+ 「扫描目录」兜底（最稳，会自动配对同名 .lrc）

const STORE_KEY = 'muse_local_songs'
const DOC_DIR = '_doc/music/'
const AUDIO_RE = /\.(mp3|wav|m4a|aac|flac|ogg)$/i

import { syncLocalPlaylist } from '@/utils/musicSquare.js'

// 把本地音乐同步进第一屏的「本地音乐」歌单（批量导入时合并成一次写入）
let syncTimer = null
export function syncToFirstScreen() {
	if (syncTimer) clearTimeout(syncTimer)
	syncTimer = setTimeout(() => {
		syncTimer = null
		try { syncLocalPlaylist(getLocalSongs()) } catch (e) {}
	}, 400)
}

export function getLocalSongs() {
	return uni.getStorageSync(STORE_KEY) || []
}

export function saveLocalSongs(list) {
	uni.setStorageSync(STORE_KEY, list)
}

export function addLocalSong(song) {
	const list = getLocalSongs()
	const exist = list.findIndex(s => s.title === song.title && s.src === song.src)
	if (exist > -1) return list[exist]
	list.unshift(song)
	saveLocalSongs(list)
	syncToFirstScreen()
	return song
}

export function removeLocalSong(id) {
	const list = getLocalSongs().filter(s => s.id !== id)
	saveLocalSongs(list)
	syncToFirstScreen()
	return list
}

export function updateLocalSong(id, patch) {
	const list = getLocalSongs()
	const item = list.find(s => s.id === id)
	if (item) Object.assign(item, patch)
	saveLocalSongs(list)
	syncToFirstScreen()
	return item
}

// 文件名去掉扩展名，用来做「同名配对」
export function baseName(name) {
	return String(name || '')
		.replace(/^.*[\\/]/, '')
		.replace(/\.(mp3|wav|m4a|aac|flac|ogg|lrc)$/i, '')
		.trim()
		.toLowerCase()
}

export function songFromFile(name, path) {
	const title = (name || '未知歌曲').replace(/\.(mp3|wav|m4a|aac|flac|ogg)$/i, '')
	return {
		id: 'local_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
		title,
		artist: '本地音乐',
		album: '我的音乐库',
		cover: '',
		src: path,
		tag: '本地',
		local: true,
		lrc: ''
	}
}

// 目录说明文案（App 端展示给用户）
export function docDirHint() {
	// #ifdef APP-PLUS
	return 'Android/data/' + (plus.os.name === 'Android' ? 'io.dcloud.HBuilder' : '') + '/documents/music'
	// #endif
	return 'doc/music'
}

// ---------- 读取文本文件（App） ----------
function readTextFile(path, callback) {
	// #ifdef APP-PLUS
	try {
		plus.io.resolveLocalFileSystemURL(path, entry => {
			entry.file(file => {
				const reader = new plus.io.FileReader()
				reader.onloadend = e => callback(String((e.target && e.target.result) || ''))
				reader.onerror = () => callback('')
				reader.readAsText(file, 'utf-8')
			}, () => callback(''))
		}, () => callback(''))
	} catch (e) {
		callback('')
	}
	// #endif
	// #ifndef APP-PLUS
	callback('')
	// #endif
}

// ---------- H5：多选音频 + 同名歌词 ----------
export function pickLocalFilesH5(callback) {
	// #ifdef H5
	uni.chooseFile({
		count: 20,
		type: 'file',
		extension: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'lrc'],
		success: async res => {
			const files = res.tempFiles || []
			const audios = files.filter(f => AUDIO_RE.test(f.name || f.path || ''))
			const lrcs = files.filter(f => /\.lrc$/i.test(f.name || f.path || ''))
			const lrcMap = {}
			for (let i = 0; i < lrcs.length; i++) {
				const f = lrcs[i]
				const key = baseName(f.name || f.path)
				try {
					const txt = await (await fetch(f.path)).text()
					if (txt) lrcMap[key] = txt
				} catch (e) {
					// 忽略单个歌词读取失败
				}
			}
			const songs = audios.map(f => {
				const song = songFromFile(f.name || (f.path || '').split('/').pop(), f.path)
				song.session = true // 刷新后失效
				const key = baseName(f.name || f.path)
				if (lrcMap[key]) {
					song.lrc = lrcMap[key]
					uni.setStorageSync('muse_lrc_' + song.id, lrcMap[key])
				}
				return song
			})
			callback(songs)
		},
		fail: () => callback([])
	})
	// #endif
	// #ifndef H5
	callback([])
	// #endif
}

// 兼容旧调用：只取一个音频
export function pickAudioH5(callback) {
	pickLocalFilesH5(songs => callback(songs && songs.length ? songs[0] : null))
}

// ---------- App 系统文件选择器 ----------
export function pickAudioApp(callback) {
	// #ifdef APP-PLUS
	try {
		const main = plus.android.runtimeMainActivity()
		const Intent = plus.android.importClass('android.content.Intent')
		const intent = new Intent(Intent.ACTION_GET_CONTENT)
		intent.setType('audio/*')
		intent.addCategory(Intent.CATEGORY_OPENABLE)

		main.onActivityResult = function(requestCode, resultCode, data) {
			if (requestCode !== 1001 || !data) return
			let path = ''
			let name = ''
			try {
				const uri = data.getData()
				const resolver = main.getContentResolver()
				const cursor = resolver.query(uri, null, null, null, null)
				if (cursor && cursor.moveToFirst()) {
					const iData = cursor.getColumnIndex('_data')
					const iName = cursor.getColumnIndex('_display_name')
					if (iData > -1) path = cursor.getString(iData) || ''
					if (iName > -1) name = cursor.getString(iName) || ''
					cursor.close()
				}
			} catch (e) {
				console.log('读取选择结果失败', e)
			}
			if (path) {
				const song = songFromFile(name || path.split('/').pop(), 'file://' + path)
				// 同目录同名 .lrc 自动配对
				const dir = path.replace(/[^/]*$/, '')
				const lrcPath = dir + baseName(name || path) + '.lrc'
				readTextFile(lrcPath, txt => {
					if (txt) song.lrc = txt
					callback(song)
				})
			} else {
				callback(null)
				uni.showToast({ title: '没拿到文件路径，请用「扫描目录」方式导入', icon: 'none' })
			}
		}
		main.startActivityForResult(intent, 1001)
		return true
	} catch (e) {
		console.log('文件选择器不可用', e)
		return false
	}
	// #endif
	// #ifndef APP-PLUS
	return false
	// #endif
}

// ---------- App 扫描 _doc/music 目录（音频 + 歌词一起扫） ----------
export function scanDocMusic(callback) {
	const audios = []
	const lrcs = []
	// #ifdef APP-PLUS
	try {
		plus.io.resolveLocalFileSystemURL(DOC_DIR, entry => {
			const reader = entry.createReader()
			reader.readEntries(entries => {
				const walk = list => {
					list.forEach(e => {
						if (!e.isFile) return
						if (AUDIO_RE.test(e.name)) {
							audios.push({
								name: e.name,
								path: plus.io.convertLocalFileSystemURL(DOC_DIR + e.name)
							})
						} else if (/\.lrc$/i.test(e.name)) {
							lrcs.push({
								name: e.name,
								path: plus.io.convertLocalFileSystemURL(DOC_DIR + e.name)
							})
						}
					})
				}
				walk(entries)
				// 目录条目可能分页返回，最多再读两批
				callback({ audios, lrcs })
			}, () => callback({ audios, lrcs }))
		}, () => callback({ audios, lrcs }))
	} catch (e) {
		callback({ audios, lrcs })
	}
	// #endif
	// #ifndef APP-PLUS
	callback({ audios, lrcs })
	// #endif
}

// 扫描结果入库：音频按同名 .lrc 自动绑歌词
export function importScanned(data, done) {
	const audios = (data && data.audios) || []
	const lrcs = (data && data.lrcs) || []
	const lrcMap = {}
	lrcs.forEach(f => { lrcMap[baseName(f.name)] = f.path })

	let pending = 0
	let added = 0
	const finish = () => {
		if (pending === 0 && done) done(added)
	}

	audios.forEach(f => {
		const existing = getLocalSongs().find(s => s.src === f.path)
		if (existing) return
		const song = songFromFile(f.name, f.path)
		const lrcPath = lrcMap[baseName(f.name)]
		if (lrcPath) {
			pending++
			readTextFile(lrcPath, txt => {
				if (txt) {
					song.lrc = txt
					uni.setStorageSync('muse_lrc_' + song.id, txt)
				}
				addLocalSong(song)
				added++
				pending--
				finish()
			})
		} else {
			addLocalSong(song)
			added++
		}
	})
	if (pending === 0) finish()
	return added
}

// 给已有本地歌补歌词（同名 .lrc），返回补上的数量
export function pairLyrics(data, done) {
	const lrcs = (data && data.lrcs) || []
	const lrcMap = {}
	lrcs.forEach(f => { lrcMap[baseName(f.name)] = f.path })
	const list = getLocalSongs()
	const targets = list.filter(s => lrcMap[baseName(s.title)])
	if (!targets.length) {
		done(0)
		return
	}
	let pending = targets.length
	let matched = 0
	targets.forEach(s => {
		readTextFile(lrcMap[baseName(s.title)], txt => {
			if (txt) {
				s.lrc = txt
				uni.setStorageSync('muse_lrc_' + s.id, txt)
				matched++
			}
			pending--
			if (pending === 0) {
				saveLocalSongs(list)
				syncToFirstScreen()
				done(matched)
			}
		})
	})
}

// ---------- 一键全盘扫描 ----------
// App：申请存储权限后递归扫整个外部存储（跳过系统/缓存目录），返回 {audios, lrcs}
export function scanDeviceMusic(callback) {
	const audios = []
	const lrcs = []
	// #ifdef APP-PLUS
	let finished = false
	const finish = () => {
		if (finished) return
		finished = true
		callback({ audios, lrcs })
	}
	try {
		// 申请存储权限（已授予则空回调）；不把扫描堵在权限回调里，与书籍全盘扫描保持一致
		try {
			plus.android.requestPermissions(
				['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.READ_MEDIA_AUDIO'],
				() => {},
				() => {}
			)
		} catch (e) {}
		try {
			const Environment = plus.android.importClass('android.os.Environment')
			let root = '/storage/emulated/0'
			try {
				const extDir = Environment.getExternalStorageDirectory()
				if (extDir) {
					const p = extDir.getAbsolutePath ? extDir.getAbsolutePath() : extDir.toString()
					if (p) root = String(p)
				}
			} catch (e) {}
			const File = plus.android.importClass('java.io.File')
			const SKIP = {
				android: 1, dcim: 1, cache: 1, '.thumbnails': 1, 'lost.dir': 1,
				obb: 1, 'com.android': 1, 'data': 1, 'miui': 1, 'backups': 1
			}
			let count = 0
			const walk = (dirPath, depth) => {
				if (depth > 6 || count > 4000) return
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
					if (f.isDirectory()) {
						const low = name.toLowerCase()
						if (SKIP[low] || low.indexOf('com.') === 0) continue
						walk(f.getAbsolutePath(), depth + 1)
					} else {
						count++
						if (count > 4000) return
						if (AUDIO_RE.test(name)) {
							audios.push({ name: name, path: 'file://' + f.getAbsolutePath() })
						} else if (/\.lrc$/i.test(name)) {
							lrcs.push({ name: name, path: 'file://' + f.getAbsolutePath() })
						}
					}
				}
			}
			walk(root, 0)
		} catch (e) {
			console.log('全盘扫描失败', e)
		}
		finish()
	} catch (e) {
		finish()
	}
	// #endif
	// #ifndef APP-PLUS
	callback({ audios, lrcs })
	// #endif
}

// H5：选一个文件夹（含子目录）一次性读所有音频 + 同名歌词，返回 songs
export function importAllH5(callback) {
	// #ifdef H5
	const input = document.createElement('input')
	input.type = 'file'
	input.multiple = true
	input.setAttribute('webkitdirectory', '')
	input.setAttribute('directory', '')
	input.style.display = 'none'
	document.body.appendChild(input)
	input.onchange = async e => {
		const files = Array.from((e.target && e.target.files) || [])
		if (input.parentNode) document.body.removeChild(input)
		const lrcMap = {}
		const lrcFiles = files.filter(f => /\.lrc$/i.test(f.name))
		for (let i = 0; i < lrcFiles.length; i++) {
			try {
				lrcMap[baseName(lrcFiles[i].name)] = await lrcFiles[i].text()
			} catch (err) {
				// 单个歌词读失败不影响整体
			}
		}
		const songs = []
		files.forEach(f => {
			if (!AUDIO_RE.test(f.name) || songs.length >= 500) return
			const song = songFromFile(f.name, URL.createObjectURL(f))
			song.session = true
			const key = baseName(f.name)
			if (lrcMap[key]) {
				song.lrc = lrcMap[key]
				uni.setStorageSync('muse_lrc_' + song.id, lrcMap[key])
			}
			songs.push(song)
		})
		callback(songs)
	}
	input.click()
	// #endif
	// #ifndef H5
	callback([])
	// #endif
}
