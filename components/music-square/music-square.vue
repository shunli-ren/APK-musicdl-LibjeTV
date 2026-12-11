<template>
	<view class="pane ms-pane">
		<!-- 顶部 -->
		<view class="ms-head">
			<view class="ms-brand">
				<text class="ms-logo">MUSE</text>
				<text class="ms-sub">六源聚合 · 播放队列 · 最近播放 · 歌词 · 下载</text>
			</view>
			<view class="ms-avatar" @click="$emit('mine')">
				<text class="ms-avatar-txt">我</text>
			</view>
		</view>

		<!-- 搜索 -->
		<view class="ms-search">
			<view class="ms-s-icon">
				<view class="ms-s-circle"></view>
				<view class="ms-s-line"></view>
			</view>
			<input class="ms-input" v-model="kw" placeholder="搜歌名 / 歌手，六个源一起找" placeholder-class="ms-ph"
				confirm-type="search" @confirm="onSearch" />
			<text v-if="kw" class="ms-clear" @click="clearKw">×</text>
			<view class="ms-go" @click="onSearch">
				<text class="ms-go-txt">搜索</text>
			</view>
		</view>

		<!-- 搜索历史 -->
		<scroll-view v-if="hist.length && !searched" scroll-x class="ms-hist" :show-scrollbar="false">
			<view class="ms-hist-in">
				<text class="ms-hist-label">最近搜索</text>
				<view v-for="h in hist" :key="h" class="ms-hist-chip" @click="useHist(h)">
					<text class="ms-hist-txt">{{ h }}</text>
				</view>
				<view class="ms-hist-chip" @longpress="clearHist">
					<text class="ms-hist-txt dim">长按清空</text>
				</view>
			</view>
		</scroll-view>

		<!-- 音源开关 + 每源条数 -->
		<scroll-view scroll-x class="ms-chips" :show-scrollbar="false">
			<view class="ms-chips-in">
				<view v-for="s in SOURCES" :key="s.key" class="ms-chip" :class="{ on: enabled[s.key] }" @click="toggleSrc(s.key)">
					<text class="ms-chip-txt">{{ s.name }}</text>
					<text v-if="srcCount[s.key]" class="ms-chip-n">{{ srcCount[s.key] }}</text>
				</view>
				<view class="ms-chip" @click="cycleLimit">
					<text class="ms-chip-txt">每源 {{ limitLabel }}</text>
				</view>
			</view>
		</scroll-view>

		<!-- 列表分区 -->
		<view class="ms-tabs">
				<text class="ms-tab" :class="{ on: listTab === 'queue' }" @click="listTab = 'queue'">队列<text class="ms-tab-n">{{ queueRows.length }}</text></text>
				<text class="ms-tab" :class="{ on: listTab === 'recent' }" @click="listTab = 'recent'">最近<text class="ms-tab-n">{{ recentList.length }}</text></text>
				<text class="ms-tab" :class="{ on: listTab === 'results' }" @click="listTab = 'results'">搜索结果<text class="ms-tab-n">{{ results.length }}</text></text>
				<text class="ms-tab" :class="{ on: listTab === 'fav' }" @click="listTab = 'fav'">收藏<text class="ms-tab-n">{{ favList.length }}</text></text>
				<text class="ms-tab" :class="{ on: listTab === 'pl' }" @click="openPl">歌单<text class="ms-tab-n">{{ playlists.length }}</text></text>
		</view>
		<!-- 歌单内：返回 / 名称 / 管理 -->
		<view v-if="listTab === 'pl' && curPl" class="ms-pl-head">
			<text class="ms-pl-back" @click="plId = ''">‹ 所有歌单</text>
			<text class="ms-pl-name">{{ curPl.name }} · {{ curPl.tracks.length }} 首</text>
			<text class="ms-pl-act" @click="plMenu">管理</text>
		</view>
		<!-- 状态 + 右侧操作 -->
		<view class="ms-subbar">
			<text class="ms-status">{{ statusText }}</text>
			<view class="ms-subbar-acts">
				<text v-if="subActions.length" class="ms-subbar-act" @click="onSubAction">{{ subActionLabel }}</text>
				<text v-if="listTab === 'pl' && !curPl" class="ms-subbar-act" @click="newPl">+ 新建歌单</text>
			</view>
		</view>

		<!-- 列表 -->
		<scroll-view scroll-y class="ms-list" @scrolltolower="onMore">
			<!-- 自建歌单总览：点卡片进入，长按管理 -->
			<view v-if="listTab === 'pl' && !plId" class="ms-pl-cards">
				<view v-for="p in playlists" :key="p.id" class="ms-pl-card" @click="plId = p.id" @longpress="plCardMore(p)">
					<text class="ms-pl-card-name">{{ p.name }}</text>
					<text class="ms-pl-card-sub">{{ p.tracks.length }} 首 · 长按重命名 / 导出 / 删除</text>
				</view>
				<view v-if="!playlists.length" class="ms-pl-empty" @click="newPl">
					<text class="ms-pl-empty-t">还没有歌单</text>
					<text class="ms-pl-empty-s">点这里新建一个；搜索后长按歌曲就能加进歌单</text>
				</view>
			</view>

			<view v-for="(t, i) in showList" :key="t.uid" class="ms-row" :class="{ cur: isCur(t.uid) }" @click="playRow(i)"
				@longpress="rowMore(t, i)">
				<view class="ms-row-idx">
					<view v-if="isCur(t.uid) && playing" class="ms-eq">
						<view class="ms-eq-bar b1"></view>
						<view class="ms-eq-bar b2"></view>
						<view class="ms-eq-bar b3"></view>
					</view>
					<text v-else class="ms-row-num">{{ i + 1 }}</text>
				</view>
				<image v-if="t.cover" class="ms-cover" :src="t.cover" mode="aspectFill" />
				<view v-else class="ms-cover ms-cover-ph">
					<text class="ms-cover-ph-txt">{{ srcShort(t.source) }}</text>
				</view>
				<view class="ms-row-info">
					<text class="ms-row-title">{{ t.title }}</text>
					<view class="ms-row-sub">
						<text v-if="isCur(t.uid)" class="ms-tag cur">正在播</text>
						<text class="ms-tag" :class="t.source">{{ srcShort(t.source) }}</text>
						<text v-if="t.qualityLabel" class="ms-q" :class="{ lossless: t.quality === 'lossless' }">{{ t.qualityLabel }}</text>
						<text class="ms-artist">{{ t.artist }}<text v-if="t.album"> · {{ t.album }}</text></text>
					</view>
					<text v-if="listTab === 'recent' && recentMeta(i)" class="ms-recent-txt">{{ recentMeta(i) }}</text>
				</view>
				<view v-if="listTab === 'queue'" class="ms-qbtns">
					<text class="ms-qbtn fav" :class="{ on: isFav(t.uid) }" @click.stop="favRow(t)">{{ isFav(t.uid) ? '♥' : '♡' }}</text>
					<text v-if="!isCur(t.uid)" class="ms-qbtn" @click.stop="queueNext(i)">下一首</text>
					<text class="ms-qbtn del" @click.stop="queueRemove(i)">移除</text>
				</view>
				<view v-else class="ms-row-fav" @click.stop="favRow(t)">
					<text class="ms-heart" :class="{ on: isFav(t.uid) }">{{ isFav(t.uid) ? '♥' : '♡' }}</text>
				</view>
			</view>
			<view v-if="busy" class="ms-hint">
				<text class="ms-hint-txt">正在解析音源…</text>
			</view>
			<view class="ms-bottom-space"></view>
		</scroll-view>

		<!-- 正在播放条 -->
		<view v-if="cur" class="ms-now" @click="openLyrics">
			<image v-if="cur.cover" class="ms-now-cover" :src="cur.cover" mode="aspectFill" />
			<view v-else class="ms-now-cover ms-cover-ph">
				<text class="ms-cover-ph-txt">{{ (cur.title || '?').slice(0, 1) }}</text>
			</view>
			<view class="ms-now-info">
				<text class="ms-now-title">{{ cur.title }}</text>
				<text class="ms-now-artist">{{ cur.artist }}</text>
				<view class="ms-prog-hit" @click.stop="barSeek">
					<view class="ms-prog-track">
						<view class="ms-prog-in" :style="{ width: progPct + '%' }"></view>
					</view>
				</view>
			</view>
			<view class="ms-now-btn" @click.stop="openQueue">
				<view class="ms-q-ico">
					<view class="ms-q-bar"></view>
					<view class="ms-q-bar"></view>
					<view class="ms-q-bar"></view>
				</view>
			</view>
			<view class="ms-now-btn" @click.stop="prev">
				<view class="ms-ico"><view class="ms-ico-bar"></view><text class="ms-ico-tri">◀</text></view>
			</view>
			<view class="ms-now-play" @click.stop="toggle">
				<text v-if="!playing" class="ms-tri">▶</text>
				<view v-else class="ms-pause">
					<view class="ms-pbar"></view>
					<view class="ms-pbar"></view>
				</view>
			</view>
			<view class="ms-now-btn" @click.stop="next">
				<view class="ms-ico"><text class="ms-ico-tri">▶</text><view class="ms-ico-bar"></view></view>
			</view>
			<text class="ms-now-lrc" @click.stop="openLyrics">词</text>
		</view>

	</view>
</template>

<script>
	import { state, initPlayer, playList, playAt, toggle, next, prev, current, isFavorite, toggleFavorite, seek, setMode, formatTime, setMsResolver,
		removeAt, moveNext, setVolume, toggleMute, setRate, setSleepTimer, clearSleepTimer } from '@/store/player.js'
	import { SOURCES, MAX_LIMIT, searchAll, ensureDetails, remember, getTrack, libHas, resolveMsSrc, loadStore, saveConf, newPlaylist, deletePlaylist,
		addToPlaylist, removeFromPlaylist, exportPlaylist, importPlaylist, savePlaylists, loadRecent, rememberRecent, removeRecent, saveRecent,
		loadHist, pushHist, saveHist, exportAll, importAll, syncLocalPlaylist, LOCAL_PL_ID } from '@/utils/musicSquare.js'
	import { getLocalSongs } from '@/utils/localMusic.js'
	import { computed, ref, onMounted, onUnmounted, watch, getCurrentInstance } from 'vue'

	const SHORT = { netease: '网易', qq: 'QQ', kugou: '酷狗', kuwo: '酷我', migu: '咪咕', joox: 'JOOX', local: '本地' }
	const LIMITS = [10, 20, 30]

	export default {
		emits: ['mine', 'lyrics', 'add'],
		setup() {
			// 先把「我的」页已导入的本地音乐收进「本地音乐」歌单，再读歌单
			try { syncLocalPlaylist(getLocalSongs()) } catch (e) {}
			const stored = loadStore()
			initPlayer()
			setMsResolver(resolveMsSrc)
			const inst = getCurrentInstance()
			const emit = (name, v) => inst.proxy.$emit(name, v)
			function openLyrics() { lyricsOpen.value = true; emit('lyrics', true) }
			function closeLyrics() { lyricsOpen.value = false }
			function reloadPlaylists() {
				try { syncLocalPlaylist(getLocalSongs()) } catch (e) {}
				playlists.value = loadStore().playlists
			}
			onUnmounted(() => emit('lyrics', false))

			// 搜索状态
			const kw = ref('')
			const searching = ref(false)
			const searched = ref(false)
			const results = ref([])
			const srcCount = ref({})
			const noMore = ref(false)
			const enabled = ref(stored.enabled)
			const limits = ref({ netease: 10, qq: 10, kugou: 10, kuwo: 10, migu: 10, joox: 10 })
			const hist = ref(loadHist())

			// 列表 / 歌单 / 最近播放
			const listTab = ref('results')
			const playlists = ref(stored.playlists)
			const plId = ref('')
			const recent = ref(loadRecent())
			const lyricsOpen = ref(false)
			watch(lyricsOpen, v => emit('lyrics', v))
			const busy = ref(false)
			
			const cur = computed(() => current())
			const playing = computed(() => state.playing)
			const lyricLines = computed(() => state.lyricLines || [])
			const lyricIndex = computed(() => state.lyricIndex)
			const lyInto = computed(() => {
				const i = state.lyricIndex
				return i > 1 ? 'ln-' + (i - 2) : ''
			})
			const progPct = computed(() => state.duration ? Math.min(100, state.currentTime / state.duration * 100) : 0)
			const timeCur = computed(() => formatTime(state.currentTime))
			const timeDur = computed(() => formatTime(state.duration))
			const modeLabel = computed(() => ['循环', '单曲', '随机'][state.mode] || '循环')
			const limitLabel = computed(() => limits.value.qq)
			const volPct = computed(() => Math.round((state.muted ? 0 : state.volume) * 100))
			const rateLabel = computed(() => (state.rate && state.rate !== 1) ? state.rate + 'x' : '1.0x')
			const sleepLabel = computed(() => {
				if (state.sleepMode === 'track') return '本曲后停'
				if (state.sleepMode === 'off' || !state.sleepMode) return '定时关闭'
				return Math.max(1, Math.ceil(state.sleepRemaining / 60)) + ' 分钟'
			})

			// 播放队列：只列音乐站的歌曲（旧本地曲库的不在这里显示）
			const queueRows = computed(() => state.list.map((s, i) => ({ s, i })).filter(x => x.s && (x.s.ms || x.s.local)))
			const recentList = computed(() => recent.value.map(r => Object.assign(getTrack(r.uid) || {}, { _r: r })).filter(t => t.uid))
			const favList = computed(() => state.favorites.filter(libHas).map(getTrack).filter(Boolean))
			const curPl = computed(() => playlists.value.find(p => p.id === plId.value) || null)
			const plList = computed(() => curPl.value ? curPl.value.tracks.map(getTrack).filter(Boolean) : [])

			const showList = computed(() => {
				if (listTab.value === 'queue') return queueRows.value.map(x => x.s)
				if (listTab.value === 'recent') return recentList.value
				if (listTab.value === 'fav') return favList.value
				if (listTab.value === 'pl') return plList.value
				return results.value
			})

			const statusText = computed(() => {
				const tab = listTab.value
				if (tab === 'queue') return queueRows.value.length ? '点歌名跳到那首播放 · 右侧可设为下一首或移出' : '播放队列是空的：搜索后点歌，或长按歌曲选「添加到播放队列」'
				if (tab === 'recent') return recentList.value.length ? '最近听过的歌在这里 · 点歌名从这首开始播' : '还没有播放记录，搜一首来听吧'
				if (tab === 'fav') return favList.value.length ? '点歌名直接播放，长按有更多操作' : '还没有收藏，点歌行右边的 ♡ 收藏'
				if (tab === 'pl') return curPl.value ? '点歌名直接播放 · 长按歌曲可从歌单移出' : '点歌单卡片查看里面的歌 · 长按卡片可重命名 / 导出 / 删除'
				if (searching.value) return '正在搜索「' + kw.value + '」…'
				if (!searched.value) return '输入歌名或歌手开始搜索，六个平台的结果会交错排列'
				if (!results.value.length) return '没搜到「' + kw.value + '」，换个关键词或打开更多音源试试'
				return '共 ' + results.value.length + ' 首 · 拉到底自动每个源多加载 10 首 · 长按歌曲有更多操作'
			})

			// 状态栏右侧的操作：队列 → 清空；最近 → 清空；收藏 → 播放全部；歌单总览 → 备份
			const subActionLabel = computed(() => {
				if (listTab.value === 'queue') return '清空队列'
				if (listTab.value === 'recent') return '清空记录'
				if (listTab.value === 'fav') return '播放全部'
				if (listTab.value === 'pl' && !curPl.value) return '备份 / 恢复'
				return ''
			})
			const subActions = computed(() => {
				if (listTab.value === 'queue') return queueRows.value.length ? ['clear'] : []
				if (listTab.value === 'recent') return recentList.value.length ? ['clear'] : []
				if (listTab.value === 'fav') return favList.value.length ? ['playAll'] : []
				if (listTab.value === 'pl' && !curPl.value) return ['backup']
				return []
			})

			function srcShort(k) { return SHORT[k] || k }
			function isCur(uid) { return cur.value && cur.value.id === uid }
			function isFav(uid) { return isFavorite(uid) }
			function qIndex(i) { const x = queueRows.value[i]; return x ? x.i : -1 }
			function ago(ts) {
				const m = Math.floor((Date.now() - ts) / 60000)
				if (m < 1) return '刚刚'
				if (m < 60) return m + ' 分钟前'
				const h = Math.floor(m / 60)
				if (h < 24) return h + ' 小时前'
				if (h < 48) return '昨天'
				const d = new Date(ts)
				return (d.getMonth() + 1) + '月' + d.getDate() + '日'
			}
			function recentMeta(i) {
				const t = recentList.value[i]
				return t && t._r ? ago(t._r.at) + ' · 播过 ' + t._r.n + ' 次' : ''
			}

			// 把音乐站的 track 包成播放内核认识的歌曲
			function wrap(t) {
				if (t.local) {
					return {
						id: t.uid, uid: t.uid, src: t.src || '', online: false, ms: false, local: true,
						title: t.title, artist: t.artist, album: t.album, cover: t.cover, lrc: t.lrc || '', tag: '本地'
					}
				}
				return Object.assign({}, t, {
					id: t.uid, src: t.audioUrl || '', online: true, ms: true, local: false,
					tag: srcShort(t.source) + (t.qualityLabel ? ' · ' + t.qualityLabel : '')
				})
			}

			// 换歌时记进「最近播放」（自动切到下一首也会记）
			watch(() => (cur.value && (cur.value.ms || cur.value.local) ? cur.value.id : ''), id => {
				if (!id) return
				recent.value = rememberRecent(recent.value, id)
				saveRecent(recent.value)
				if (!libHas(id) && cur.value) remember(cur.value)
			})

			async function playRow(i) {
				const list = showList.value
				if (!list.length || busy.value) return
				const t = list[i]
				if (!t) return
				const c = cur.value
				if (c && c.id === t.uid) { toggle(); return }
					// 本地音乐：不用取直链，整张歌单直接进队列开播
					if (t.local) {
						if (listTab.value === 'queue') { playAt(qIndex(i)); return }
						playList(list.map(wrap), i)
						return
					}
				// 队列里点：直接跳，不重建队列
				if (listTab.value === 'queue') { playAt(qIndex(i)); return }
				busy.value = true
				try {
					await ensureDetails(t)
					remember(t)
				} catch (e) {
					uni.showToast({ title: (e && e.message) || '这首解析失败，换一首试试', icon: 'none' })
					busy.value = false
					return
				}
				busy.value = false
				const songs = list.map(wrap)
				playList(songs, i)
			}

			// 播放队列：加入 / 下一首播放 / 移除 / 清空
			async function addToQueue(t, playNow, asNext) {
				const ex = state.list.findIndex(s => s && s.id === t.uid)
				if (ex > -1) {
					if (playNow) { busy.value = false; playAt(ex) }
					else if (asNext) moveNext(ex)
					uni.showToast({ title: playNow ? '开始播放' : '已在播放队列里', icon: 'none' })
					return
				}
				if (playNow) {
					busy.value = true
					try { await ensureDetails(t); remember(t) } catch (e) {
						uni.showToast({ title: (e && e.message) || '这首解析失败', icon: 'none' }); busy.value = false; return
					}
					busy.value = false
				}
				const at = state.list.length
				state.list.push(wrap(t))
				if (playNow) playAt(at)
				else if (asNext) moveNext(at)
				uni.showToast({ title: playNow ? '开始播放' : (asNext ? '下一首播放' : '已加入播放队列'), icon: 'none' })
			}
			function queueNext(i) { moveNext(qIndex(i)); uni.showToast({ title: '将在下一首播放', icon: 'none', duration: 900 }) }
			function queueRemove(i) { removeAt(qIndex(i)) }
			function clearQueue() {
				const c = cur.value
				state.list = c && (c.ms || c.local) ? [c] : []
				state.index = 0
				uni.showToast({ title: '队列已清空', icon: 'none' })
			}
			function openQueue() { listTab.value = 'queue'; lyricsOpen.value = false }

			async function doSearch(reset) {
				const k = String(kw.value || '').trim()
				if (!k || searching.value) return
				searching.value = true
				searched.value = true
				try {
					const r = await searchAll(k, { enabled: enabled.value, limits: limits.value, prev: reset ? [] : results.value })
					results.value = r.results
					srcCount.value = r.counts
					noMore.value = r.noMore
				} catch (e) {
					uni.showToast({ title: '搜索出错：' + ((e && e.message) || ''), icon: 'none' })
				} finally {
					searching.value = false
				}
			}
			function onSearch() {
				const k = String(kw.value || '').trim()
				if (!k) { uni.showToast({ title: '先输入歌名或歌手', icon: 'none' }); return }
				try { uni.hideKeyboard() } catch (e) {}
				hist.value = pushHist(hist.value, k)
				saveHist(hist.value)
				listTab.value = 'results'
				SOURCES.forEach(s => { limits.value[s.key] = 10 })
				results.value = []
				doSearch(true)
			}
			function useHist(h) { kw.value = h; onSearch() }
			function clearHist() {
				uni.showModal({
					title: '清空搜索历史', content: '把最近搜过的词都清掉？',
					success: r => { if (r.confirm) { hist.value = []; saveHist([]); uni.showToast({ title: '已清空', icon: 'none' }) } }
				})
			}
			function clearKw() {
				kw.value = ''
				results.value = []
				searched.value = false
				srcCount.value = {}
			}
			function onMore() {
				if (listTab.value !== 'results' || searching.value || noMore.value || !results.value.length) return
				SOURCES.forEach(s => { if (limits.value[s.key] < MAX_LIMIT) limits.value[s.key] += 10 })
				doSearch(false)
			}
			function toggleSrc(key) {
				enabled.value[key] = !enabled.value[key]
				saveConf(enabled.value)
				if (searched.value && kw.value) {
					SOURCES.forEach(s => { limits.value[s.key] = 10 })
					results.value = []
					doSearch(true)
				}
			}
			function cycleLimit() {
				const i = LIMITS.indexOf(limitLabel.value)
				const n = LIMITS[(i + 1) % LIMITS.length]
				SOURCES.forEach(s => { limits.value[s.key] = n })
				if (searched.value && kw.value) {
					results.value = []
					doSearch(true)
				}
			}

			function favRow(t) {
				const on = toggleFavorite(t.uid)
				if (on) remember(t)
				uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none', duration: 900 })
			}
			function favCur() {
				const c = cur.value
				if (!c) return
				const on = toggleFavorite(c.id)
				if (on && c.ms) remember(getTrack(c.id) || c)
				uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none', duration: 900 })
			}

			// 状态栏右侧操作
			function onSubAction() {
				const a = subActions.value[0]
				if (a === 'clear') {
					const isQ = listTab.value === 'queue'
					uni.showModal({
						title: isQ ? '清空播放队列' : '清空播放记录',
						content: isQ ? '只保留正在播放的这一首？' : '最近播放的记录会全部清掉，收藏和歌单不受影响。',
						success: r => {
							if (!r.confirm) return
							if (isQ) clearQueue()
							else { recent.value = []; saveRecent([]); uni.showToast({ title: '记录已清空', icon: 'none' }) }
						}
					})
				} else if (a === 'playAll') {
					if (favList.value.length) { listTab.value = 'fav'; playRow(0) }
				} else if (a === 'backup') {
					backupMenu()
				}
			}

			// 长按歌行：下一首播放 / 加入队列 / 收藏 / 加入歌单 / 移出
			function rowMore(t, i) {
				const tab = listTab.value
				const items = []
				const fns = []
				if (tab !== 'queue') {
					items.push('下一首播放'); fns.push(() => addToQueue(t, false, true))
					items.push('添加到播放队列'); fns.push(() => addToQueue(t, false, false))
				}
				items.push(isFav(t.uid) ? '取消收藏' : '收藏'); fns.push(() => favRow(t))
				items.push('加入歌单'); fns.push(() => { emit('add', t) })
				if (tab === 'queue') { items.push('从队列移除'); fns.push(() => removeAt(qIndex(i))) }
				if (tab === 'recent') { items.push('从最近播放移除'); fns.push(() => { recent.value = removeRecent(recent.value, t.uid); saveRecent(recent.value); uni.showToast({ title: '已移除', icon: 'none' }) }) }
				if (tab === 'fav') { items.push('移出收藏'); fns.push(() => { toggleFavorite(t.uid); uni.showToast({ title: '已移出收藏', icon: 'none' }) }) }
				if (tab === 'pl' && curPl.value) {
					items.push('移出歌单')
					fns.push(() => { removeFromPlaylist(playlists.value, curPl.value, t.uid); uni.showToast({ title: '已移出歌单', icon: 'none' }) })
				}
				uni.showActionSheet({ itemList: items, success: r => { const fn = fns[r.tapIndex]; if (fn) fn() } })
			}

			function newPl() {
				uni.showModal({
					title: '新建歌单',
					editable: true,
					placeholderText: '给歌单起个名字',
					success: r => {
						if (!r.confirm) return
						const p = newPlaylist(playlists.value, r.content || '新歌单')
						plId.value = p.id
						listTab.value = 'pl'
					}
				})
			}
			function openPl() {
				// 进来自建歌单：先看歌单总览，点某个歌单再看里面的歌
				listTab.value = 'pl'
				plId.value = ''
			}
						function renamePl(p) {
				uni.showModal({
					title: '重命名歌单', editable: true, placeholderText: '给歌单起个名字', content: p.name,
					success: m => {
						if (!m.confirm) return
						p.name = String(m.content || p.name).trim().slice(0, 20) || p.name
						savePlaylists(playlists.value)
					}
				})
			}
			function exportPl(p) {
				uni.setClipboardData({ data: exportPlaylist(p), success: () => uni.showToast({ title: '歌单已复制，发给朋友后可在本机导入', icon: 'none' }) })
			}
			function deletePl(p) {
				uni.showModal({
					title: '删除歌单', content: '确定删除「' + p.name + '」？歌不会丢，收藏里还在。',
					success: m => {
						if (!m.confirm) return
						deletePlaylist(playlists.value, p.id)
						if (plId.value === p.id) plId.value = ''
					}
				})
			}
			// 歌单总览里长按卡片：重命名 / 导出 / 删除
			function plCardMore(p) {
				if (p.id === LOCAL_PL_ID) {
					uni.showToast({ title: '「本地音乐」跟着「我的」页自动维护，不用手动改', icon: 'none' })
					return
				}
				uni.showActionSheet({
					itemList: ['重命名', '导出歌单', '删除歌单'],
					success: r => {
						if (r.tapIndex === 0) renamePl(p)
						else if (r.tapIndex === 1) exportPl(p)
						else deletePl(p)
					}
				})
			}
			// 歌单内右上角「管理」：导入 / 重命名 / 导出 / 删除
			function plMenu() {
				if (curPl.value && curPl.value.id === LOCAL_PL_ID) {
					uni.showToast({ title: '「本地音乐」跟着「我的」页自动维护', icon: 'none' })
					return
				}
				uni.showActionSheet({
					itemList: ['导入歌单（从剪贴板）', '重命名当前歌单', '导出当前歌单', '删除当前歌单'],
					success: r => {
						const p = curPl.value
						if (r.tapIndex === 0) { importOne(); return }
						if (!p) return
						if (r.tapIndex === 1) renamePl(p)
						else if (r.tapIndex === 2) exportPl(p)
						else deletePl(p)
					}
				})
			}
			function importOne() {
				uni.getClipboardData({
					success: res => {
						try {
							const np = importPlaylist(playlists.value, res.data)
							plId.value = np.id
							uni.showToast({ title: '已导入「' + np.name + '」', icon: 'none' })
						} catch (e) {
							uni.showToast({ title: '剪贴板里不是歌单数据', icon: 'none' })
						}
					}
				})
			}
			// 备份 / 恢复：收藏 + 全部歌单打包成一段文本
			function backupMenu() {
				uni.showActionSheet({
					itemList: ['备份全部（复制到剪贴板）', '从剪贴板恢复'],
					success: r => {
						if (r.tapIndex === 0) {
							const text = exportAll(playlists.value, state.favorites)
							uni.setClipboardData({ data: text, success: () => uni.showToast({ title: '备份已复制（' + playlists.value.length + ' 个歌单，' + state.favorites.length + ' 首收藏）', icon: 'none', duration: 2500 }) })
							return
						}
						uni.getClipboardData({
							success: res => {
								try {
									const o = importAll(res.data)
									let add = 0
									o.playlists.forEach(p => { if (!playlists.value.some(x => x.id === p.id)) { playlists.value.push(p); add++ } })
									savePlaylists(playlists.value)
									o.favorites.forEach(id => { if (!isFavorite(id)) toggleFavorite(id) })
									uni.showToast({ title: '已恢复：新增 ' + add + ' 个歌单、' + o.favorites.length + ' 首收藏', icon: 'none', duration: 2500 })
								} catch (e) {
									uni.showToast({ title: '剪贴板里不是备份文本', icon: 'none' })
								}
							}
						})
					}
				})
			}
			function addCurToPl() {
				if (cur.value) emit('add', getTrack(cur.value.id) || cur.value)
			}

			function cycleMode() { setMode((state.mode + 1) % 3) }
			function onSeek(e) {
				if (state.duration) seek(e.detail.value / 100 * state.duration)
			}
			// 播放条上的细进度条：点哪里跳哪里
			let trackRect = null
			function barSeek(e) {
				if (!state.duration) return
				const x = e && e.detail ? Number(e.detail.x) : NaN
				if (!isFinite(x)) return
				const go = r => { if (r && r.width) seek(Math.max(0, Math.min(1, (x - r.left) / r.width)) * state.duration) }
				if (trackRect) { go(trackRect); return }
				try {
					uni.createSelectorQuery().in(inst.proxy).select('.ms-prog-hit').boundingRectangle(r => { trackRect = r; go(r) }).exec()
				} catch (err) {}
			}
			// 点歌词行：跳到那一句
			function seekLine(ln) { if (ln && typeof ln.time === 'number') seek(ln.time) }
			function onVol(e) { setVolume(e.detail.value / 100) }
			function changeSrc() {
				const c = cur.value
				if (!c) return
				c.detailsLoaded = false
				playList(state.list.slice(), state.index)
			}
			// 睡眠定时：到点渐弱后暂停
			function sleepMenu() {
				uni.showActionSheet({
					itemList: ['关闭定时', '本曲播完后停止', '15 分钟', '30 分钟', '60 分钟', '90 分钟'],
					success: r => {
						const k = r.tapIndex
						if (k === 0) { clearSleepTimer(); uni.showToast({ title: '已关闭睡眠定时', icon: 'none' }) }
						else if (k === 1) setSleepTimer('track')
						else setSleepTimer([15, 30, 60, 90][k - 2])
					}
				})
			}
			function rateMenu() {
				const opts = [1, 1.25, 1.5, 2, 0.75]
				uni.showActionSheet({
					itemList: opts.map(v => v + ' 倍速'),
					success: r => { setRate(opts[r.tapIndex]); uni.showToast({ title: '已设为 ' + opts[r.tapIndex] + ' 倍速', icon: 'none' }) }
				})
			}

			// 下载：存到应用私有目录 _doc/Music/，文件名用「歌名 - 歌手」
			function downloadCur() {
				const c = cur.value
				if (!c || !c.src) { uni.showToast({ title: '这首歌还没有音源', icon: 'none' }); return }
				// #ifdef APP-PLUS
				const name = String(c.title + ' - ' + c.artist).replace(/[\\/:*?"<>|]/g, '_') + '.mp3'
				uni.showLoading({ title: '开始下载…' })
				const dl = plus.downloader.createDownload(c.src, { filename: '_doc/Music/' + name }, (d, status) => {
					uni.hideLoading()
					if (status === 200) uni.showToast({ title: '已下载：' + name, icon: 'none', duration: 2500 })
					else uni.showToast({ title: '下载失败（' + status + '）', icon: 'none' })
				})
				dl.start()
				// #endif
			}

			onMounted(() => {
				if (!playlists.value.length) plId.value = ''
				// 之前听过歌（队列里有音乐站的歌）就先看播放队列
				if (queueRows.value.length) listTab.value = 'queue'
			})

			return {
				SOURCES, state, kw, searching, results, srcCount, enabled, limits, playlists, hist,
				listTab, plId, lyricsOpen, busy,
				cur, playing, lyricLines, lyricIndex, lyInto, progPct, timeCur, timeDur, modeLabel, limitLabel, volPct, rateLabel, sleepLabel,
				queueRows, recentList, favList, curPl, showList, statusText, subActions, subActionLabel,
				srcShort, isCur, isFav, recentMeta, playRow, onSearch, useHist, clearHist, clearKw, onMore, toggleSrc, cycleLimit, favRow, favCur,
				onSubAction, rowMore, queueNext, queueRemove, openQueue, newPl, openPl, plMenu, plCardMore, addCurToPl, openLyrics, closeLyrics, reloadPlaylists,
				cycleMode, onSeek, barSeek, seekLine, onVol, toggleMute, changeSrc, downloadCur, sleepMenu, rateMenu,
				toggle, next, prev
			}
		}
	}
</script>

<style scoped>
	.ms-pane {
		display: flex; flex-direction: column;
		padding: 0 30rpx;
		position: relative;
	}

	/* 顶部 */
	.ms-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8rpx 4rpx 0;
		flex-shrink: 0;
	}
	.ms-brand { display: flex; flex-direction: column; flex: 1; overflow: hidden; padding-right: 20rpx; }
	.ms-logo { font-size: 44rpx; font-weight: 700; color: #ffffff; letter-spacing: 2rpx; }
	.ms-sub { font-size: 22rpx; color: #7a8193; margin-top: 6rpx; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-avatar {
		width: 92rpx; height: 92rpx; border-radius: 46rpx; display: flex; justify-content: center; align-items: center; flex-shrink: 0;
		background-image: linear-gradient(135deg, #7c6cff, #4f8cff);
	}
	.ms-avatar-txt { font-size: 30rpx; color: #ffffff; font-weight: 600; }

	/* 搜索 */
	.ms-search {
		display: flex; align-items: center; margin-top: 22rpx;
		background-color: #171a21; border-radius: 40rpx; padding: 6rpx 8rpx 6rpx 24rpx;
		border-width: 1rpx; border-color: #262a34; border-style: solid; flex-shrink: 0;
	}
	.ms-s-icon { width: 30rpx; height: 30rpx; position: relative; margin-right: 10rpx; flex-shrink: 0; }
	.ms-s-circle { width: 20rpx; height: 20rpx; border-radius: 10rpx; border-width: 2rpx; border-color: #6b7180; border-style: solid; }
	.ms-s-line { width: 12rpx; height: 2rpx; background-color: #6b7180; position: absolute; right: 0; bottom: 2rpx; transform: rotate(45deg); }
	.ms-input { flex: 1; height: 64rpx; font-size: 26rpx; color: #e8e8ee; }
	.ms-ph { color: #5a6070; }
	.ms-clear { font-size: 36rpx; color: #6b7180; padding: 0 14rpx; }
	.ms-go { display: flex; justify-content: center; align-items: center; padding: 0 26rpx; height: 60rpx; border-radius: 30rpx; background-color: #4b3fd0; }
	.ms-go-txt { font-size: 24rpx; color: #ffffff; line-height: 60rpx; }

	/* 搜索历史 */
	.ms-hist { margin-top: 14rpx; flex-shrink: 0; white-space: nowrap; }
	.ms-hist-in { display: flex; flex-direction: row; align-items: center; }
	.ms-hist-label { font-size: 21rpx; color: #5f6678; margin-right: 14rpx; flex-shrink: 0; }
	.ms-hist-chip { padding: 0 18rpx; height: 44rpx; border-radius: 22rpx; margin-right: 10rpx; background-color: #171a21; display: flex; align-items: center; justify-content: center; border-width: 1rpx; border-color: #242833; border-style: solid; }
	.ms-hist-txt { font-size: 21rpx; color: #b9c0d0; }
	.ms-hist-txt.dim { color: #5f6678; }

	/* 音源 chips */
	.ms-chips { margin-top: 16rpx; flex-shrink: 0; white-space: nowrap; }
	.ms-chips-in { display: flex; flex-direction: row; }
	.ms-chip {
		display: flex; flex-direction: row; align-items: center;
		padding: 0 20rpx; height: 52rpx; border-radius: 26rpx; margin-right: 12rpx;
		background-color: #171a21; border-width: 1rpx; border-color: #242833; border-style: solid;
	}
	.ms-chip.on { background-color: #2a2450; border-color: #5a4fd8; }
	.ms-chip-txt { font-size: 22rpx; color: #9aa0b2; }
	.ms-chip.on .ms-chip-txt { color: #d9d4ff; }
	.ms-chip-n { font-size: 20rpx; color: #7c6cff; margin-left: 8rpx; }

	/* 分区 */
	.ms-tabs { margin-top: 20rpx; flex-shrink: 0; display: flex; flex-direction: row; align-items: center; }
	.ms-tabs-in { display: flex; flex-direction: row; align-items: center; padding-right: 24rpx; }
	.ms-tab { flex: 1; text-align: center; font-size: 24rpx; color: #7a8193; padding: 8rpx 0; }
	.ms-tab.on { color: #ffffff; font-weight: 600; }
	.ms-tab-n { font-size: 18rpx; color: #7c6cff; margin-left: 4rpx; }
	.ms-pl-head { display: flex; flex-direction: row; align-items: center; margin-top: 12rpx; flex-shrink: 0; }
	.ms-pl-back { font-size: 24rpx; color: #b9a6ff; }
	.ms-pl-name { flex: 1; font-size: 24rpx; color: #e8e8ee; margin-left: 16rpx; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-pl-act { font-size: 22rpx; color: #b9a6ff; padding: 0 10rpx; }
	.ms-pl-cards { padding: 8rpx 0; }
	.ms-pl-card { padding: 26rpx 24rpx; border-radius: 22rpx; background-color: #171a21; margin-bottom: 16rpx; display: flex; flex-direction: column; }
	.ms-pl-card-name { font-size: 29rpx; color: #ffffff; font-weight: 600; }
	.ms-pl-card-sub { font-size: 21rpx; color: #7a8193; margin-top: 8rpx; }
	.ms-pl-empty { padding: 80rpx 0; display: flex; flex-direction: column; align-items: center; }
	.ms-pl-empty-t { font-size: 30rpx; color: #cfd3dd; }
	.ms-pl-empty-s { font-size: 22rpx; color: #6b7180; margin-top: 12rpx; text-align: center; }
	.ms-subbar { display: flex; flex-direction: row; align-items: center; margin-top: 10rpx; flex-shrink: 0; }
	.ms-status { flex: 1; font-size: 21rpx; color: #6b7180; margin: 4rpx 12rpx 4rpx 4rpx; lines: 2; }
	.ms-subbar-acts { display: flex; flex-direction: row; align-items: center; flex-shrink: 0; }
	.ms-subbar-act { font-size: 22rpx; color: #b9a6ff; padding: 6rpx 0 6rpx 14rpx; }

	/* 列表 */
	.ms-list { flex: 1; height: 0; }
	.ms-row { display: flex; flex-direction: row; align-items: center; padding: 14rpx 4rpx; }
	.ms-row.cur .ms-row-title { color: #b9a6ff; }
	.ms-row-idx { display: flex; width: 44rpx; flex-shrink: 0; justify-content: center; align-items: center; }
	.ms-row-num { font-size: 24rpx; color: #5a6070; }
	.ms-eq { display: flex; flex-direction: row; align-items: flex-end; height: 28rpx; }
	.ms-eq-bar { width: 6rpx; background-color: #7c6cff; margin-right: 4rpx; border-radius: 2rpx; animation: msEq 0.9s ease-in-out infinite; }
	.ms-eq-bar.b1 { height: 14rpx; }
	.ms-eq-bar.b2 { height: 26rpx; animation-delay: 0.2s; }
	.ms-eq-bar.b3 { height: 18rpx; animation-delay: 0.4s; }
	@keyframes msEq { 0% { transform: scaleY(0.5); } 50% { transform: scaleY(1); } 100% { transform: scaleY(0.5); } }
	.ms-cover { width: 84rpx; height: 84rpx; border-radius: 16rpx; flex-shrink: 0; }
	.ms-cover-ph { display: flex; background-color: #1f2430; justify-content: center; align-items: center; }
	.ms-cover-ph-txt { font-size: 24rpx; color: #5f6678; }
	.ms-row-info { flex: 1; margin-left: 18rpx; overflow: hidden; min-width: 0; }
	.ms-row-title { font-size: 27rpx; color: #e8e8ee; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-row-sub { display: flex; flex-direction: row; align-items: center; margin-top: 6rpx; }
	.ms-tag { font-size: 18rpx; color: #8f96a8; background-color: #1f2430; padding: 2rpx 10rpx; border-radius: 8rpx; margin-right: 10rpx; flex-shrink: 0; }
	.ms-tag.netease { color: #ff8a8a; }
	.ms-tag.qq { color: #7fd0ff; }
	.ms-tag.kuwo { color: #a8e6a1; }
	.ms-tag.joox { color: #ffcf6b; }
	.ms-tag.cur { color: #ffffff; background-color: #7c6cff; }
	.ms-q { font-size: 18rpx; color: #b9a6ff; border-width: 1rpx; border-color: #5a4fd8; padding: 0 8rpx; border-radius: 8rpx; margin-right: 10rpx; border-style: solid; flex-shrink: 0; }
	.ms-q.lossless { color: #ffb86b; border-color: #9a6a2a; }
	.ms-artist { font-size: 21rpx; color: #7a8193; flex: 1; min-width: 0; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-recent-txt { font-size: 19rpx; color: #5f6678; margin-top: 4rpx; }
	.ms-row-fav { display: flex; width: 64rpx; height: 64rpx; flex-shrink: 0; justify-content: center; align-items: center; }
	.ms-heart { font-size: 34rpx; color: #5a6070; }
	.ms-heart.on { color: #ff6b9d; }
	.ms-heart.big { font-size: 44rpx; }
	.ms-qbtns { display: flex; flex-direction: row; align-items: center; flex-shrink: 0; }
	.ms-qbtn { font-size: 20rpx; color: #b9a6ff; padding: 8rpx 14rpx; border-radius: 20rpx; border-width: 1rpx; border-color: #5a4fd8; border-style: solid; margin-left: 8rpx; }
	.ms-qbtn.del { color: #8f96a8; border-color: #2a2e3a; }
	.ms-qbtn.fav { color: #6b7180; border-color: transparent; padding: 8rpx 4rpx; margin-left: 0; font-size: 30rpx; line-height: 1; }
	.ms-qbtn.fav.on { color: #ff6b9d; }
	.ms-hint { padding: 20rpx 0; }
	.ms-hint-txt { font-size: 22rpx; color: #7a8193; }
	.ms-bottom-space { height: 24rpx; }

	/* 正在播放条 */
	.ms-now {
		margin-top: 10rpx; margin-bottom: 16rpx; flex-shrink: 0;
		display: flex; flex-direction: row; align-items: center;
		height: 120rpx; padding: 0 8rpx 0 14rpx; border-radius: 60rpx;
		background-color: rgba(23, 26, 33, 0.96); border-width: 1rpx; border-color: #2a2e3a; border-style: solid;
		box-shadow: 0 10rpx 30rpx rgba(0, 0, 0, 0.5);
	}
	.ms-now-cover { width: 92rpx; height: 92rpx; border-radius: 46rpx; flex-shrink: 0; }
	.ms-now-info { display: flex; flex-direction: column; justify-content: center; min-width: 0; flex: 1; margin: 0 10rpx; overflow: hidden; }
	.ms-now-title { font-size: 25rpx; color: #ffffff; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-now-artist { font-size: 20rpx; color: #7a8193; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-prog-hit { padding: 10rpx 0 6rpx; }
	.ms-prog-track { height: 4rpx; background-color: #2a2e3a; border-radius: 2rpx; overflow: hidden; }
	.ms-prog-in { height: 4rpx; background-color: #7c6cff; border-radius: 2rpx; }
	.ms-now-btn { display: flex; justify-content: center; align-items: center; width: 56rpx; height: 64rpx; flex-shrink: 0; }
	.ms-q-ico { display: flex; flex-direction: column; justify-content: center; align-items: center; width: 30rpx; }
	.ms-q-bar { width: 26rpx; height: 3rpx; background-color: #cfd3dd; border-radius: 2rpx; margin: 3rpx 0; }
	.ms-ico { display: flex; flex-direction: row; align-items: center; justify-content: center; width: 44rpx; height: 44rpx; }
	.ms-ico-tri { font-size: 22rpx; color: #cfd3dd; line-height: 1; }
	.ms-ico-tri.rev { margin-left: 2rpx; }
	.ms-ico-bar { width: 5rpx; height: 22rpx; background-color: #cfd3dd; border-radius: 2rpx; }
	.ms-ico.big { width: 56rpx; height: 56rpx; }
	.ms-ico.big .ms-ico-tri { font-size: 30rpx; }
	.ms-ico.big .ms-ico-bar { width: 6rpx; height: 28rpx; }
	.ms-now-play {
		display: flex; justify-content: center; align-items: center; flex-shrink: 0;
		width: 80rpx; height: 80rpx; border-radius: 40rpx; background-color: #7c6cff;
		margin: 0 4rpx;
	}
	.ms-tri { font-size: 30rpx; color: #ffffff; line-height: 1; margin-left: 6rpx; }
	.ms-tri.big { font-size: 44rpx; }
	.ms-pause { display: flex; flex-direction: row; }
	.ms-pbar { width: 8rpx; height: 28rpx; background-color: #ffffff; border-radius: 3rpx; margin: 0 5rpx; }
	.ms-now-lrc { font-size: 22rpx; color: #b9a6ff; padding: 10rpx 10rpx 10rpx 6rpx; }

	/* 歌词全屏 */
	.ms-lyrics {
		position: absolute; left: 0; right: 0; top: 0; bottom: 0; z-index: 50;
		background-image: linear-gradient(160deg, #1a1630, #0f1115 70%);
		display: flex; flex-direction: column; padding: 0 32rpx;
	}
	.ms-ly-head { display: flex; flex-direction: row; align-items: center; padding: 28rpx 0 16rpx; }
	.ms-ly-disc { width: 110rpx; height: 110rpx; border-radius: 55rpx; overflow: hidden; flex-shrink: 0; animation: msSpin 18s linear infinite; }
	.ms-ly-disc.paused { animation-play-state: paused; }
	@keyframes msSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
	.ms-ly-cover { width: 110rpx; height: 110rpx; border-radius: 55rpx; }
	.ms-ly-meta { flex: 1; margin-left: 20rpx; display: flex; flex-direction: column; }
	.ms-ly-title { font-size: 32rpx; color: #ffffff; font-weight: 600; lines: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
	.ms-ly-artist { font-size: 24rpx; color: #9aa0b2; margin-top: 6rpx; }
	.ms-ly-tip { font-size: 20rpx; color: #5f6678; margin-top: 8rpx; }
	.ms-ly-close { font-size: 48rpx; color: #7a8193; padding: 0 10rpx; }
	.ms-ly-scroll { flex: 1; height: 0; }
	.ms-ly-pad { height: 180rpx; }
	.ms-ly-line { padding: 14rpx 0; display: flex; justify-content: center; }
	.ms-ly-txt { font-size: 30rpx; color: #4d5364; line-height: 1.5; text-align: center; }
	.ms-ly-line.on .ms-ly-txt {
		color: #ffffff; font-size: 36rpx; font-weight: 600;
		text-shadow: 0 0 14rpx #7c6cff, 0 0 30rpx rgba(124, 108, 255, 0.6);
	}
	.ms-ly-line.past .ms-ly-txt { color: #6f7588; }
	.ms-ly-empty { padding: 200rpx 0; }
	.ms-ly-empty-txt { font-size: 26rpx; color: #5f6678; text-align: center; }
	.ms-slider { margin: 0 10rpx; flex-shrink: 0; }
	.ms-ly-time { display: flex; flex-direction: row; justify-content: space-between; padding: 0 20rpx; }
	.ms-time-txt { font-size: 20rpx; color: #6b7180; }
	.ms-vol { display: flex; flex-direction: row; align-items: center; padding: 4rpx 10rpx 0; flex-shrink: 0; }
	.ms-vol-txt { font-size: 22rpx; color: #b9a6ff; padding: 0 10rpx; width: 70rpx; }
	.ms-vol-slider { flex: 1; margin: 0; }
	.ms-ly-ctrl { display: flex; flex-direction: row; align-items: center; justify-content: center; padding: 16rpx 0 6rpx; flex-shrink: 0; }
	.ms-ctl { display: flex; justify-content: center; align-items: center; width: 96rpx; height: 96rpx; flex-shrink: 0; }
	.ms-ctl-txt { font-size: 22rpx; color: #b9a6ff; border-width: 1rpx; border-color: #5a4fd8; padding: 4rpx 14rpx; border-radius: 20rpx; border-style: solid; }
	.ms-ctl-play { display: flex; justify-content: center; align-items: center; flex-shrink: 0; width: 110rpx; height: 110rpx; border-radius: 55rpx; background-color: #7c6cff; margin: 0 20rpx; }
	.ms-ly-acts { display: flex; flex-direction: row; justify-content: center; padding: 8rpx 0; flex-shrink: 0; }
	.ms-act { font-size: 23rpx; color: #cfd3dd; background-color: #1f2430; padding: 12rpx 24rpx; border-radius: 30rpx; margin: 0 10rpx; }
	.ms-ly-acts:last-child { padding-bottom: 36rpx; }

	/* 弹层 */
	.ms-mask { position: absolute; left: 0; right: 0; top: 0; bottom: 0; z-index: 60; background-color: rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; justify-content: flex-end; }
	.ms-sheet { background-color: #171a21; border-top-left-radius: 32rpx; border-top-right-radius: 32rpx; padding: 30rpx 30rpx 50rpx; display: flex; flex-direction: column; }
	.ms-sheet-title { font-size: 30rpx; color: #ffffff; font-weight: 600; margin-bottom: 16rpx; }
	.ms-sheet-scroll { max-height: 600rpx; }
	.ms-sheet-row { display: flex; flex-direction: row; align-items: center; padding: 24rpx 8rpx; border-bottom-width: 1rpx; border-bottom-color: #242833; border-style: solid; }
	.ms-sheet-txt { font-size: 27rpx; color: #e8e8ee; flex: 1; }
	.ms-sheet-sub { font-size: 22rpx; color: #7a8193; }
	.ms-sheet-cancel { font-size: 27rpx; color: #b9a6ff; text-align: center; padding: 24rpx 0 0; }
</style>
