<template>
	<view class="page">
		<view class="status-bar" :style="{ height: sbHeight + 'px' }"></view>

		<!-- 三屏指示：音乐 / 看书 / 影视 -->
		<!-- 顶部离系统状态栏很近，点击有时被系统的下拉手势区吃掉，所以 touch 自己兜一层 -->
		<view v-if="!msOverlay" class="tabbar">
			<view class="tab-hit" @click="switchTab(0)" @touchstart="tapDown(0, $event)" @touchmove="tapMove($event)" @touchend="tapUp()"><view class="tab-dot" :class="{ on: tab === 0 }"></view></view>
			<view class="tab-hit" @click="switchTab(1)" @touchstart="tapDown(1, $event)" @touchmove="tapMove($event)" @touchend="tapUp()"><view class="tab-dot" :class="{ on: tab === 1 }"></view></view>
			<view class="tab-hit" @click="switchTab(2)" @touchstart="tapDown(2, $event)" @touchmove="tapMove($event)" @touchend="tapUp()"><view class="tab-dot" :class="{ on: tab === 2 }"></view></view>
			<text class="tab-hint" @click="switchTab(tab === 2 ? 0 : tab + 1)" @touchstart="tapDown(tab === 2 ? 0 : tab + 1, $event)" @touchmove="tapMove($event)" @touchend="tapUp()">{{ tabHint }}</text>
		</view>

		<view class="swiper-wrap">
			<swiper class="swiper" :current="tab" :duration="280" @change="onSwiperChange">
				<!-- 第一屏：音乐站（思路参考 CharlesPikachu/MusicSquare 的 Web 播放器版） -->
				<swiper-item>
					<music-square v-if="tab === 0" ref="ms" @mine="goMine" @lyrics="msLyrics = $event" @add="msSheetTrack = $event" />
				</swiper-item>

				<!-- 第二屏：看书（书架） -->
				<swiper-item>
					<view v-if="tab === 1" class="pane book-pane">
						<view class="book-head">
							<view class="book-head-l">
								<text class="book-title">我的书架</text>
								<text class="book-sub">{{ books.length }} 本 · 点书直接读，长按可删除</text>
							</view>
							<view class="book-acts">
								<text class="book-act" @click="scanBooks">全盘扫描</text>
								<text class="book-act primary" @click="importBooks">＋ 导入</text>
							</view>
						</view>

						<!-- 书源搜索 -->
						<view class="bsearch">
							<view class="bs-box">
								<view class="bs-ico">
									<view class="s-circle"></view>
									<view class="s-line"></view>
								</view>
								<input class="bs-input" v-model="bookKw" placeholder="搜书名 / 作者 / 笔名"
									placeholder-class="ph" confirm-type="search" @confirm="doBookSearch" />
								<text v-if="bookKw" class="bs-clear" @click="clearBookKw">×</text>
							</view>
							<view class="bs-btn" @click="doBookSearch">
								<text class="bs-btn-txt">{{ bookSearching ? '搜索中' : '搜书' }}</text>
							</view>
						</view>

						<!-- 书源搜索结果（有结果时顶掉书架列表） -->
						<scroll-view v-if="bookResults.length || bookSearching || bookFindErr" scroll-y class="bs-scroll">
							<view class="bs-head">
								<text class="bs-title">书源 · {{ srcName }}</text>
								<view class="bs-head-right">
									<text class="bs-count">{{ bookSearching ? '搜索中…' : (bookResults.length + ' 本') }}</text>
									<text class="bs-close" @click="closeBookSearch">收起</text>
								</view>
							</view>
							<view v-if="bookFindErr" class="bs-err">
								<text class="bs-err-txt">{{ bookFindErr }}</text>
							</view>
							<view v-for="(r, i) in bookResults" :key="r.key + '_' + i" class="bs-row">
								<view class="bs-cover">
									<text class="bs-cover-txt">{{ r.title.slice(0, 1) }}</text>
								</view>
								<view class="bs-info">
									<text class="bs-name">{{ r.title }}</text>
									<text class="bs-meta">{{ r.author }} · {{ r.status || '连载' }}</text>
									<text class="bs-last">{{ r.lastChapter }}</text>
								</view>
								<view class="bs-add" :class="{ done: isAdded(r) }" @click="addFromSource(r, i)">
									<text class="bs-add-txt">{{ addedTip(r, i) }}</text>
								</view>
							</view>
							<view class="bottom-space big"></view>
						</scroll-view>

						<scroll-view v-else scroll-y class="book-scroll">
							<view v-if="books.length === 0" class="book-empty" @click="scanBooks">
								<view class="be-ico">＋</view>
								<text class="be-title">书架是空的</text>
								<text class="be-sub">点这里「全盘扫描」：手机扫整个存储、电脑选一个文件夹，里面的 .txt / .md 会一次全部加进书架</text>
							</view>

							<view v-else class="book-grid">
								<view v-for="b in books" :key="b.id" class="book-card" @click="openBook(b)"
									@longpress="delBook(b)">
									<view class="bc-cover">
										<text class="bc-ph">{{ b.title.slice(0, 1) }}</text>
									</view>
									<text class="bc-title">{{ b.title }}</text>
									<text class="bc-sub">{{ progressText(b) }}</text>
								</view>
							</view>

							<view class="bottom-space big"></view>
						</scroll-view>
					</view>
				</swiper-item>

				<!-- 第三屏：影视（LibreTV 搬进来的点播 + 直播） -->
				<swiper-item>
				<view v-if="tab === 2" class="pane tv-pane">
					<view class="tv-head">
						<view class="tv-brand">
							<text class="tv-logo">MUSE TV</text>
							<text class="tv-sub">多源聚合点播 · 中文直播</text>
						</view>
						<text class="tv-all" @click="openTvAll">全部影视 ›</text>
					</view>

					<view class="tv-search">
						<view class="s-icon">
							<view class="s-circle"></view>
							<view class="s-line"></view>
						</view>
						<input class="tv-ipt" v-model="tvKw" placeholder="搜片名，如 甄嬛传 / 三体"
							placeholder-class="ph" confirm-type="search" @confirm="tvGoSearch" />
						<view class="tv-go" @click="tvGoSearch">
							<text class="tv-go-txt">搜索</text>
						</view>
					</view>

					<view class="tv-short">
						<view class="tv-sc" @click="openTvLive">
							<text class="tv-sc-ico">◉</text>
							<text class="tv-sc-txt">直播</text>
						</view>
						<view class="tv-sc" @click="openTvHistory">
							<text class="tv-sc-ico">↺</text>
							<text class="tv-sc-txt">观看历史</text>
						</view>
						<view class="tv-sc" @click="openTvFav">
							<text class="tv-sc-ico">★</text>
							<text class="tv-sc-txt">收藏</text>
						</view>
						<view class="tv-sc" @click="openTvSettings">
							<text class="tv-sc-ico">⚙</text>
							<text class="tv-sc-txt">片源</text>
						</view>
					</view>

					<view class="tv-sect-row">
						<text class="tv-sect">最新更新</text>
						<text class="tv-src">{{ tvSrcN }} 个片源 · {{ tvLoading ? '加载中' : (tvItems.length + ' 部') }}</text>
					</view>

					<scroll-view scroll-y class="tv-scroll">
						<view v-if="tvErr" class="tv-err">
							<text class="tv-err-txt">{{ tvErr }}</text>
						</view>
						<view class="tv-grid">
							<view v-for="(it, i) in tvItems" :key="i" class="tv-card" @click="openTvDetail(it)">
								<view class="tv-cover">
									<text class="tv-cover-txt">{{ (it.name || '?').slice(0, 1) }}</text>
									<image v-if="it.pic" class="tv-cover-img" :src="it.pic" mode="aspectFill" @error="tvPicFail(i)"></image>
								</view>
								<text class="tv-nm">{{ it.name }}</text>
								<text class="tv-rm">{{ it.remarks || it.type || ' ' }}</text>
							</view>
						</view>
						<view v-if="!tvLoading && !tvItems.length && !tvErr" class="tv-empty">
							<text class="tv-empty-txt">还没取到片单，点「全部影视」进去看看</text>
						</view>
						<view class="bottom-space tv-space"></view>
					</scroll-view>
				</view>
				</swiper-item>
			</swiper>
			<!-- 歌词播放页 / 加入歌单弹层：盖住整个页面（含顶部圆点） -->
			<ms-lyrics v-if="msLyrics" :top="sbHeight" @close="msCloseLyrics" @queue="msQueue" @add="msSheetTrack = $event" />
			<ms-sheet v-if="msSheetTrack" :track="msSheetTrack" @close="msSheetTrack = null" @added="msPlAdded" />
		</view>
	</view>
</template>

<script>
	import MusicSquare from '@/components/music-square/music-square.vue'
	import MsLyrics from '@/components/music-square/ms-lyrics.vue'
	import MsSheet from '@/components/music-square/ms-sheet.vue'
	import {
		getBooks, addBook, removeBook, updateBook, bookFromFile,
		scanDeviceBooks, importBooksH5, baseTitle, isJunkBook
	} from '@/utils/books.js'
	import { getBookSrc, searchBooks as srcSearch, downloadFullBook, removeNovelFile, novelFileExists } from '@/utils/bookSource.js'
	import { initPlayer } from '@/store/player.js'
	import { latestAll } from '@/utils/tv/api.js'
	import { enabledSources } from '@/utils/tv/sources.js'
	import { computed, ref, watch } from 'vue'

	export default {
		components: { MusicSquare, MsLyrics, MsSheet },
		setup() {
			const tab = ref(0)
			const msLyrics = ref(false)
			const msSheetTrack = ref(null)
			const msOverlay = computed(() => msLyrics.value || !!msSheetTrack.value)
			// 顶部留白：网页已经在状态栏下面时不再留（有的机型 --status-bar-height 会重复算一次）
			let sbH = 0
			try {
				const si = uni.getSystemInfoSync()
				sbH = (si.windowTop && si.windowTop > 0) ? 0 : (si.statusBarHeight || 0)
			} catch (e) {}
			const sbHeight = ref(sbH)
			const books = ref(getBooks())
			// 书源搜索
			const bookKw = ref(uni.getStorageSync('muse_book_kw') || '')
			const bookResults = ref([])
			const bookSearching = ref(false)
			const bookFindErr = ref('')
			const srcName = ref(getBookSrc().name)
			const addBusy = ref({})
			const cancelFlags = ref({})

			async function doBookSearch() {
				const k = String(bookKw.value || '').trim()
				if (!k) {
					uni.showToast({ title: '先输个书名或作者', icon: 'none' })
					return
				}
				if (bookSearching.value) return
				bookSearching.value = true
				bookFindErr.value = ''
				bookResults.value = []
				srcName.value = getBookSrc().name
				try {
					uni.hideKeyboard()
				} catch (e) {}
				uni.setStorageSync('muse_book_kw', k)
				try {
					const r = await srcSearch(k)
					bookResults.value = r.list || []
					bookFindErr.value = r.error || ''
				} catch (e) {
					bookFindErr.value = '搜索出错：' + (e && e.message ? e.message : e)
				} finally {
					bookSearching.value = false
				}
			}

			function clearBookKw() {
				bookKw.value = ''
				bookResults.value = []
				bookFindErr.value = ''
				uni.removeStorageSync('muse_book_kw')
			}

			function closeBookSearch() {
				bookResults.value = []
				bookFindErr.value = ''
			}

			function isAdded(r) {
				return books.value.some(b => (b.srcUrl ? b.srcUrl === r.url : b.title === r.title))
			}

			function addedTip(r, i) {
				if (isAdded(r)) return '已加入'
				const st = addBusy.value[r.key + '_' + i]
				if (!st) return '加入'
				if (!st.total) return '解析中'
				if (st.done >= st.total) return '收尾中'
				const pct = Math.round((st.done / st.total) * 100) + '%'
				if (!st.t0 || !st.done) return pct
				const sec = (Date.now() - st.t0) / 1000
				if (sec < 6) return pct
				const rest = Math.round(((st.total - st.done) * sec) / st.done)
				return pct + ' · ' + (rest >= 60 ? Math.ceil(rest / 60) + '分' : rest + '秒')
			}

			async function addFromSource(r, i) {
				const k = r.key + '_' + i
				if (isAdded(r)) {
					uni.showToast({ title: '这本书已经在书架里了', icon: 'none' })
					return
				}
				if (addBusy.value[k]) {
					// 正在下载：再点一下就是取消
					uni.showModal({
						title: '停止下载',
						content: '《' + r.title + '》还在下载，要停下吗？已下好的部分会一起删掉。',
						confirmText: '停止',
						success: res => {
							if (res.confirm) cancelFlags.value[k] = true
						}
					})
					return
				}
				addBusy.value[k] = { done: 0, total: 0, t0: Date.now() }
				addBusy.value = Object.assign({}, addBusy.value)
				uni.showToast({ title: '开始下载整本，再点按钮可停', icon: 'none' })
				let lastTick = 0
				try {
					const res = await downloadFullBook(
						r,
						(done, total) => {
							// 节流刷新，避免上千章触发上千次重渲染
							const now = Date.now()
							if (done < total && now - lastTick < 800) return
							lastTick = now
							addBusy.value[k] = { done, total, t0: addBusy.value[k].t0 || Date.now() }
							addBusy.value = Object.assign({}, addBusy.value)
						},
						() => !!cancelFlags.value[k]
					)
					if (res && res.canceled) {
						uni.showToast({ title: '已停止下载，没有写进书架', icon: 'none' })
						return
					}
					const book = {
						id: 'bk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
						title: r.title,
						author: r.author,
						cover: '',
						path: res.path,
						content: '',
						format: 'text',
						size: 0,
						progress: {},
						addedAt: Date.now(),
						lastRead: 0,
						chapters: res.total,
						srcUrl: r.url,
						fromSource: srcName.value
					}
					// 书架里有同名但地址不同的网络书：先清掉旧的再进，避免 addBook 覆盖后留下孤儿文件
					const dup = books.value.find(b => b.title === r.title && b.fromSource && b.srcUrl && b.srcUrl !== r.url)
					if (dup) {
						removeNovelFile(dup.path)
						removeBook(dup.id)
					}
					addBook(book)
					books.value = getBooks()
					uni.showToast({
						title: res.failed
							? '全本 ' + res.total + ' 章已入架，' + res.failed + ' 章没抓到'
							: '全本 ' + res.total + ' 章已进书架',
						icon: 'none',
						duration: 2500
					})
				} catch (e) {
					uni.showToast({ title: (e && e.message) || '下载失败，换本书或稍后再试', icon: 'none' })
				} finally {
					delete addBusy.value[k]
					delete cancelFlags.value[k]
					addBusy.value = Object.assign({}, addBusy.value)
				}
			}

			initPlayer()

			const tabHint = computed(() => {
				if (tab.value === 0) return '左滑看书 ›'
				if (tab.value === 1) return '左滑看影视 ›'
				return '‹ 点顶部圆点切屏'
			})

			// ---- 第三屏：影视（LibreTV 搬进来） ----
			const tvKw = ref('')
			const tvItems = ref([])
			const tvLoading = ref(false)
			const tvErr = ref('')
			const tvSrcN = ref(0)
			const tvLoaded = ref(false)

			function tvDedupe(list) {
				const seen = {}
				const out = []
				list.forEach((x) => {
					const k = (x.name || '') + '|' + (x.year || '')
					if (!seen[k]) {
						seen[k] = 1
						out.push(x)
					}
				})
				return out
			}

			async function tvLoadLatest() {
				const s = enabledSources()
				tvSrcN.value = s.length
				if (!s.length) {
					tvErr.value = '还没有启用片源，点「片源」启用一个'
					return
				}
				tvLoading.value = true
				tvErr.value = ''
				try {
					const list = await latestAll(s)
					tvItems.value = tvDedupe(list).slice(0, 12)
					if (!tvItems.value.length) tvErr.value = '片单没取到，网络或源站的问题，进去再试一次'
				} catch (e) {
					tvErr.value = '片单没取到：' + ((e && e.message) || '网络错误')
				} finally {
					tvLoading.value = false
					tvLoaded.value = true
				}
			}

			function ensureTv() {
				if (!tvLoaded.value && !tvLoading.value) tvLoadLatest()
			}

			function tvPicFail(i) {
				const it = tvItems.value[i]
				if (!it || !it.pic) return
				// 先换 http 再试一次（部分图床 https 链老机器握手不过），还不行才退回首字封面
				if (/^https:\/\//i.test(it.pic)) {
					it.pic = it.pic.replace(/^https:\/\//i, 'http://')
				} else {
					it.pic = ''
				}
			}

			function tvGoSearch() {
				const k = String(tvKw.value || '').trim()
				uni.navigateTo({ url: '/pages/tv/index' + (k ? ('?wd=' + encodeURIComponent(k)) : '') })
			}
			function openTvAll() {
				uni.navigateTo({ url: '/pages/tv/index' })
			}
			function openTvLive() {
				uni.navigateTo({ url: '/pages/tv/live' })
			}
			function openTvHistory() {
				uni.navigateTo({ url: '/pages/tv/history' })
			}
			function openTvFav() {
				uni.navigateTo({ url: '/pages/tv/fav' })
			}
			function openTvSettings() {
				uni.navigateTo({ url: '/pages/tv/settings' })
			}
			function openTvDetail(it) {
				const q = 'id=' + encodeURIComponent(it.id) +
					'&src=' + encodeURIComponent(it.sourceUrl || '') +
					'&sn=' + encodeURIComponent(it.sourceName || '') +
					'&nm=' + encodeURIComponent(it.name || '') +
					'&pic=' + encodeURIComponent(it.pic || '')
				uni.navigateTo({ url: '/pages/tv/detail?' + q })
			}

			watch(tab, (v) => {
				if (v === 2) ensureTv()
			})

			return {
				tab,
				books,
				// 书源搜索
				bookKw, bookResults, bookSearching, bookFindErr, srcName,
				doBookSearch, clearBookKw, closeBookSearch, isAdded, addedTip, addFromSource,

				tabHint, msOverlay, msLyrics, msSheetTrack,

				// ---- 第三屏：影视 ----
				tvKw, tvItems, tvLoading, tvErr, tvSrcN,
				tvGoSearch, openTvAll, openTvLive, openTvHistory, openTvFav, openTvSettings, openTvDetail, tvPicFail
			}
		},
		onShow() {
			this.books = getBooks()
			// 从「我的」页回来时刷新第一屏歌单（本地音乐可能刚加进来）
			if (this.$refs.ms && this.$refs.ms.reloadPlaylists) this.$refs.ms.reloadPlaylists()
		},
		// 返回键：先收起播放页 / 弹层，再回第一屏，都没有才退出
		onBackPress() {
			if (this.msSheetTrack) { this.msSheetTrack = null; return true }
				if (this.msLyrics) { this.msLyrics = false; return true }
			if (this.tab !== 0) { this.tab = 0; return true }
			return false
		},
		methods: {
			msCloseLyrics() { this.msLyrics = false; if (this.$refs.ms) this.$refs.ms.closeLyrics() },
			msQueue() { this.msLyrics = false; this.$nextTick(() => this.$refs.ms.openQueue()) },
			msPlAdded() { if (this.$refs.ms) this.$refs.ms.reloadPlaylists() },
			tapDown(i, e) {
				const t = (e.touches && e.touches[0]) || {}
				this._tap = { i, x: t.clientX || 0, y: t.clientY || 0, t: Date.now() }
			},
			tapMove(e) {
				const d = this._tap
				if (!d) return
				const t = (e.touches && e.touches[0]) || {}
				if (Math.abs((t.clientX || 0) - d.x) > 16 || Math.abs((t.clientY || 0) - d.y) > 16) this._tap = null
			},
			tapUp() {
				const d = this._tap
				this._tap = null
				if (!d || Date.now() - d.t > 700) return
				this.switchTab(d.i)
			},
			// ---- 三屏切换：点圆点或左右滑都停在对应那一屏 ----
			onSwiperChange(e) {
				this.tab = e.detail.current
			},
			switchTab(i) {
				this.tab = i
			},


			// ---- 书架 ----
			progressText(b) {
				const p = b.progress || {}
				if (p.ratio > 0.001) return '已读 ' + Math.round(p.ratio * 100) + '%'
				if (p.page > 0) return '读至第 ' + (p.page + 1) + ' 页'
				if (p.scrollTop > 0) return '继续阅读'
				return b.lastRead ? '已读' : '未读'
			},
			openBook(b) {
				// 网络书正文是本地 txt，文件被清掉就提示重下，别进空白阅读页
				if (b.path && novelFileExists(b.path) === false) {
					uni.showModal({
						title: '正文文件丢了',
						content: '《' + b.title + '》的本地正文文件已被清理，把它移出书架后重新搜索下载即可。',
						showCancel: false
					})
					return
				}
				updateBook(b.id, { lastRead: Date.now() })
				uni.navigateTo({ url: '/pages/reader/reader?id=' + b.id })
			},
			delBook(b) {
				const isNet = !!b.fromSource
				uni.showModal({
					title: '移出书架',
					content: isNet
						? '确定把《' + b.title + '》移出书架吗？已下载的正文文件（' + (b.chapters || 0) + ' 章）也一起删掉。'
						: '确定把《' + b.title + '》移出书架吗？（不会删除手机里的原文件）',
					confirmText: '移出',
					success: res => {
						if (!res.confirm) return
						if (isNet) removeNovelFile(b.path)
						removeBook(b.id)
						this.books = getBooks()
					}
				})
			},
			// 全盘扫描：手机扫存储，电脑选文件夹
			scanBooks() {
				// #ifdef APP-PLUS
				uni.showLoading({ title: '正在扫描，请稍等…', mask: true })
				let ticking = false
				scanDeviceBooks((files, stats) => {
					uni.hideLoading()
					const cut = (stats && stats.skipped) || 0
					if (!files.length) {
						uni.showModal({
							title: '没扫到书籍',
							content: cut
								? `扫到 ${cut} 个 txt / md，但都不像小说正文，已全部跳过。如果确实有书没进来，把文件放到 Books 或 Download 目录再扫一次。`
								: '可能没有授予「所有文件访问」权限，或存储里没有 .txt / .md 文件。请到系统设置里给本应用开启「所有文件访问」后再扫一次。',
							showCancel: false
						})
						return
					}
					let added = 0
					files.forEach(f => {
						const list = getBooks()
						const exist = list.find(b => b.path === f.path || b.title === baseTitle(f.name))
						if (!exist) {
							addBook(bookFromFile(f.name, f.path))
							added++
						}
					})
					this.books = getBooks()
					const showDone = () => uni.showModal({
						title: '扫描完成',
						content: `扫到 ${files.length} 本书，新增 ${added} 本，现在书架共 ${this.books.length} 本。` + (cut ? `\n另外跳过 ${cut} 个不是小说的文本文件（说明、日志、配置之类）。` : ''),
						showCancel: false,
						confirmText: '好'
					})
					// 以前扫进来的说明文件 / 缓存残留还留在书架上，顺手问一句要不要清掉（不动原文件）
					const junks = this.books.filter(b => b.path && b.path.indexOf('file://') === 0 && isJunkBook(b))
					if (!junks.length) {
						showDone()
						return
					}
					const names = junks.slice(0, 3).map(b => b.title).join('、')
					uni.showModal({
						title: '还有不是书的条目',
						content: `书架里有 ${junks.length} 个明显不是书的条目：${names}${junks.length > 3 ? ' 等' : ''}。要一起移出书架吗？（不会删除手机里的文件）`,
						confirmText: '移出',
						cancelText: '保留',
						success: r => {
							if (r.confirm) {
								junks.forEach(b => removeBook(b.id))
								this.books = getBooks()
							}
							showDone()
						}
					})
				}, (count, hits) => {
					if (ticking) return
					ticking = true
					setTimeout(() => {
						ticking = false
					}, 800)
					uni.showLoading({ title: `已看 ${count} 个文件 / ${hits} 本`, mask: true })
				})
				// #endif
				// #ifndef APP-PLUS
				importBooksH5(list => {
					if (!list || !list.length) {
						uni.showToast({ title: '这个文件夹里没有 txt / md', icon: 'none' })
						return
					}
					let added = 0
					list.forEach(b => {
						const exist = getBooks().find(x => x.title === b.title)
						if (!exist) {
							addBook(b)
							added++
						}
					})
					this.books = getBooks()
					uni.showToast({ title: `读取 ${list.length} 本，新增 ${added} 本`, icon: 'none', duration: 2600 })
				}, 'dir')
				// #endif
			},
			importBooks() {
				// #ifdef APP-PLUS
				this.scanBooks()
				// #endif
				// #ifndef APP-PLUS
				importBooksH5(list => {
					if (!list || !list.length) {
						uni.showToast({ title: '没有选中 txt / md', icon: 'none' })
						return
					}
					let added = 0
					list.forEach(b => {
						const exist = getBooks().find(x => x.title === b.title)
						if (!exist) {
							addBook(b)
							added++
						}
					})
					this.books = getBooks()
					uni.showToast({ title: `已添加 ${added} 本`, icon: 'none', duration: 2600 })
				}, 'files')
				// #endif
			},

			navTo(url, failText) {
				const now = Date.now()
				if (now - (this.navLockAt || 0) < 700) return
				this.navLockAt = now
				uni.navigateTo({
					url,
					// 老机型（Android 7 / MIUI）上页面切换动画经常「动画结束回调不触发」，
					// 新页面 webview 已经加载完但一直不显示，表现为整屏黑/白卡住。
					// 直接关掉转场动画，新页面立刻铺上来。
					animationType: 'none',
					animationDuration: 0,
					fail: e => {
						this.navLockAt = 0
						const msg = (e && e.errMsg) || ''
						if (/locked|navigating|in progress/i.test(msg)) return
						uni.showToast({ title: (failText || '跳转失败') + '：' + msg, icon: 'none' })
					}
				})
			},
			goMine() {
				this.navTo('/pages/mine/mine', '进我的页失败')
			},
		}
	}
</script>

<style>
	.page {
		max-width: 750px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		height: 100vh;
		box-sizing: border-box;
		/* 底部安全区自己做：不靠 manifest 预扣，避免有的机型（MIUI/长屏）被扣两次留下一条空带 */
		padding-bottom: constant(safe-area-inset-bottom);
		padding-bottom: env(safe-area-inset-bottom);
		background: radial-gradient(120% 60% at 0% 0%, #1d1a33 0%, #0f1115 55%);
		background-color: #0f1115;
	}

	.status-bar {
		height: var(--status-bar-height);
		background: transparent;
	}

	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20rpx 32rpx 10rpx;
	}

	.brand {
		display: flex;
		flex-direction: column;
	}

	.logo {
		font-size: 44rpx;
		font-weight: 800;
		letter-spacing: 6rpx;
		color: #ffffff;
	}

	.tagline {
		font-size: 22rpx;
		color: #8a8f9c;
		margin-top: 6rpx;
		letter-spacing: 2rpx;
	}

	.avatar {
		width: 92rpx;
		height: 92rpx;
		padding: 10rpx;
		border-radius: 50%;
		background: linear-gradient(135deg, #7c5cff, #3aa0ff);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.avatar-txt {
		font-size: 26rpx;
		color: #ffffff;
		font-weight: 600;
	}

	.search {
		margin: 14rpx 32rpx 6rpx;
		height: 78rpx;
		border-radius: 39rpx;
		background: rgba(255, 255, 255, 0.07);
		display: flex;
		align-items: center;
		padding: 0 28rpx;
	}

	.s-icon {
		position: relative;
		width: 34rpx;
		height: 34rpx;
		margin-right: 16rpx;
	}

	.s-circle {
		width: 26rpx;
		height: 26rpx;
		border-radius: 50%;
		border: 2rpx solid #8a8f9c;
	}

	.s-line {
		position: absolute;
		right: 0;
		bottom: 2rpx;
		width: 12rpx;
		height: 2rpx;
		background: #8a8f9c;
		transform: rotate(45deg);
	}

	.s-input {
		flex: 1;
		height: 78rpx;
		font-size: 26rpx;
		color: #ffffff;
	}

	.ph {
		color: #6b7180;
		font-size: 26rpx;
	}

	.s-clear {
		font-size: 34rpx;
		color: #6b7180;
		padding: 0 8rpx;
	}

	.content {
		flex: 1;
		height: 0;
	}

	/* ---- 两屏切换 ---- */
	.tabbar {
		height: 46rpx;
		/* 圆点别贴状态栏：顶部约 50px 内是系统的下拉手势区，点它会被系统抢走 */
		margin-top: 24rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
	}

	.tab-hit {
		/* 圆点本身只有 12rpx，热区放大到手指好点的尺寸 */
		padding: 16rpx 18rpx;
		min-width: 64rpx;
		min-height: 56rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.tab-dot {
		width: 12rpx;
		height: 12rpx;
		border-radius: 6rpx;
		background: rgba(255, 255, 255, 0.28);
		margin: 0 6rpx;
		transition: width 0.22s ease, background 0.22s ease;
	}

	.tab-dot.on {
		width: 34rpx;
		background: #a794ff;
	}

	.tab-hint {
		position: absolute;
		right: 28rpx;
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.35);
	}

	.swiper-wrap {
		flex: 1;
		min-height: 0;
	}

	.swiper {
		width: 100%;
		height: 100%;
	}

	.pane {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	/* ---- 书架 ---- */
	.book-pane {
		background: radial-gradient(120% 60% at 100% 0%, #1b2233 0%, #0f1115 60%);
		padding-bottom: 40rpx;
		box-sizing: border-box;
	}

	.book-head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		padding: 24rpx 32rpx 10rpx;
	}

	/* ---- 书架页：书源搜索 ---- */
	.bsearch {
		display: flex;
		align-items: center;
		padding: 6rpx 32rpx 14rpx;
	}

	.bs-box {
		flex: 1;
		height: 76rpx;
		display: flex;
		align-items: center;
		padding: 0 20rpx;
		background: rgba(255, 255, 255, 0.08);
		border-radius: 38rpx;
	}

	.bs-ico {
		width: 28rpx;
		height: 28rpx;
		position: relative;
		margin-right: 14rpx;
		flex-shrink: 0;
	}

	.s-circle {
		width: 20rpx;
		height: 20rpx;
		border: 3rpx solid rgba(255, 255, 255, 0.55);
		border-radius: 50%;
	}

	.s-line {
		position: absolute;
		right: 0;
		bottom: 2rpx;
		width: 10rpx;
		height: 3rpx;
		background: rgba(255, 255, 255, 0.55);
		transform: rotate(45deg);
	}

	.bs-input {
		flex: 1;
		font-size: 26rpx;
		color: #fff;
		height: 76rpx;
	}

	.ph {
		color: rgba(255, 255, 255, 0.35);
		font-size: 26rpx;
	}

	.bs-clear {
		font-size: 30rpx;
		color: rgba(255, 255, 255, 0.45);
		padding: 0 6rpx 0 12rpx;
	}

	.bs-btn {
		height: 76rpx;
		padding: 0 24rpx;
		margin-left: 16rpx;
		border-radius: 38rpx;
		background: rgba(255, 255, 255, 0.14);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.bs-btn-txt {
		font-size: 26rpx;
		color: #fff;
		font-weight: 600;
	}

	.bs-scroll {
		flex: 1;
		height: 0;
		padding: 0 32rpx;
		box-sizing: border-box;
	}

	.bs-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10rpx 0 16rpx;
	}

	.bs-title {
		font-size: 24rpx;
		color: rgba(255, 255, 255, 0.45);
	}

	.bs-head-right {
		display: flex;
		align-items: center;
	}

	.bs-count {
		font-size: 24rpx;
		color: rgba(255, 255, 255, 0.45);
		margin-right: 18rpx;
	}

	.bs-close {
		font-size: 24rpx;
		color: rgba(255, 255, 255, 0.8);
		padding: 6rpx 16rpx;
		border-radius: 20rpx;
		background: rgba(255, 255, 255, 0.1);
	}

	.bs-err {
		padding: 30rpx 24rpx;
		background: rgba(255, 255, 255, 0.06);
		border-radius: 20rpx;
		margin-bottom: 18rpx;
	}

	.bs-err-txt {
		font-size: 24rpx;
		color: rgba(255, 255, 255, 0.6);
		line-height: 34rpx;
	}

	.bs-row {
		display: flex;
		align-items: center;
		padding: 18rpx 20rpx;
		background: rgba(255, 255, 255, 0.06);
		border-radius: 22rpx;
		margin-bottom: 16rpx;
	}

	.bs-cover {
		width: 76rpx;
		height: 100rpx;
		border-radius: 10rpx;
		background: rgba(255, 255, 255, 0.14);
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 20rpx;
		flex-shrink: 0;
	}

	.bs-cover-txt {
		font-size: 36rpx;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.75);
	}

	.bs-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.bs-name {
		font-size: 29rpx;
		color: #fff;
		font-weight: 600;
		line-height: 40rpx;
	}

	.bs-meta {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.45);
		line-height: 32rpx;
		margin-top: 4rpx;
	}

	.bs-last {
		font-size: 21rpx;
		color: rgba(255, 255, 255, 0.32);
		line-height: 30rpx;
		margin-top: 2rpx;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.bs-add {
		height: 60rpx;
		padding: 0 22rpx;
		border-radius: 30rpx;
		background: rgba(255, 255, 255, 0.18);
		display: flex;
		align-items: center;
		margin-left: 14rpx;
		flex-shrink: 0;
	}

	.bs-add.done {
		background: rgba(255, 255, 255, 0.06);
	}

	.bs-add-txt {
		font-size: 23rpx;
		color: #fff;
		font-weight: 600;
	}

	.bs-add.done .bs-add-txt {
		color: rgba(255, 255, 255, 0.38);
	}

	.book-head-l {
		display: flex;
		flex-direction: column;
	}

	.book-title {
		font-size: 40rpx;
		font-weight: 800;
		letter-spacing: 2rpx;
	}

	.book-sub {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.38);
		margin-top: 8rpx;
	}

	.book-acts {
		display: flex;
		align-items: center;
	}

	.book-act {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.55);
		padding: 8rpx 14rpx;
		margin-left: 8rpx;
	}

	.book-act.primary {
		color: #a794ff;
		border: 1rpx solid rgba(124, 92, 255, 0.4);
		border-radius: 24rpx;
		padding: 8rpx 18rpx;
	}

	.book-scroll {
		flex: 1;
		height: 0;
	}

	.book-empty {
		margin: 40rpx 32rpx;
		padding: 48rpx 34rpx;
		border-radius: 24rpx;
		border: 1rpx dashed rgba(255, 255, 255, 0.14);
		background: rgba(255, 255, 255, 0.03);
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.be-ico {
		width: 90rpx;
		height: 90rpx;
		border-radius: 50%;
		background: rgba(124, 92, 255, 0.16);
		color: #a794ff;
		font-size: 42rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.be-title {
		font-size: 28rpx;
		font-weight: 700;
		margin-top: 20rpx;
	}

	.be-sub {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.42);
		line-height: 34rpx;
		margin-top: 12rpx;
		text-align: center;
	}

	.book-grid {
		display: flex;
		flex-wrap: wrap;
		padding: 16rpx 20rpx;
	}

	.book-card {
		width: 33.33%;
		padding: 0 12rpx;
		margin-bottom: 30rpx;
		box-sizing: border-box;
	}

	.bc-cover {
		height: 280rpx;
		border-radius: 16rpx;
		background: linear-gradient(140deg, #2c3550, #1a1f2c);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 10rpx 24rpx rgba(0, 0, 0, 0.35);
	}

	.bc-ph {
		font-size: 56rpx;
		color: rgba(255, 255, 255, 0.7);
		font-weight: 600;
	}

	.bc-title {
		display: block;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.82);
		margin-top: 12rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.bc-sub {
		display: block;
		font-size: 18rpx;
		color: rgba(255, 255, 255, 0.35);
		margin-top: 4rpx;
	}

	.tri {
		width: 0;
		height: 0;
		border-top: 12rpx solid transparent;
		border-bottom: 12rpx solid transparent;
		border-left: 18rpx solid #ffffff;
		margin-left: 4rpx;
	}

	.tri.sm {
		border-top-width: 10rpx;
		border-bottom-width: 10rpx;
		border-left-width: 15rpx;
	}

	.pause-bars {
		display: flex;
	}

	.bar {
		width: 6rpx;
		height: 22rpx;
		background: #ffffff;
		margin: 0 3rpx;
		border-radius: 3rpx;
	}

	.empty {
		padding: 80rpx 0;
		display: flex;
		justify-content: center;
	}

	.empty-txt {
		font-size: 26rpx;
		color: #6b7180;
	}

	.bottom-space {
		height: 200rpx;
	}

	/* ---- 第三屏：影视 ---- */
	.tv-pane {
		padding: 0 24rpx;
	}

	.tv-head, .tv-search, .tv-short, .tv-sect-row {
		flex-shrink: 0;
	}

	.tv-head {
		display: flex;
		align-items: flex-end;
		padding: 8rpx 6rpx 0;
	}

	.tv-brand {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.tv-logo {
		font-size: 44rpx;
		font-weight: 700;
		color: #ffffff;
		letter-spacing: 2rpx;
	}

	.tv-sub {
		font-size: 22rpx;
		color: #7a8193;
		margin-top: 6rpx;
	}

	.tv-all {
		font-size: 24rpx;
		color: #b9a6ff;
		padding: 8rpx 0 8rpx 16rpx;
	}

	.tv-search {
		display: flex;
		align-items: center;
		margin-top: 22rpx;
		background-color: #171a21;
		border-radius: 40rpx;
		padding: 6rpx 8rpx 6rpx 24rpx;
		border-width: 1rpx;
		border-color: #262a34;
	}

	.tv-ipt {
		flex: 1;
		height: 64rpx;
		font-size: 26rpx;
		color: #e8e8ee;
		padding-left: 14rpx;
	}

	.tv-go {
		padding: 0 26rpx;
		height: 60rpx;
		border-radius: 30rpx;
		background-color: #4b3fd0;
		justify-content: center;
	}

	.tv-go-txt {
		font-size: 24rpx;
		color: #ffffff;
		line-height: 60rpx;
	}

	.tv-short {
		display: flex;
		flex-direction: row;
		margin-top: 22rpx;
	}

	.tv-sc {
		flex: 1;
		margin-right: 12rpx;
		padding: 16rpx 0;
		border-radius: 16rpx;
		background-color: #171a21;
		border-width: 1rpx;
		border-color: #242833;
		align-items: center;
	}

	.tv-sc:last-child {
		margin-right: 0;
	}

	.tv-sc-ico {
		font-size: 26rpx;
		color: #b9a6ff;
	}

	.tv-sc-txt {
		font-size: 21rpx;
		color: #cfd3dd;
		margin-top: 4rpx;
	}

	.tv-sect-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 26rpx 4rpx 14rpx;
	}

	.tv-sect {
		font-size: 30rpx;
		font-weight: 600;
		color: #ffffff;
	}

	.tv-src {
		font-size: 21rpx;
		color: #6b7180;
	}

	.tv-scroll {
		flex: 1;
		height: 0;
	}

	.tv-grid {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: space-between;
	}

	.tv-card {
		width: 31%;
		margin-bottom: 24rpx;
	}

	.tv-cover {
		position: relative;
		width: 100%;
		height: 300rpx;
		border-radius: 14rpx;
		background: linear-gradient(160deg, #23273a 0%, #161922 100%);
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	.tv-cover-txt {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 300rpx;
		line-height: 300rpx;
		text-align: center;
		font-size: 72rpx;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.16);
	}

	.tv-cover-img {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
	}

	.tv-poster {
		width: 100%;
		height: 300rpx;
		border-radius: 14rpx;
		background-color: #1b1e26;
	}

	.tv-ph {
		align-items: center;
		justify-content: center;
	}

	.tv-ph-txt {
		font-size: 54rpx;
		color: #4a4f5c;
	}

	.tv-nm {
		display: block;
		width: 100%;
		font-size: 23rpx;
		color: #e8e8ee;
		margin-top: 10rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.tv-rm {
		display: block;
		width: 100%;
		font-size: 20rpx;
		color: #6b7180;
		margin-top: 4rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.tv-err {
		padding: 30rpx 10rpx;
	}

	.tv-err-txt {
		font-size: 24rpx;
		color: #ff8a5c;
	}

	.tv-empty {
		padding: 80rpx 10rpx;
		align-items: center;
	}

	.tv-empty-txt {
		font-size: 24rpx;
		color: #6b7180;
	}

	.tv-space {
		height: 60rpx;
	}
</style>


