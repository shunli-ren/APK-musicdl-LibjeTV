<template>
	<view class="page" :style="{ background: bg.color }">
		<!-- 亮度遮罩 -->
		<view class="dim" :style="{ opacity: 1 - setting.brightness, background: '#000000' }"></view>

		<!-- 顶部（点屏幕才出现） -->
		<view class="nav" :class="{ hidden: !uiVisible }" :style="{ background: navBg }">
			<view class="nav-btn" @click.stop="back">
				<text class="nav-ico" :style="{ color: bg.text }">‹</text>
			</view>
			<view class="nav-mid">
				<text class="nav-title" :style="{ color: bg.text }">{{ book.title }}</text>
				<text class="nav-sub" :style="{ color: bg.sub }">{{ curChapter || '正文' }}</text>
			</view>
			<view class="nav-btn wide" @click.stop="toggleShelf">
				<text class="shelf-txt" :style="{ color: inShelf ? '#ff8f6b' : bg.sub }">{{ inShelf ? '已收藏' : '加入书架' }}</text>
			</view>
		</view>

		<!-- 正文：全屏，轻点呼出菜单（分页模式：左 1/3 上一页，右 1/3 下一页） -->
		<view class="body" @click="onBodyTap">
			<scroll-view v-if="vertical" scroll-y class="scroll" :scroll-top="scrollAnchor"
				:scroll-into-view="intoView" :scroll-with-animation="false" :enhanced="true" :style="{ paddingTop: padTop }"
				@scroll="onScroll" @scrolltolower="onLower" @scrolltoupper="onUpper"
				@touchstart="onBodyTouchStart" @touchend="onBodyTouchEnd">
				<text v-if="!chunks.length" class="text" :style="textStyle">正在读取大书，请稍候…</text>
				<body-list :items="winItems" :start="winStart" :style-text="textStyle"></body-list>
			</scroll-view>

			<view v-else class="paged" :style="{ paddingTop: padTop }"
				@touchstart="onPageStart" @touchend="onPageEnd">
				<text class="text" :key="curPage" :class="'anim-' + animKey" :style="textStyle">{{ curPageText || '正在读取大书，请稍候…' }}</text>
				<view class="page-indicator" :style="{ bottom: uiVisible ? '110rpx' : '6rpx' }">
					<text class="pi-txt" :style="{ color: bg.sub }">{{ curPage + 1 }} / {{ totalPages }}</text>
				</view>
			</view>
		</view>

		<!-- 菜单呼出时的上下渐变，避免文字被硬生生压住 -->
		<view class="scrim top" :class="{ on: uiVisible }" :style="{ background: scrimTop }"></view>
		<view class="scrim bottom" :class="{ on: uiVisible }" :style="{ background: scrimBottom }"></view>

		<!-- 底栏（点屏幕才出现） -->
		<view class="bottom-bar" :class="{ hidden: !uiVisible }"
			:style="{ borderTopColor: bg.line, background: navBg }">
			<view class="bb-item" @click.stop="openCatalog">
				<text class="bb-txt" :style="{ color: bg.text }">目录</text>
			</view>
			<view class="bb-item" @click.stop="toggleNight">
				<text class="bb-txt" :style="{ color: bg.text }">{{ setting.bgIndex === 4 ? '日间' : '夜间' }}</text>
			</view>
			<view class="bb-item" @click.stop="onAutoTap" @longpress.stop="openAutoPanel">
				<text class="bb-txt" :style="{ color: autoRunning ? '#ff8f6b' : bg.text }">自动</text>
				<text v-if="autoRunning" class="bb-tag" :style="{ color: '#ff8f6b' }">{{ '×' + speedStr }}</text>
			</view>
			<view class="bb-item" @click.stop="goMusic">
				<text class="bb-txt" :style="{ color: bg.text }">听歌</text>
			</view>
			<view class="bb-item" @click.stop="openSettings">
				<text class="bb-txt" :style="{ color: bg.text }">设置</text>
			</view>
		</view>

		<!-- 自动滚动速度面板（浮在底栏上方，不遮正文） -->
		<view v-if="autoPanel && uiVisible" class="auto-panel" :style="{ background: bg.panel, borderColor: bg.line }">
			<view class="ap-head">
				<text class="ap-title" :style="{ color: bg.text }">自动滚动</text>
				<text class="ap-state" :style="{ color: '#ff8f6b' }">{{ autoRunning ? ('滚动中 ×' + speedStr) : '选速度即开始' }}</text>
				<text class="ap-close" :style="{ color: bg.sub }" @click.stop="autoPanel = false">×</text>
			</view>
			<view class="ap-grid">
				<view v-for="s in autoSpeeds" :key="s" class="ap-chip" :style="chipStyle(s)" @click.stop="setAutoSpeed(s)">
					<text class="ap-chip-txt" :style="{ color: sameSpeed(s) ? '#ffffff' : bg.text }">×{{ s.toFixed(1) }}</text>
				</view>
			</view>
			<view class="ap-foot" @click.stop="toggleAuto">
				<text class="ap-foot-txt" :style="{ color: bg.text }">{{ autoRunning ? '停止滚动' : '开始滚动' }}</text>
			</view>
		</view>

		<!-- 首次进入的提示 -->
		<view v-if="tipVisible" class="tap-tip">
			<text class="tap-tip-txt" :style="{ color: bg.sub }">轻点屏幕，显示目录 / 夜间 / 自动 / 听歌 / 设置</text>
		</view>

		<!-- 目录 -->
		<view v-if="showCatalog" class="mask" @click="showCatalog = false">
			<view class="sheet" :style="{ background: bg.panel }" @click.stop>
				<view class="sheet-head">
					<text class="sheet-title" :style="{ color: bg.text }">目录（{{ chapters.length }}）</text>
					<text class="sheet-close" :style="{ color: bg.sub }" @click="showCatalog = false">×</text>
				</view>
				<scroll-view scroll-y class="cat-body">
					<view v-for="(c, i) in chapters" :key="i" class="cat-item" @click="jumpChapter(i)">
						<text class="cat-txt" :class="{ on: i === chapterIndex }" :style="{ color: bg.text }">{{ c.title }}</text>
					</view>
					<view v-if="!chapters.length" class="cat-item">
						<text class="cat-txt" :style="{ color: bg.sub }">这本书没有识别到章节，可以直接阅读正文</text>
					</view>
				</scroll-view>
			</view>
		</view>

		<!-- 阅读设置（照番茄小说面板） -->
		<view v-if="showSettings" class="mask" @click="showSettings = false">
			<view class="sheet settings" :style="{ background: bg.panel }" @click.stop>
				<!-- 亮度 -->
				<view class="row">
					<text class="row-label" :style="{ color: bg.text }">亮度</text>
					<slider class="brightness" :value="setting.brightness * 100" :min="30" :max="100"
						activeColor="#c8b89a" backgroundColor="rgba(0,0,0,0.16)" block-size="18"
						@changing="onBright" />
					<view class="eye-wrap" @click="toggleEye">
						<text class="eye-txt" :style="{ color: bg.sub }">☾ 护眼{{ setting.eye ? '开' : '关' }}</text>
					</view>
				</view>

				<!-- 字号 -->
				<view class="row">
					<text class="row-label" :style="{ color: bg.text }">字号</text>
					<view class="font-box" :style="{ background: bg.chip }">
						<view class="font-btn" @click="changeFont(-1)"><text class="fb-txt" :style="{ color: bg.text }">A-</text></view>
						<text class="font-val" :style="{ color: bg.text }">{{ setting.fontSize }}</text>
						<view class="font-btn" @click="changeFont(1)"><text class="fb-txt" :style="{ color: bg.text }">A+</text></view>
					</view>
				</view>

				<!-- 背景 -->
				<view class="row">
					<text class="row-label" :style="{ color: bg.text }">背景</text>
					<view class="bg-list">
						<view v-for="(c, i) in bgList" :key="i" class="bg-dot" :class="{ on: setting.bgIndex === i }"
							:style="{ background: c.color }" @click="setBg(i)">
							<view v-if="setting.bgIndex === i" class="bg-ring" :style="{ borderColor: c.ring }"></view>
						</view>
					</view>
				</view>

				<!-- 翻页 -->
				<view class="row">
					<text class="row-label" :style="{ color: bg.text }">翻页</text>
					<view class="seg" :style="{ background: bg.chip }">
						<view v-for="(f, i) in flips" :key="f" class="seg-item" :class="{ on: setting.flip === i }"
							:style="setting.flip === i ? { background: bg.active } : {}" @click="setFlip(i)">
							<text class="seg-txt" :style="{ color: setting.flip === i ? bg.text : bg.sub }">{{ f }}</text>
						</view>
					</view>
				</view>

				<!-- 间距 -->
				<view class="row">
					<text class="row-label" :style="{ color: bg.text }">间距</text>
					<view class="seg" :style="{ background: bg.chip }">
						<view v-for="(s, i) in spacings" :key="s" class="seg-item" :class="{ on: setting.spacing === i }"
							:style="setting.spacing === i ? { background: bg.active } : {}" @click="setSpacing(i)">
							<text class="seg-txt" :style="{ color: setting.spacing === i ? bg.text : bg.sub }">{{ s }}</text>
						</view>
					</view>
				</view>

				<view class="sheet-foot">
					<text class="foot-btn" :style="{ color: bg.sub }" @click="showSettings = false">完成</text>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
	import { getBooks, addBook, updateBook, parseChapters, loadBookContent } from '@/utils/books.js'
	import BodyList from '@/components/body-list/body-list.vue'

	const SET_KEY = 'muse_reader_setting'

	// 分块窗口：每块约 CHUNK 字，首屏挂载起始块 + 下方 POST 块，上滑到顶再补 PRE 块
	// 分块越小，块内"像素↔字符"的线性换算误差越小（块长 400 字约 20 行，误差 ≤ 1 行）
	const CHUNK = 400
	const PRE = 6
	const POST = 10

	const BGS = [
		{ color: '#ffffff', text: '#1f1f1f', sub: '#8a8a8a', panel: '#ffffff', chip: 'rgba(0,0,0,0.05)', active: '#ffffff', line: 'rgba(0,0,0,0.08)', ring: '#c9b28b' },
		{ color: '#f7f0e2', text: '#3a3226', sub: '#9a8f7c', panel: '#fdf8ee', chip: 'rgba(0,0,0,0.06)', active: '#ffffff', line: 'rgba(0,0,0,0.07)', ring: '#c9b28b' },
		{ color: '#e4efdf', text: '#2b3a2c', sub: '#7d8d7c', panel: '#f0f7ec', chip: 'rgba(0,0,0,0.05)', active: '#ffffff', line: 'rgba(0,0,0,0.07)', ring: '#8fae86' },
		{ color: '#e9eef5', text: '#22303f', sub: '#8894a5', panel: '#f4f7fc', chip: 'rgba(0,0,0,0.05)', active: '#ffffff', line: 'rgba(0,0,0,0.07)', ring: '#9cb0c9' },
		{ color: '#17171a', text: '#cfcfd6', sub: '#7a7a85', panel: '#1f1f24', chip: 'rgba(255,255,255,0.08)', active: 'rgba(255,255,255,0.14)', line: 'rgba(255,255,255,0.1)', ring: '#8a8a95' }
	]

	export default {
		components: { BodyList },
		data() {
			return {
				book: { title: '未命名', content: '', id: '', path: '' },
				content: '',
				chapters: [],
				chapterIndex: -1,
				inShelf: false,

				setting: { brightness: 1, fontSize: 17, bgIndex: 1, flip: 3, spacing: 1, eye: false, autoSpeed: 1.5 },

				bgList: BGS.map(b => ({ color: b.color, ring: b.ring })),
				flips: ['仿真', '覆盖', '平移', '上下'],
				spacings: ['小', '适中', '大'],
				// 自动滚动速度档位（倍速）
				autoSpeeds: [1.2, 1.5, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0],
				autoRunning: false,
				autoPanel: false,

				// 滚动锚点：仅在恢复进度 / 跳章节 / 切换翻页方式时设置一次，滚动过程中不再回灌（避免回弹闪动）
				scrollAnchor: 0,
				// scroll-into-view 定位目标段落 id（跳章用）
				intoView: '',
				curPage: 0,
				// 懒分页：不缓存整本文本切片，只记录每页字数、总页数与当前页文本
				per: 0,
				totalPages: 0,
				curPageText: '',
				// 滚动模式：分块窗口（只挂载当前阅读位置附近的文本块，避免整本长文本一次性排版卡死）
				chunks: [],
				// 每块在全文中的起始字符偏移，用于把窗口内滚动换算成全书位置
				chunkOffsets: [],
				winStart: 0,
				winEnd: 0,
				// 窗口内的正文切片（引用只在换窗口时更新，滚动时不换，正文子组件就不会重渲染）
				winItems: [],

				showCatalog: false,
				showSettings: false,

				uiVisible: false,
				tipVisible: false
			}
		},
		computed: {
			padTop() {
				return 'var(--status-bar-height)'
			},
			scrimTop() {
				const c = (this.bg && this.bg.panel) || '#ffffff'
				return 'linear-gradient(180deg, ' + this.hexRgba(c, 0.97) + ' 0%, ' + this.hexRgba(c, 0) + ' 100%)'
			},
			scrimBottom() {
				const c = (this.bg && this.bg.panel) || '#ffffff'
				return 'linear-gradient(0deg, ' + this.hexRgba(c, 0.97) + ' 0%, ' + this.hexRgba(c, 0) + ' 100%)'
			},
			navBg() {
				const c = (this.bg && this.bg.panel) || '#ffffff'
				// 老 WebView（Android 7）不认 #rrggbbaa，必须用 rgba()，否则导航/底栏底色失效、正文透上来
				return this.hexRgba(c, 0.96)
			},
			bg() {
				const base = BGS[this.setting.bgIndex] || BGS[1]
				if (this.setting.eye) {
					return Object.assign({}, base, { color: '#f4e9cf', text: '#3d3526', sub: '#95897a', panel: '#fbf3df' })
				}
				return base
			},
			vertical() {
				return this.setting.flip === 3
			},
			renderCount() {
				return Math.max(0, this.winEnd - this.winStart)
			},
			speedStr() {
				return (Number(this.setting.autoSpeed) || 1.5).toFixed(1)
			},
			animKey() {
				return ['sim', 'cover', 'slide'][this.setting.flip] || 'slide'
			},
			textStyle() {
				const lh = [1.65, 1.9, 2.15][this.setting.spacing]
				return `font-size:${this.setting.fontSize}px;line-height:${lh};color:${this.bg.text};`
			},
			curChapter() {
				return this.chapterIndex > -1 && this.chapters[this.chapterIndex]
					? this.chapters[this.chapterIndex].title
					: ''
			}
		},
		onLoad(options) {
			this.restoreSetting()
			const books = getBooks()
			const id = options && options.id
			let book = books.find(b => b.id === id)
			if (!book) {
				// 没带 id 时默认打开最近一本
				book = books.slice().sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0))[0]
			}
			if (!book) {
				uni.showToast({ title: '书架是空的', icon: 'none' })
				setTimeout(() => uni.navigateBack(), 600)
				return
			}
			this.book = book
			this.inShelf = books.some(b => b.id === book.id)
			uni.setNavigationBarTitle && uni.setNavigationBarTitle({ title: book.title })
			this.loadContent(book)
			this.syncStatusBar()
			// 提示只在第一次进阅读页出现
			if (!uni.getStorageSync('muse_reader_tip')) {
				this.tipVisible = true
				uni.setStorageSync('muse_reader_tip', 1)
				setTimeout(() => { this.tipVisible = false }, 2800)
			}
		},
		onHide() {
			// 切后台/被覆盖前也落一次进度，避免直接杀进程导致回到书首
			this.stopAuto()
			this.autoPanel = false
			this.saveProgress()
			// 离开阅读页，状态栏恢复浅色字（深色页面）
			// #ifdef APP-PLUS
			plus.navigator.setStatusBarStyle('light')
			// #endif
		},
		watch: {
			chunks() { this.syncWinItems() },
			winStart() { this.syncWinItems() },
			winEnd() { this.syncWinItems() }
		},
		methods: {
			// 只在换窗口时重建正文切片，滚动过程中引用不变
			syncWinItems() {
				this.winItems = (this.chunks || []).slice(this.winStart, this.winEnd)
			},
			// #rrggbb + 透明度 -> rgba()，兼容不支持 8 位十六进制颜色的老 WebView
			hexRgba(c, a) {
				const hex = String(c || '#ffffff').replace('#', '')
				if (!/^[0-9a-fA-F]{6}$/.test(hex)) return 'rgba(255,255,255,' + a + ')'
				const r = parseInt(hex.slice(0, 2), 16)
				const g = parseInt(hex.slice(2, 4), 16)
				const b = parseInt(hex.slice(4, 6), 16)
				return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'
			},
			// App 端：浅色书页用深色状态栏文字，夜间用浅色
			syncStatusBar() {
				// #ifdef APP-PLUS
				plus.navigator.setStatusBarStyle(this.setting.bgIndex === 4 ? 'light' : 'dark')
				// #endif
			},
			// 点屏幕：分页模式左右翻页，中间呼出 / 收起菜单；滚动模式整屏切换菜单
			onBodyTap(e) {
				if (this.showCatalog || this.showSettings) return
				const now = Date.now()
				if (now - (this._tapAt || 0) < 220) return
				this._tapAt = now
				if (!this.vertical) {
					const w = (uni.getSystemInfoSync() || {}).windowWidth || 375
					let x = null
					if (e && e.detail && typeof e.detail.x === 'number') x = e.detail.x
					else if (e && e.changedTouches && e.changedTouches[0]) x = e.changedTouches[0].clientX
					if (x !== null && x >= 0) {
						if (x < w * 0.3) {
							this.prevPage()
							this.hideUI()
							return
						}
						if (x > w * 0.7) {
							this.nextPage()
							this.hideUI()
							return
						}
					}
				}
				this.uiVisible = !this.uiVisible
				this.tipVisible = false
				if (!this.uiVisible) this.autoPanel = false
			},
			hideUI() {
				this.uiVisible = false
			},
			back() {
				this.stopAuto()
				this.saveProgress()
				uni.navigateBack()
			},
			goMusic() {
				uni.navigateTo({ url: '/pages/index/index' })
			},
			restoreSetting() {
				const saved = uni.getStorageSync(SET_KEY)
				if (saved) this.setting = Object.assign({}, this.setting, saved)
			},
			saveSetting() {
				uni.setStorageSync(SET_KEY, JSON.parse(JSON.stringify(this.setting)))
			},
			loadContent(book) {
				const apply = (text, chapters) => {
					let raw = String(text || '')
					this.content = raw || '（这个文件是空的，或者读取失败）'
					// 目录偏移必须和当前正文对得上：历史缓存的 offset 基准可能不同（换行/清洗差异），
					// 先抽一个章节验证，对不上就按当前正文重新解析，避免跳章落到偏几千字的位置
					let chs = chapters && chapters.length ? chapters : parseChapters(this.content)
					const probe = chs[chs.length > 1 ? 1 : 0]
					if (probe && String(this.content).substr(probe.offset, probe.title.length) !== probe.title) {
						chs = parseChapters(this.content)
					}
					this.chapters = chs
					this._maxScroll = 0
					this._chLast = 0
					this._lastChapter = -2
					this._charsPerPx = 0
					this._pendingPos = null
					this._rects = null
					if (this.vertical) {
						this.totalPages = 0
						this.curPageText = ''
						this.buildChunks()
						// 进度存全书字符比例，按字符偏移精确还原到上次离开的位置
						const p = book.progress || {}
						const ratio = Math.min(1, Math.max(0, Number(p.ratio) || 0))
						const pos = ratio * this.content.length
						const block = this.blockIndexOfPos(pos)
						this.winStart = Math.max(0, block - PRE)
						this.winEnd = Math.min(this.chunks.length, this.winStart + PRE + POST)
						this.scrollAnchor = 0
						this._scrollTop = 0
						this._ratio = ratio
						// 首帧渲染后按实测排版落到精确位置（量不到时由 onScroll 里的估算兜底）
						this._pendingPos = pos
						this._rectTried = false
						this.remeasureAndSeek(pos, ok => {
							if (ok) this._pendingPos = null
						})
					} else {
						this.chunks = []
						this.chunkOffsets = []
						this.winStart = 0
						this.winEnd = 0
						this.buildPaging()
					}
					// 恢复进度（分页模式）
					if (!this.vertical) {
						const p = book.progress
						this.curPage = Math.min(Number(p && p.page) || 0, Math.max(0, this.totalPages - 1))
						this.refreshCurPageText()
					}
					this.updateChapterIndex()
				}
				// 延迟到页面首帧渲染后再读取，避免读取阻塞 reader 页加载
				setTimeout(() => {
					try {
						loadBookContent(book, res => {
							apply(res.text, res.chapters)
							// 只缓存章节目录，不再把整本正文写回本地存储（防止大文件撑爆存储 / 内存）
							if (!book.content && res.chapters && res.chapters.length) {
								updateBook(book.id, {
									chaptersMeta: res.chapters.slice(0, 8000)
								})
							}
						})
					} catch (e) {
						console.log('[reader] 读取异常', e)
						apply('', [])
					}
				}, 200)
			},
			// 计算每页可容纳字符数
			calcPer() {
				const sys = uni.getSystemInfoSync()
				const w = (sys.windowWidth || 375) - 48
				const h = (sys.windowHeight || 700) - 190
				const lh = [1.65, 1.9, 2.15][this.setting.spacing]
				const charsPerLine = Math.max(8, Math.floor(w / this.setting.fontSize))
				const linesPerPage = Math.max(8, Math.floor(h / (this.setting.fontSize * lh)))
				return charsPerLine * linesPerPage
			},
			// 按换行友好的方式把全文切成块（纯数据，不直接渲染），同时记录每块的起始字符偏移
			// 关键：切块时让每个章节标题正好落在块首，这样"滚到某块顶部"就等于"章节标题顶到顶部"，
			// 跳章不必依赖像素测量，落点天然精确，附带的进度换算也按同一套块边界进行
			buildChunks() {
				const text = String(this.content || '')
				const n = text.length
				const chapStarts = (this.chapters || []).map(c => c.offset).filter(o => o > 0 && o < n)
				let si = 0
				const list = []
				const offsets = []
				let pos = 0
				while (pos < n) {
					let end = Math.min(n, pos + CHUNK)
					if (end < n) {
						const nl = text.lastIndexOf('\n', end)
						if (nl > pos + 50) end = nl + 1
					}
					while (si < chapStarts.length && chapStarts[si] <= pos) si++
					// 下一章标题落在本块内，且离块首还有距离 -> 提前在本章标题处切开
					if (si < chapStarts.length && chapStarts[si] < end && chapStarts[si] - pos > 60) {
						end = chapStarts[si]
					}
					if (end <= pos) end = Math.min(n, pos + CHUNK)
					offsets.push(pos)
					list.push(text.slice(pos, end))
					pos = end
				}
				this.chunkOffsets = offsets
				this.chunks = list
			},
			// 量出窗口内每个分块的真实位置与高度（换算成"窗口内容坐标"，与滚动位置同一坐标系）
			// 有实测排版后，字符位置与滚动像素之间按真实行高换算，不再靠平均值估算
			measureWindow(cb) {
				if (!this.vertical) { if (cb) cb(false); return }
				const q = uni.createSelectorQuery().in(this)
				q.selectAll('.chunk').boundingClientRect()
				q.select('.scroll').boundingClientRect()
				q.exec(res => {
					const chunks = res && res[0]
					const sv = res && res[1]
					if (!chunks || !chunks.length || !sv) { this._rects = null; if (cb) cb(false); return }
					const first = chunks[0].top || 0
					// 容器顶部到第一块顶部的距离 + 当前滚动量 = 第一块在滚动内容里的坐标（含状态栏 padding）
					const pad = (first - (sv.top || 0)) + (this._scrollTop || 0)
					this._rects = {
						start: this.winStart,
						pad: pad,
						list: chunks.map(r => ({ top: (r.top || 0) - first, height: r.height || 0 }))
					}
					if (cb) cb(true)
				})
			},
			// 实测数据是否仍然对应当前窗口
			hasRects() {
				return !!(this._rects && this._rects.start === this.winStart && this._rects.list && this._rects.list.length)
			},
			// 每块的行高（px）与块起始内边距（px），用于把像素换算成"行"
			lineHeightPx() {
				const lh = [1.65, 1.9, 2.15][this.setting.spacing] || 1.9
				return this.setting.fontSize * lh
			},
			chunkPadTopPx() {
				return uni.upx2px ? uni.upx2px(10) : 14
			},
			// 一块文本实际排了几行、每行平均多少字、块内每行占多少像素
			// 用"块自身实测高度 / 行数"作为该块的有效行高，保证块的底部正好对应块末字符
			chunkGeometry(chunkText, height) {
				const h = Math.max(1, (height || 0) - this.chunkPadTopPx())
				const nominal = this.lineHeightPx()
				const lines = Math.max(1, Math.round(h / nominal))
				const chars = String(chunkText || '').length
				return { lines, cpl: chars / lines, lhEff: h / lines }
			},
			// 状态栏高度（px）：滚动到某行时把该行放在状态栏下方，避免顶行被系统栏压住半行
			statusBarPx() {
				try {
					const h = uni.getSystemInfoSync().statusBarHeight
					return Number(h) || 0
				} catch (e) {
					return 0
				}
			},
			// 滚动像素 -> 全书字符偏移（量不到真实排版时返回 null，调用方再走估算兜底）
			posFromScroll(top) {
				if (!this.hasRects()) return null
				const list = this._rects.list
				const y = top - (this._rects.pad || 0) + this.statusBarPx()
				let idx = 0
				for (let i = 0; i < list.length; i++) if (list[i].top <= y) idx = i
				const r = list[idx]
				const chunk = this.chunks[this.winStart + idx] || ''
				const { lines, cpl, lhEff } = this.chunkGeometry(chunk, r.height)
				// 落行首：留 0.05 行的容差吸收 scrollTop 整数化带来的亚像素误差，避免每次往返掉一行
				const li = Math.min(lines, Math.floor(Math.max(0, (y - r.top - this.chunkPadTopPx()) / lhEff) + 0.05))
				return (this.chunkOffsets[this.winStart + idx] || 0) + li * cpl
			},
			// 全书字符偏移 -> 滚动像素
			yForPos(pos) {
				if (!this.hasRects()) return null
				const list = this._rects.list
				// 必须找"包含该位置的那一块"（offset <= pos 且下一块 offset > pos），
				// 不能取"最后一块 offset <= pos"——那样 pos 落在窗口首块时会被误判到窗口末块
				const gIdx = this.blockIndexOfPos(pos)
				const idx = gIdx - this.winStart
				if (idx < 0 || idx >= list.length) return null
				const r = list[idx]
				const chunk = this.chunks[gIdx] || ''
				const base = this.chunkOffsets[gIdx] || 0
				const { cpl, lhEff } = this.chunkGeometry(chunk, r.height)
				// 落到"行首"：整数行。整行取整保证恢复后顶行完整可见，且下次保存仍是同一整数行，往返不漂移
				const li = cpl > 0 ? Math.floor(Math.max(0, (pos - base) / cpl) + 0.05) : 0
				const y = (this._rects.pad || 0) + r.top + this.chunkPadTopPx() + li * lhEff - this.statusBarPx()
				return Math.max(0, y)
			},
			// 重排 / 换窗口后重新量一次，并落到指定字符位置（pos 为空则维持当前像素）
			// 注意：换窗口后 DOM 要等一帧多才重绘完，必须等版本稳定再量，否则会拿旧窗口的测量结果算错位置
			remeasureAndSeek(pos, cb, retry) {
				this._rects = null
				this.$nextTick(() => {
					setTimeout(() => {
						this.measureWindow(ok => {
							const lh = this.lineHeightPx()
							// pad 必须是"容器顶部到第一块顶部"的小距离；负值说明量的还是上一个窗口/旧滚动位置
							const sane = ok && this._rects && this._rects.pad >= 0 && this._rects.pad <= lh * 3 + 80
							if (!sane) {
								if ((retry || 0) < 2) {
									setTimeout(() => this.remeasureAndSeek(pos, cb, (retry || 0) + 1), 180)
								} else if (cb) cb(false)
								return
							}
							if (pos == null) { if (cb) cb(true); return }
							const y = this.yForPos(pos)
							if (y == null) { if (cb) cb(false); return }
							this._scrollTop = y
							this.scrollAnchor = y
							this._ratio = this.globalRatio()
							this.updateChapterIndex()
							if (cb) cb(true)
						})
					}, 60)
				})
			},
			// 当前阅读位置在全文中的字符偏移（跨窗口累计，不是窗口内相对值）
			globalCharPos() {
				const total = this.content.length || 1
				// 优先用实测排版反推，精度到行；量不到时才退回平均字符/像素估算
				const exact = this.posFromScroll(this._scrollTop || 0)
				if (exact != null) return Math.min(total, Math.max(0, exact))
				const base = (this.chunkOffsets && this.chunkOffsets[this.winStart]) || 0
				const inWin = Math.max(0, (this._scrollTop || 0) * (this._charsPerPx || 0))
				return Math.min(total, base + inWin)
			},
			// 全书阅读比例（0~1），进度保存与恢复统一用它
			globalRatio() {
				const total = this.content.length || 1
				return Math.min(1, Math.max(0, this.globalCharPos() / total))
			},
			// 字符偏移 -> 所在分块下标（chunkOffsets 升序，二分查找）
			blockIndexOfPos(pos) {
				const arr = this.chunkOffsets || []
				if (!arr.length) return 0
				let lo = 0, hi = arr.length - 1, idx = 0
				while (lo <= hi) {
					const mid = (lo + hi) >> 1
					if (arr[mid] <= pos) { idx = mid; lo = mid + 1 } else { hi = mid - 1 }
				}
				return idx
			},
			// 滚动到底部：追加下方块
			onLower() {
				if (!this.vertical || this.winEnd >= this.chunks.length) return
				this.winEnd = Math.min(this.chunks.length, this.winEnd + POST)
				// 下方追加不改变当前位置，只需重新量一次，供后续换算
				this.remeasureAndSeek(null)
			},
			// 滚动到顶部：前置上方块，并按实测排版把阅读位置精确回填，避免内容跳顶
			onUpper() {
				if (!this.vertical || this.winStart <= 0) return
				const pos = this.globalCharPos()
				const n = Math.min(PRE, this.winStart)
				this.winStart = this.winStart - n
				this._scrollTop = 0
				this.scrollAnchor = 0
				this.remeasureAndSeek(pos)
			},
			// 懒分页：只算总页数与当前页文本，不缓存整本书的切片数组
			buildPaging() {
				const raw = String(this.content || '')
				this.per = this.calcPer()
				this.totalPages = raw.length ? Math.max(1, Math.ceil(raw.length / this.per)) : 1
				this.curPage = Math.min(this.curPage, this.totalPages - 1)
				this.refreshCurPageText()
			},
			refreshCurPageText() {
				if (this.vertical || !this.per) {
					this.curPageText = ''
					return
				}
				const raw = String(this.content || '')
				const start = this.curPage * this.per
				this.curPageText = raw.slice(start, start + this.per)
			},
			updateChapterIndex() {
				if (!this.chapters.length) {
					this.chapterIndex = -1
					return
				}
				let pos = 0
				if (this.vertical) {
					pos = this.globalCharPos()
				} else {
					pos = this.curPage * Math.max(1, this.per)
				}
				// 章节 offset 升序，二分找最后一个 offset <= pos 的章节
				let lo = 0, hi = this.chapters.length - 1, idx = -1
				while (lo <= hi) {
					const mid = (lo + hi) >> 1
					if (this.chapters[mid].offset <= pos) { idx = mid; lo = mid + 1 } else { hi = mid - 1 }
				}
				// 章节没变化就不写 data，避免滚动过程中触发多余渲染
				if (idx !== this._lastChapter) {
					this._lastChapter = idx
					this.chapterIndex = idx
				}
			},
			// 窗口内字符数：只在窗口变化时算一次（原来每帧都 slice(17块).join().length，旧机上很拖帧）
			winChars() {
				const key = this.winStart + ':' + this.winEnd
				if (this._wcKey !== key) {
					this._wcKey = key
					this._wc = this.chunks.slice(this.winStart, this.winEnd).join('').length
				}
				return this._wc || 0
			},
			viewportH() {
				if (!this._vh) this._vh = (uni.getSystemInfoSync() || {}).windowHeight || 700
				return this._vh
			},
			onScroll(e) {
				const t = e.detail.scrollTop || 0
				// 自动滚动时用户真的往回拉（比上一帧更小）才停；不能拿"目标值"比，
				// 老 WebView 的回调有滞后，拿目标比会被误判成用户拉回而频繁误停
				if (this.autoRunning && this._prevT != null && t < this._prevT - 8) this.stopAuto()
				this._prevT = t
				this._scrollTop = t
				const sh = e.detail.scrollHeight || 0
				if (sh) {
					this._maxScroll = Math.max(0, sh - this.viewportH())
					const winChars = this.winChars()
					if (winChars > 0) this._charsPerPx = winChars / sh
				}
				// 打开书后要落回上次离开的位置：先按实测排版精确定位，量不到再延迟用平均估算兜底
				if (this._pendingPos != null && sh) {
					const pos = this._pendingPos
					const exact = this.hasRects() ? this.yForPos(pos) : null
					if (exact != null) {
						this._pendingPos = null
						this._scrollTop = exact
						this.scrollAnchor = exact
						this._ratio = this.globalRatio()
						this.updateChapterIndex()
						return
					}
					if (!this._rectTried) {
						this._rectTried = true
						setTimeout(() => {
							if (this._pendingPos == null) return
							const y = this.hasRects() ? this.yForPos(this._pendingPos) : null
							this._pendingPos = null
							// 实测可用就精确落位，否则退回平均字符/像素估算（误差约为一段）
							const target = y != null ? y
								: (this._charsPerPx > 0 ? Math.round(Math.max(0, pos - (this.chunkOffsets[this.winStart] || 0)) / this._charsPerPx) : 0)
							this._scrollTop = target
							this.scrollAnchor = target
							this._ratio = this.globalRatio()
							this.updateChapterIndex()
						}, 320)
					}
					return
				}
				const now = Date.now()
				if (now - (this._chLast || 0) >= 200) {
					this._chLast = now
					this._ratio = this.globalRatio()
					this.updateChapterIndex()
				}
			},
			onPageStart(e) {
				const t = e.touches[0]
				if (!t) return
				this._px = t.clientX
			},
			onPageEnd(e) {
				const t = e.changedTouches && e.changedTouches[0]
				if (!t || this._px === undefined) return
				const dx = t.clientX - this._px
				if (Math.abs(dx) < 50) return
				if (dx < 0) this.nextPage()
				else this.prevPage()
				this.hideUI()
			},
			nextPage() {
				if (this.curPage < this.totalPages - 1) {
					this.curPage++
					this.refreshCurPageText()
					this.updateChapterIndex()
					this.saveProgress()
				}
			},
			prevPage() {
				if (this.curPage > 0) {
					this.curPage--
					this.refreshCurPageText()
					this.updateChapterIndex()
					this.saveProgress()
				}
			},
			jumpChapter(i) {
				const c = this.chapters[i]
				if (!c) return
				this.stopAuto()
				if (this.vertical) {
					const total = this.content.length || 1
					// 目录里缓存的 offset 有可能和当前正文错位（换行/清洗差异），跳之前先按标题核一次真身
					let target = c.offset
					const src = String(this.content || '')
					if (c.title && src.substr(target, c.title.length) !== c.title) {
						const near = src.indexOf(c.title, Math.max(0, target - 60000))
						const far = near > -1 ? near : src.indexOf(c.title)
						if (far > -1) target = far
					}
					const block = this.blockIndexOfPos(target)
					// 窗口从目标块前面 PRE 块开始：这样滚到目标块顶部时不会触发"上滑前置"流程，
					// 避免两次异步定位互相打架
					this.winStart = Math.max(0, block - PRE)
					this.winEnd = Math.min(this.chunks.length, this.winStart + PRE + POST)
					this.intoView = ''
					this.scrollAnchor = 0
					this._scrollTop = 0
					this._pendingPos = null
					this._rects = null
					this._ratio = Math.min(1, Math.max(0, target / total))
					setTimeout(() => {
						this.intoView = 'blk-' + block
						// 原生落到块顶后再按实测排版微调到章节首行（块比章节边界长，会有几十行的余地）
						setTimeout(() => this.remeasureAndSeek(target), 700)
					}, 120)
				} else {
					// 找到章节起始所在页
					const per = Math.max(1, this.per)
					const page = Math.floor(c.offset / per)
					this.curPage = Math.min(page, this.totalPages - 1)
					this.refreshCurPageText()
				}
				this.chapterIndex = i
				this.showCatalog = false
			},
			toggleShelf() {
				if (this.inShelf) return
				addBook({
					...this.book,
					title: this.book.title || '未命名书籍',
					content: '',
					size: (this.content || '').length
				})
				this.inShelf = true
				uni.showToast({ title: '已加入书架', icon: 'none' })
			},
			openCatalog() {
				this.stopAuto()
				this.autoPanel = false
				this.showCatalog = true
			},
			openSettings() {
				this.stopAuto()
				this.autoPanel = false
				this.showSettings = true
			},
			// ===================== 自动滚动 =====================
			sameSpeed(s) {
				return Math.abs((Number(this.setting.autoSpeed) || 1.5) - s) < 0.001
			},
			chipStyle(s) {
				return { background: this.sameSpeed(s) ? '#ff8f6b' : this.bg.chip }
			},
			// 点"自动"：没在滚就按当前速度开始并弹出速度面板；正在滚就停
			onAutoTap() {
				if (!this.vertical) {
					uni.showToast({ title: '先把翻页设为「上下」再自动', icon: 'none' })
					return
				}
				if (this.autoRunning) {
					this.stopAuto()
					return
				}
				this.autoPanel = true
				this.startAuto()
			},
			openAutoPanel() {
				if (!this.vertical) {
					uni.showToast({ title: '先把翻页设为「上下」再自动', icon: 'none' })
					return
				}
				this.autoPanel = true
			},
			// 手指明显往上/下拖动就停自动，避免和用户抢滚动
			onBodyTouchStart(e) {
				const t = e.touches && e.touches[0]
				if (t) this._tsY = t.clientY
			},
			onBodyTouchEnd(e) {
				if (!this.autoRunning) return
				const t = e.changedTouches && e.changedTouches[0]
				if (!t || this._tsY == null) return
				if (Math.abs(t.clientY - this._tsY) > 24) this.stopAuto()
			},
			toggleAuto() {
				if (this.autoRunning) this.stopAuto()
				else this.startAuto()
			},
			setAutoSpeed(s) {
				this.setting.autoSpeed = s
				this._pps = null
				this.saveSetting()
				// 改档立即生效；没在滚的话顺手开始，方便马上看到快慢
				if (!this.autoRunning) this.startAuto()
			},
			startAuto() {
				if (!this.vertical) {
					uni.showToast({ title: '自动滚动需先把翻页设为「上下」', icon: 'none' })
					return
				}
				if (!this.chunks.length) {
					uni.showToast({ title: '正文还在加载，稍等', icon: 'none' })
					return
				}
				this.autoRunning = true
				this._pps = null
				this._autoTop = this._scrollTop || 0
				this._autoSeen = this._autoTop
				this._autoAcc = 0
				this._autoStill = 0
				this._autoLoading = false
				this._autoLast = Date.now()
				this._prevT = this._scrollTop || 0
				this._stopLoop()
				// 按帧推进（约 60fps），每帧只挪 1~3px，避免 60ms 一跳一顿的感觉
				const raf = this._raf()
				const loop = () => {
					if (!this.autoRunning) return
					this.autoTick()
					this._autoTimer = raf(loop)
				}
				this._autoTimer = raf(loop)
			},
			_raf() {
				// App 端 webview 有 requestAnimationFrame，没有就退回 16ms 定时器
				if (typeof requestAnimationFrame === 'function') {
					this._autoRaf = true
					return cb => requestAnimationFrame(cb)
				}
				this._autoRaf = false
				return cb => setTimeout(cb, 16)
			},
			_stopLoop() {
				if (this._autoTimer == null) return
				if (this._autoRaf) {
					typeof cancelAnimationFrame === 'function' && cancelAnimationFrame(this._autoTimer)
				} else {
					clearTimeout(this._autoTimer)
				}
				this._autoTimer = null
			},
			stopAuto() {
				this.autoRunning = false
				this._prevT = null
				this._stopLoop()
				this._autoAcc = 0
				this._autoLoading = false
				if (this._scrollTop != null && Math.abs((this.scrollAnchor || 0) - this._scrollTop) > 2) {
					this.scrollAnchor = Math.round(this._scrollTop)
				}
			},
			// 每帧推进一次：速度按"每秒多少行"算，×1 ≈ 1 行/秒，最大 ×3 ≈ 3 行/秒
			// 平滑要点：单帧位移很小（1~4px），帧间隔抖动不让它变成大步跳
			autoTick() {
				if (!this.autoRunning) return
				const now = Date.now()
				// 帧间隔限制在 40ms 内：卡顿帧不再一次性补一大步，宁可慢一点也别跳
				const dt = Math.min(40, Math.max(0, now - (this._autoLast || now)))
				this._autoLast = now
				const actual = this._scrollTop || 0
				// 位置被外部大改（跳章/换窗口）才重新对齐，小幅滞后不纠正，避免回头一窜
				if (Math.abs(actual - (this._autoTop || 0)) > 200) {
					this._autoTop = actual
					this._autoAcc = 0
				}
				// 一段时间没往前动：要么该补下方块，要么已经到底
				if (actual > (this._autoSeen || 0) + 0.5) {
					this._autoSeen = actual
					this._autoStill = 0
				} else {
					this._autoStill = (this._autoStill || 0) + dt
				}
				if (!this._autoLoading && this.winEnd < this.chunks.length && this._maxScroll > 0 && actual > this._maxScroll - 320) {
					// 快到底了，提前把下方块补上，等它排版完再继续
					this._autoLoading = true
					this.onLower()
					setTimeout(() => {
						this._autoLoading = false
						this._autoLast = Date.now()
					}, 600)
				} else if (this._autoStill > 1500 && this.winEnd >= this.chunks.length) {
					this.stopAuto()
					uni.showToast({ title: '已到全书最后', icon: 'none' })
					return
				}
				const pxPerSec = this._pps || (this._pps = this.lineHeightPx() * (Number(this.setting.autoSpeed) || 1.5))
				this._autoAcc = (this._autoAcc || 0) + (dt / 1000) * pxPerSec
				const step = Math.floor(this._autoAcc)
				if (step <= 0) return
				this._autoAcc -= step
				const target = Math.round((this._autoTop || actual) + step)
				this._autoTop = target
				this._scrollTop = target
				this.scrollAnchor = target
			},
			onBright(e) {
				this.setting.brightness = e.detail.value / 100
				this.saveSetting()
			},
			toggleEye() {
				this.setting.eye = !this.setting.eye
				this.saveSetting()
			},			changeFont(d) {
				const v = this.setting.fontSize + d
				const pos = this.vertical ? this.globalCharPos() : 0
				this.setting.fontSize = Math.min(28, Math.max(13, v))
				if (!this.vertical) this.buildPaging()
				else this.remeasureAndSeek(pos)   // 字号变了会重排，按原位置重新落位
				this.saveSetting()
			},
			setBg(i) {
				this.setting.bgIndex = i
				this.saveSetting()
				this.syncStatusBar()
			},
			setFlip(i) {
				// 先按原模式算出全书比例，再切换，避免用窗口内相对值导致位置错乱
				this.stopAuto()
				this.autoPanel = false
				const fromVertical = this.vertical
				const ratio = fromVertical
					? this.globalRatio()
					: (this.totalPages > 1 ? Math.min(1, Math.max(0, this.curPage / (this.totalPages - 1))) : 0)
				this.setting.flip = i
				if (i !== 3) {
					this.chunks = []
					this.chunkOffsets = []
					this.winStart = 0
					this.winEnd = 0
					this._pendingPos = null
					this.buildPaging()
					this.curPage = Math.min(this.totalPages - 1, Math.floor((this.totalPages - 1) * ratio))
					this.refreshCurPageText()
				} else {
					this.buildChunks()
					const pos = ratio * this.content.length
					const block = this.blockIndexOfPos(pos)
					this.winStart = block
					this.winEnd = Math.min(this.chunks.length, block + POST)
					this.scrollAnchor = 0
					this._scrollTop = 0
					this._ratio = ratio
					// 首帧渲染后按实测排版落到精确位置
					this._pendingPos = pos
					this._rectTried = false
					this.remeasureAndSeek(pos, ok => { if (ok) this._pendingPos = null })
				}
				this.saveSetting()
			},
			setSpacing(i) {
				const pos = this.vertical ? this.globalCharPos() : 0
				this.setting.spacing = i
				if (!this.vertical) this.buildPaging()
				else this.remeasureAndSeek(pos)   // 行距变了会重排，按原位置重新落位
				this.saveSetting()
			},
			toggleNight() {
				this.setting.bgIndex = this.setting.bgIndex === 4 ? 1 : 4
				this.saveSetting()
				this.syncStatusBar()
			},
			saveProgress() {
				if (!this.book.id) return
				const patch = {
					lastRead: Date.now(),
					progress: this.vertical
						? { type: 'scroll', ratio: this.globalRatio() }
						: { type: 'page', page: this.curPage }
				}
				updateBook(this.book.id, patch)
			}
		},
		onUnload() {
			this.stopAuto()
			this.saveProgress()
		}
	}
</script>

<style>
	.page {
		height: 100vh;
		overflow: hidden;
		position: relative;
	}

	.dim {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		z-index: 999;
		pointer-events: none;
	}

	.scrim {
		position: absolute;
		left: 0;
		right: 0;
		height: 230rpx;
		z-index: 5;
		opacity: 0;
		transition: opacity .22s ease;
		pointer-events: none;
	}

	.scrim.top {
		top: 0;
	}

	.scrim.bottom {
		bottom: 0;
	}

	.scrim.on {
		opacity: 1;
	}

	.nav {
		position: absolute;		left: 0;
		right: 0;
		top: 0;
		z-index: 6;
		height: calc(var(--status-bar-height) + 96rpx);
		padding: 0 24rpx;
		padding-top: var(--status-bar-height);
		box-sizing: border-box;
		display: flex;
		align-items: center;
		transition: opacity .22s ease, transform .22s ease;
	}

	.bottom-bar,
	.nav {
		will-change: transform, opacity;
	}

	.nav.hidden {
		opacity: 0;
		transform: translateY(-16rpx);
		pointer-events: none;
	}

	.tap-tip {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 150rpx;
		display: flex;
		justify-content: center;
		z-index: 7;
		pointer-events: none;
	}

	.tap-tip-txt {
		font-size: 22rpx;
		padding: 12rpx 26rpx;
		border-radius: 30rpx;
		background: rgba(0, 0, 0, 0.05);
	}

	.nav-btn {
		width: 76rpx;
		height: 64rpx;
		display: flex;
		align-items: center;
	}

	.nav-btn.wide {
		width: auto;
		justify-content: flex-end;
	}

	.nav-ico {
		font-size: 40rpx;
	}

	.nav-mid {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.nav-title {
		font-size: 28rpx;
		font-weight: 600;
		max-width: 420rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.nav-sub {
		font-size: 20rpx;
		margin-top: 2rpx;
	}

	.shelf-txt {
		font-size: 22rpx;
	}

	.body {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		bottom: 0;
		display: flex;
		z-index: 0;
	}

	.scroll {
		width: 100%;
		height: 100%;
		padding: 0 24rpx;
		box-sizing: border-box;
	}

	.chunk {
		padding: 0;
	}

	.text {
		display: block;
		padding: 10rpx 0 0;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		word-break: normal;
	}

	.pad-bottom {
		height: 10rpx;
	}

	.paged {
		position: relative;
		flex: 1;
		padding: 0 24rpx;
		overflow: hidden;
	}

	.anim-slide {
		animation: slideIn 0.26s ease;
	}

	.anim-cover {
		animation: fadeIn 0.22s ease;
	}

	.anim-sim {
		animation: simIn 0.32s ease;
	}

	@keyframes slideIn {
		from { transform: translateX(6%); opacity: 0.6; }
		to { transform: translateX(0); opacity: 1; }
	}

	@keyframes fadeIn {
		from { opacity: 0.25; }
		to { opacity: 1; }
	}

	@keyframes simIn {
		from { transform: translateX(10%) rotate(0.6deg); opacity: 0.5; }
		to { transform: translateX(0) rotate(0); opacity: 1; }
	}

	.page-indicator {
		position: absolute;
		right: 24rpx;
		bottom: 6rpx;
		transition: bottom .22s ease;
	}

	.pi-txt {
		font-size: 18rpx;
	}

	.bottom-bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 6;
		height: 96rpx;
		display: flex;
		align-items: center;
		border-top: 1rpx solid transparent;
		transition: opacity .22s ease, transform .22s ease;
	}

	.bottom-bar.hidden {
		opacity: 0;
		transform: translateY(16rpx);
		pointer-events: none;
	}

	.bb-item {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.bb-txt {
		font-size: 24rpx;
	}

	.bb-tag {
		font-size: 18rpx;
		margin-left: 6rpx;
	}

	/* 自动滚动速度面板 */
	.auto-panel {
		position: absolute;
		left: 24rpx;
		right: 24rpx;
		bottom: 104rpx;
		z-index: 7;
		border-radius: 20rpx;
		border: 1rpx solid transparent;
		padding: 16rpx 20rpx 14rpx;
		box-shadow: 0 8rpx 28rpx rgba(0, 0, 0, 0.16);
	}

	.ap-head {
		display: flex;
		align-items: center;
		padding-bottom: 12rpx;
	}

	.ap-title {
		font-size: 24rpx;
		font-weight: 700;
	}

	.ap-state {
		flex: 1;
		font-size: 20rpx;
		margin-left: 12rpx;
	}

	.ap-close {
		font-size: 30rpx;
		padding: 0 6rpx;
	}

	.ap-grid {
		display: flex;
		flex-wrap: wrap;
	}

	.ap-chip {
		width: 23%;
		margin: 0 1% 10rpx;
		height: 56rpx;
		border-radius: 28rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.ap-chip-txt {
		font-size: 21rpx;
	}

	.ap-foot {
		padding-top: 6rpx;
		display: flex;
		justify-content: center;
	}

	.ap-foot-txt {
		font-size: 22rpx;
	}

	/* 弹层 */
	.mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.4);
		z-index: 50;
		display: flex;
		align-items: flex-end;
	}

	.sheet {
		width: 100%;
		max-height: 66vh;
		border-radius: 24rpx 24rpx 0 0;
		padding: 20rpx 0 24rpx;
		display: flex;
		flex-direction: column;
	}

	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 34rpx 12rpx;
	}

	.sheet-title {
		font-size: 26rpx;
		font-weight: 700;
	}

	.sheet-close {
		font-size: 32rpx;
		padding: 0 10rpx;
	}

	.cat-body {
		height: 46vh;
	}

	.cat-item {
		padding: 18rpx 34rpx;
	}

	.cat-txt {
		font-size: 24rpx;
	}

	.cat-txt.on {
		font-weight: 700;
	}

	.settings {
		padding: 28rpx 0 20rpx;
	}

	.row {
		display: flex;
		align-items: center;
		padding: 16rpx 34rpx;
	}

	.row-label {
		width: 90rpx;
		font-size: 24rpx;
	}

	.brightness {
		flex: 1;
		margin: 0 10rpx;
	}

	.eye-wrap {
		width: 150rpx;
		display: flex;
		justify-content: flex-end;
	}

	.eye-txt {
		font-size: 22rpx;
	}

	.font-box {
		flex: 1;
		height: 72rpx;
		border-radius: 36rpx;
		display: flex;
		align-items: center;
	}

	.font-btn {
		width: 160rpx;
		height: 72rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.fb-txt {
		font-size: 26rpx;
	}

	.font-val {
		flex: 1;
		text-align: center;
		font-size: 26rpx;
	}

	.bg-list {
		flex: 1;
		display: flex;
		justify-content: space-between;
	}

	.bg-dot {
		width: 76rpx;
		height: 76rpx;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.bg-ring {
		width: 60rpx;
		height: 60rpx;
		border-radius: 50%;
		border: 3rpx solid #c9b28b;
	}

	.seg {
		flex: 1;
		height: 72rpx;
		border-radius: 36rpx;
		display: flex;
		align-items: center;
	}

	.seg-item {
		flex: 1;
		height: 64rpx;
		border-radius: 32rpx;
		margin: 0 4rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.seg-txt {
		font-size: 24rpx;
	}

	.sheet-foot {
		padding: 18rpx 34rpx 0;
		display: flex;
		justify-content: center;
	}

	.foot-btn {
		font-size: 24rpx;
	}
</style>




