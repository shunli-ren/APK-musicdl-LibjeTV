<template>
	<view class="page">
		<view class="status-bar"></view>

		<view class="nav">
			<view class="back" @click="back">
				<view class="chev"></view>
			</view>
			<text class="nav-title">我的</text>
			<view class="nav-right"></view>
		</view>

		<scroll-view scroll-y class="content">
			<view class="profile">
				<view class="avatar">
					<text class="avatar-txt">我</text>
				</view>
				<view class="profile-info">
					<text class="nickname">本地听众</text>
					<text class="profile-sub">收藏 {{ favSongs.length }} 首 · 最近播放 {{ hisSongs.length }} 首 · 在线歌单 {{ onlineSongs.length }} 首</text>
				</view>
			</view>

			<!-- 听歌统计入口 -->
			<view class="stat-card" @click="openStats">
				<view class="stat-ico">
					<view class="stat-bar b1"></view>
					<view class="stat-bar b2"></view>
					<view class="stat-bar b3"></view>
				</view>
				<view class="stat-info">
					<text class="stat-title">听歌统计</text>
					<text class="stat-sub">{{ statTip }}</text>
				</view>
				<text class="stat-arrow">›</text>
			</view>

			<!-- 在线音乐源 -->
			<view class="block" style="margin-top: 6rpx;">
				<view class="block-head">
					<text class="block-title">设置 · 在线音乐源</text>
					<text class="block-action" @click="openSource">{{ sourceConf.enabled ? '已启用' : '已关闭' }} · 配置</text>
				</view>
				<view class="setting-note">
					<text class="note-txt">{{ sourceTip }}</text>
				</view>
			</view>

			<!-- 网络书源 -->
			<view class="block" style="margin-top: 6rpx;">
				<view class="block-head">
					<text class="block-title">设置 · 网络书源</text>
					<text class="block-action" @click="openBookSrc">{{ srcConf.name }} · 配置</text>
				</view>
				<view class="setting-note">
					<text class="note-txt">{{ bookSrcTip }}</text>
				</view>
			</view>

			<!-- 资源库：内置点播 / 电影 / 视频 / 书源 / MV 音源 -->
			<view class="block" style="margin-top: 6rpx;">
				<view class="block-head">
					<text class="block-title">资源库 · 内置源</text>
					<text class="block-action" @click="libResetAll">恢复内置</text>
				</view>
				<view class="lib-wrap">
					<view v-for="l in libs" :key="l.id" class="lib-row" @click="openLib(l.id)">
						<view class="lib-ico"><text class="lib-ico-txt">{{ l.tag.slice(0, 1) }}</text></view>
						<view class="lib-main">
							<text class="lib-name">{{ l.title }}</text>
							<text class="lib-sub">{{ l.tag }} · {{ l.desc }}</text>
						</view>
						<text class="lib-count" :class="{ dim: !l.on }">{{ l.on }}/{{ l.total }}</text>
						<text class="lib-arrow">›</text>
					</view>
				</view>
				<view class="setting-note">
					<text class="note-txt">点进任意一类可逐条开关。点播 / 电影源同时作用于「影视」页，书源作用于书架搜书，MV 音源作用于在线音乐取流。</text>
				</view>
			</view>

			<view class="block">
				<view class="block-head">
					<text class="block-title">本地音乐</text>
					<view class="head-actions">
						<text class="block-action" @click="scanLocal">扫描目录</text>
						<view class="import-btn" @click="importLocal">
							<text class="import-txt">＋ 导入</text>
						</view>
					</view>
				</view>

				<!-- 一键全盘扫描 -->
				<view class="all-scan" @click="scanAll">
					<view class="as-ico">
						<view class="as-ring"></view>
						<view class="as-dot"></view>
					</view>
					<view class="as-text">
						<text class="as-title">一键添加全部音乐 · 扫描全盘</text>
						<text class="as-sub">{{ scanSub }}</text>
					</view>
					<text class="as-arrow">›</text>
				</view>

				<view class="note-txt" style="padding: 0 34rpx 22rpx;">导入和扫到的歌会显示在首页「本地音乐」里，收藏和最近播放在首页对应标签里看</view>
			</view>

			<!-- 设置 -->
			<view class="block">
				<view class="block-head">
					<text class="block-title">歌词识别设置</text>
					<text class="block-action" @click="openSettings">配置</text>
				</view>
				<view class="setting-note">
					<text class="note-txt">{{ hasKey ? '已配置：' + asrConf.model : '未配置 API，识别歌词前需要先填地址和 Key' }}</text>
				</view>
			</view>

			<view class="space"></view>
		</scroll-view>

		<!-- 设置弹层 -->
		<view v-if="showSettings" class="sheet-mask" @click="showSettings = false">
			<view class="sheet" @click.stop>
				<view class="sheet-head">
					<text class="sheet-title">歌词识别设置</text>
					<text class="sheet-close" @click="showSettings = false">×</text>
				</view>
				<view class="sheet-body">
					<view class="form-item">
						<text class="form-label">接口地址（OpenAI 兼容）</text>
						<input class="form-input" v-model="form.base"
							placeholder="https://api.siliconflow.cn/v1/audio/transcriptions" placeholder-class="form-ph" />
					</view>
					<view class="form-item">
						<text class="form-label">模型名</text>
						<input class="form-input" v-model="form.model"
							placeholder="whisper-1 / FunAudioLLM/SenseVoiceSmall" placeholder-class="form-ph" />
					</view>
					<view class="form-item">
						<text class="form-label">API Key</text>
						<input class="form-input" v-model="form.key" placeholder="sk-xxxxxx" placeholder-class="form-ph"
							password />
					</view>
					<view class="form-item">
						<text class="form-label">识别语言</text>
						<view class="lang-row">
							<text v-for="l in LANGS" :key="l.v" class="lang-chip" :class="{ on: form.language === l.v }"
								@click="form.language = l.v">{{ l.t }}</text>
						</view>
					</view>
					<view class="form-tip">
						<text class="tip-txt">支持 OpenAI Whisper、硅基流动、Groq 等兼容接口。Key 只存在本机，不会上传。语言建议选「自动」，中英混杂的歌也能认。</text>
					</view>
					<view class="save-btn" @click="saveSettings">
						<text class="save-txt">保存</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 音乐源设置弹层 -->
		<view v-if="showSource" class="sheet-mask" @click="showSource = false">
			<view class="sheet" @click.stop>
				<view class="sheet-head">
					<text class="sheet-title">在线音乐源</text>
					<text class="sheet-close" @click="showSource = false">×</text>
				</view>
				<view class="sheet-body">
					<view class="form-item">
						<view class="switch-row" @touchstart="tapStart" @touchend="(e) => tapEnd(toggleSrcOn, e)">
							<text class="form-label">启用在线音源</text>
							<view class="tg" :class="{ on: srcForm.enabled }"><view class="tg-knob"></view></view>
						</view>
					</view>
					<view class="form-item">
						<text class="form-label">音源</text>
						<view class="lang-row wrap">
							<text v-for="s in SOURCES" :key="s.v" class="lang-chip src-chip"
								:class="{ on: srcForm.source === s.v }" @click="srcForm.source = s.v">{{ s.t }}</text>
						</view>
					</view>
					<view class="form-item">
						<text class="form-label">音质</text>
						<view class="lang-row">
							<text v-for="b in BRS" :key="b" class="lang-chip"
								:class="{ on: srcForm.br === b }" @click="srcForm.br = b">{{ b }}kbps</text>
						</view>
					</view>
					<view class="form-item">
						<text class="form-label">接口地址</text>
						<input class="form-input" v-model="srcForm.base" placeholder="https://music-api.gdstudio.xyz/api.php"
							placeholder-class="form-ph" />
					</view>
					<view class="form-tip">
						<text class="tip-txt">已预置一个可直接用的聚合接口，默认「网易云」。它只做搜索与取流，歌曲版权归各平台，请自行确认使用范围。接口不稳时可在上面换成其它兼容地址。</text>
					</view>
					<view class="test-row">
						<view class="test-btn" @click="testSource">
							<text class="test-txt">{{ testing ? '测试中…' : '测试连接' }}</text>
						</view>
					</view>
					<view class="save-btn" @click="saveSource">
						<text class="save-txt">保存并生效</text>
					</view>
				</view>
			</view>
		</view>
		<!-- 书源设置弹层 -->
		<view v-if="showBookSrc" class="sheet-mask" @click="showBookSrc = false">
			<view class="sheet" @click.stop>
				<view class="sheet-head">
					<text class="sheet-title">网络书源</text>
					<text class="sheet-close" @click="showBookSrc = false">×</text>
				</view>
				<view class="sheet-body">
					<view class="form-item">
						<text class="form-label">书源名称</text>
						<input class="form-input" v-model="bsForm.name" placeholder="笔趣阁"
							placeholder-class="form-ph" />
					</view>
					<view class="form-item">
						<text class="form-label">站点地址</text>
						<input class="form-input" v-model="bsForm.base" placeholder="https://www.biquge5200.cc"
							placeholder-class="form-ph" />
					</view>
					<view class="form-item">
						<text class="form-label">搜索路径</text>
						<input class="form-input" v-model="bsForm.searchPath"
							placeholder="/modules/article/search.php?searchkey=" placeholder-class="form-ph" />
					</view>
					<view class="form-tip">
						<text class="tip-txt">已预置好一个可用书源（笔趣阁，GBK 编码，App 端自动按 GB18030 解码）。书架页搜索栏输入书名 / 作者即可搜，点「加入」会把整本书的全部章节下载成本地 txt 放进书架，直接能读。</text>
					</view>
					<view class="test-row">
						<view class="test-btn" @click="testBookSrcNow">
							<text class="test-txt">{{ bsTesting ? '测试中…' : '测试连接' }}</text>
						</view>
					</view>
					<view class="save-btn" @click="saveBookSrcConf">
						<text class="save-txt">保存并生效</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 资源库配置弹层 -->
		<view v-if="libOpen" class="sheet-mask" @click="libOpen = false">
			<view class="sheet" @click.stop>
				<view class="sheet-head">
					<text class="sheet-title">{{ libMeta.title }}</text>
					<text class="sheet-close" @click="libOpen = false">×</text>
				</view>
				<view class="sheet-body">
					<view class="lib-cap">
						<text class="tip-txt">{{ libMeta.tag }} · {{ libMeta.desc }}，共 {{ libItems.length }} 个，已开 {{ libOnCount }} 个</text>
					</view>
					<view v-for="it in libItems" :key="it.key" class="src-row" @touchstart="tapStart" @touchend="(e) => tapEnd(() => toggleLib(it), e)">
						<view class="src-info">
							<text class="src-name">{{ it.name }}</text>
							<text class="src-url">{{ it.url || it.base || '' }}</text>
							<text v-if="it.note" class="src-note">{{ it.note }}</text>
						</view>
						<view class="tg" :class="{ on: it.enabled }"><view class="tg-knob"></view></view>
					</view>
					<view class="test-row">
						<view class="test-btn" @touchstart="tapStart" @touchend="(e) => tapEnd(libAllOn, e)"><text class="test-txt">全部开启</text></view>
					</view>
					<view class="save-btn" @touchstart="tapStart" @touchend="(e) => tapEnd(libResetOne, e)"><text class="save-txt">恢复本库默认</text></view>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
	import { songs } from '@/utils/data.js'
	import { state, initPlayer, playList, toggleFavorite, removeTrack, addTrack } from '@/store/player.js'
	import {
		getLocalSongs, addLocalSong, removeLocalSong, pickLocalFilesH5, pickAudioApp,
		scanDocMusic, importScanned, pairLyrics, docDirHint, updateLocalSong,
		scanDeviceMusic, importAllH5
	} from '@/utils/localMusic.js'
	import { getAsrConf, saveAsrConf, hasAsrKey, recogniseLyrics, probeDuration } from '@/utils/asr.js'
	import { statsSummary, formatDuration } from '@/utils/stats.js'
	import { getSourceConf, saveSourceConf, testSource as pingSource, SOURCES, loadOnlineSongs } from '@/utils/source.js'
	import { getBookSrc, saveBookSrc, testBookSrc as pingBookSrc } from '@/utils/bookSource.js'
	import { libSummary, getLib, setLibEnabled, resetLib, resetAllLibs, LIB_META } from '@/utils/libs.js'
	import { computed, ref, reactive } from 'vue'

	export default {
		setup() {
			initPlayer()
			const localSongs = ref(getLocalSongs())
			const onlineSongs = ref(loadOnlineSongs())
			const showSettings = ref(false)
			const form = reactive(getAsrConf())
			const LANGS = [
				{ v: '', t: '自动' },
				{ v: 'zh', t: '中文' },
				{ v: 'en', t: '英文' },
				{ v: 'ja', t: '日文' }
			]
			const asrConf = computed(() => getAsrConf())
			const hasKey = computed(() => hasAsrKey())

			const lookup = id => {
				const all = localSongs.value.concat(onlineSongs.value, songs)
				return all.find(s => s.id === id)
			}
			const favSongs = computed(() => state.favorites.map(lookup).filter(Boolean))
			const hisSongs = computed(() => state.history.map(lookup).filter(Boolean))

			const scanSub = computed(() => {
				// #ifdef APP-PLUS
				return '扫描手机存储里所有 mp3 / wav / m4a / flac，同名 .lrc 自动配对，重复的不再加'
				// #endif
				return '电脑上选一个音乐文件夹（含子目录），一次把里面的歌全加进来'
			})

			const statTip = ref('')

			// ---- 在线音乐源 ----
			const showSource = ref(false)
			const sourceConf = ref(getSourceConf())
			const srcForm = reactive(Object.assign({}, getSourceConf()))
			const testing = ref(false)
			const BRS = [128, 192, 320]
			const sourceTip = computed(() => {
				const c = sourceConf.value
				const hit = SOURCES.find(s => s.v === c.source)
				if (!c.enabled) return '已关闭，主页搜索只搜本地音乐'
				return `当前：${hit ? hit.t : c.source} · ${c.br}kbps · 主页搜索框会同时搜在线曲库，点结果加进播放列表`
			})

			// ---- 网络书源 ----
			const showBookSrc = ref(false)
			const srcConf = ref(getBookSrc())
			const bsForm = reactive(Object.assign({}, getBookSrc()))
			const bsTesting = ref(false)
			const bookSrcTip = computed(() => {
				const c = srcConf.value
				return `当前：${c.name} · ${String(c.base).replace(/^https?:\/\//, '')} · 书架页可搜书名 / 作者`
			})
			function openBookSrc() {
				Object.assign(bsForm, getBookSrc())
				showBookSrc.value = true
			}
			function saveBookSrcConf() {
				if (!String(bsForm.base || '').trim()) {
					uni.showToast({ title: '站点地址不能空着', icon: 'none' })
					return
				}
				srcConf.value = saveBookSrc({
					name: String(bsForm.name || '').trim() || '书源',
					base: String(bsForm.base || '').trim(),
					searchPath: String(bsForm.searchPath || '').trim() || '/modules/article/search.php?searchkey='
				})
				showBookSrc.value = false
				uni.showToast({ title: '书源已保存', icon: 'none' })
			}
			async function testBookSrcNow() {
				if (bsTesting.value) return
				bsTesting.value = true
				// 测试时先临时套用表单，测完还原
				const old = getBookSrc()
				saveBookSrc({ base: String(bsForm.base || '').trim() || old.base })
				try {
					const r = await pingBookSrc()
					uni.showModal({
						title: r.ok ? '书源可用' : '书源不通',
						content: r.msg,
						showCancel: false
					})
				} catch (e) {
					uni.showModal({ title: '书源不通', content: String(e && e.message ? e.message : e), showCancel: false })
				} finally {
					saveBookSrc(old)
					bsTesting.value = false
				}
			}

			// ---- 资源库（内置源） ----
			// 第三屏「刷视频」已下线，视频源库没有消费方，入口一并摘掉
			const libShown = () => libSummary().filter((l) => l.id !== 'video')
			const libs = ref(libShown())
			const libOpen = ref(false)
			const libId = ref('vod')
			const libItems = ref([])
			const libMeta = computed(() => LIB_META[libId.value] || { title: '资源库', tag: '', desc: '' })
			const libOnCount = computed(() => libItems.value.filter((x) => x.enabled).length)
			function reloadLibs() {
				libs.value = libShown()
			}
			function openLib(id) {
				if (!LIB_META[id]) return
				libId.value = id
				libItems.value = getLib(id)
				libOpen.value = true
			}
			// 这台机器上 WebView 的 click 事件在弹层里经常收不到（顶部圆点当初也是靠 touch 才点得动），
			// 所以弹层内的按钮统一改成「按下 - 抬起」自己判定轻点，不再依赖 click。
			let _tap = null
			function tapStart(e) {
				const t = (e.touches && e.touches[0]) || {}
				_tap = { x: Number(t.clientX) || 0, y: Number(t.clientY) || 0, at: Date.now() }
			}
			function tapEnd(fn, e) {
				const t = _tap
				_tap = null
				if (!t) return
				const p = (e.changedTouches && e.changedTouches[0]) || {}
				if (Math.abs((Number(p.clientX) || 0) - t.x) > 26) return
				if (Math.abs((Number(p.clientY) || 0) - t.y) > 26) return
				if (Date.now() - t.at > 800) return
				fn()
			}
			function toggleSrcOn() {
				srcForm.enabled = !srcForm.enabled
			}
			function toggleLib(it, e) {
				// 原来用原生 <switch>：它在 position:fixed 弹层里位置算错（开关画到面板外面去了，
				// 手指点到的位置没有控件），所以整行改成可点 + 纯 CSS 开关。
				// 注意：app 端的 click 事件也带 detail（里面只有坐标，没有 value），
				// 只有 detail.value 是布尔值时才当成 switch 的 change 事件用。
				const v = e && e.detail ? e.detail.value : undefined
				const on = typeof v === 'boolean' ? v : !it.enabled
				libItems.value = setLibEnabled(libId.value, it.key, on)
				reloadLibs()
				if (libId.value === 'book') srcConf.value = getBookSrc()
			}
			function libAllOn() {
				getLib(libId.value).forEach((it) => setLibEnabled(libId.value, it.key, true))
				libItems.value = getLib(libId.value)
				reloadLibs()
				if (libId.value === 'book') srcConf.value = getBookSrc()
			}
			function libResetOne() {
				libItems.value = resetLib(libId.value)
				reloadLibs()
				if (libId.value === 'book') srcConf.value = getBookSrc()
				uni.showToast({ title: '已恢复本库默认', icon: 'none' })
			}
			function libResetAll() {
				resetAllLibs()
				libItems.value = getLib(libId.value)
				reloadLibs()
				srcConf.value = getBookSrc()
				uni.showToast({ title: '已恢复全部内置源', icon: 'none' })
			}

			return {
				state, localSongs, showSettings, form, asrConf, hasKey,
				favSongs, hisSongs, onlineSongs, dirHint: docDirHint(), scanSub, LANGS, statTip,
				showSource, sourceConf, srcForm, testing, BRS, SOURCES, sourceTip,
				showBookSrc, srcConf, bsForm, bsTesting, bookSrcTip,
				openBookSrc, saveBookSrcConf, testBookSrcNow,
				libs, libOpen, libId, libItems, libMeta, libOnCount,
				openLib, toggleLib, libAllOn, libResetOne, libResetAll,
				tapStart, tapEnd, toggleSrcOn
			}
		},
		onLoad(options) {
			if (options && options.settings) this.openSettings()
			// 临时自检：自动打开视频源库弹层，并在 5 秒后点一次「全部开启」
			setTimeout(() => { this.openLib('vod') }, 1600)
			setTimeout(() => { this.libAllOn(); uni.showToast({ title: '自检：已全部开启', icon: 'none' }) }, 6000)
		},
		onShow() {
			this.refresh()
		},
		methods: {
			back() { uni.navigateBack() },
			refresh() {
				this.localSongs = getLocalSongs()
				this.onlineSongs = loadOnlineSongs()
				this.srcConf = getBookSrc()
				this.libs = libSummary().filter((l) => l.id !== 'video')
				const sm = statsSummary()
				this.statTip = sm.plays
					? `今日 ${formatDuration(sm.today)} · 累计 ${formatDuration(sm.totalSec)}`
					: '还没开始记录，听一首歌就开始统计'
			},
			openStats() {
				const now = Date.now()
				if (now - (this.navLockAt || 0) < 700) return
				this.navLockAt = now
				uni.navigateTo({
					url: '/pages/stats/stats',
					animationType: 'none',
					animationDuration: 0,
					fail: e => {
						this.navLockAt = 0
						const msg = (e && e.errMsg) || ''
						if (/locked|navigating|in progress/i.test(msg)) return
						uni.showToast({ title: '进统计页失败：' + msg, icon: 'none' })
					}
				})
			},
			sessionTip(s) {
				return s.session ? '仅本次会话有效（H5 预览）' : '已存入本地'
			},
			importLocal() {
				// #ifdef APP-PLUS
				const ok = pickAudioApp(song => {
					if (!song) return
					addLocalSong(song)
					this.refresh()
					uni.showToast({
						title: song.lrc ? '已导入并配上歌词：' + song.title : '已导入：' + song.title,
						icon: 'none'
					})
				})
				if (!ok) uni.showToast({ title: '当前环境不支持选择文件', icon: 'none' })
				// #endif
				// #ifndef APP-PLUS
				pickLocalFilesH5(songs => {
					if (!songs || !songs.length) return
					let withLrc = 0
					songs.forEach(s => {
						if (s.lrc) withLrc++
						addLocalSong(s)
					})
					this.refresh()
					uni.showToast({
						title: withLrc
							? `已加入 ${songs.length} 首，其中 ${withLrc} 首自动配上歌词`
							: `已加入 ${songs.length} 首（再选一次同名 .lrc 会自动配对）`,
						icon: 'none',
						duration: 2600
					})
				})
				// #endif
			},
			scanLocal() {
				scanDocMusic(files => {
					if (!files.audios.length) {
						uni.showToast({ title: '没找到音频，请放进 ' + this.dirHint, icon: 'none', duration: 3000 })
						return
					}
					importScanned(files, n => {
						// 音频入库后再给已有的歌补一遍同名歌词
						pairLyrics(files, m => {
							this.refresh()
							const msg = n > 0
								? `新增 ${n} 首${m ? '，' + m + ' 首配上歌词' : ''}`
								: (m ? `${m} 首歌补上了歌词` : '都已存在')
							uni.showToast({ title: msg, icon: 'none', duration: 2600 })
						})
					})
				})
			},
			// 一键全盘扫描：手机扫整个存储，电脑选一个文件夹
			scanAll() {
				// #ifdef APP-PLUS
				uni.showLoading({ title: '正在扫描全盘音乐…', mask: true })
				scanDeviceMusic(files => {
					uni.hideLoading()
					if (!files.audios.length) {
						uni.showToast({ title: '全盘没扫到音频文件，确认已授予存储权限', icon: 'none', duration: 3000 })
						return
					}
					uni.showLoading({ title: '正在导入 ' + files.audios.length + ' 首…', mask: true })
					importScanned(files, n => {
						pairLyrics(files, m => {
							uni.hideLoading()
							this.refresh()
							uni.showToast({
								title: `扫到 ${files.audios.length} 首，新增 ${n} 首${m ? '，' + m + ' 首配上歌词' : ''}`,
								icon: 'none',
								duration: 3000
							})
						})
					})
				})
				// #endif
				// #ifndef APP-PLUS
				importAllH5(songs => {
					if (!songs || !songs.length) {
						uni.showToast({ title: '这个文件夹里没找到音频文件', icon: 'none' })
						return
					}
					let withLrc = 0
					songs.forEach(s => {
						if (s.lrc) withLrc++
						addLocalSong(s)
					})
					this.refresh()
					uni.showToast({
						title: `已添加 ${songs.length} 首${withLrc ? '，' + withLrc + ' 首自带歌词' : ''}`,
						icon: 'none',
						duration: 3000
					})
				})
				// #endif
			},
			openPlayer() {
				const now = Date.now()
				if (now - (this.navLockAt || 0) < 700) return
				this.navLockAt = now
				uni.navigateTo({
					url: '/pages/player/player',
					fail: e => {
						this.navLockAt = 0
						const msg = (e && e.errMsg) || ''
						if (/locked|navigating|in progress/i.test(msg)) return
						uni.showToast({ title: '进播放页失败：' + msg, icon: 'none' })
					}
				})
			},
			playLocal(i) {
				playList(this.localSongs.slice(), i)
				this.openPlayer()
			},
			// 收藏/最近播放里点歌同样只插进现有队列，不重建整条队列
			playFav(i) {
				const s = this.favSongs[i]
				if (!s) return
				addTrack(s, true)
				this.openPlayer()
			},
			playHis(i) {
				const s = this.hisSongs[i]
				if (!s) return
				addTrack(s, true)
				this.openPlayer()
			},
			// ---- 在线歌单 ----
			playOnline(i) {
				// 只把这一首插进现有队列，不顶掉正在听的歌单
				const s = this.onlineSongs[i]
				if (!s) return
				addTrack(s, true)
				this.openPlayer()
			},
			onCoverErr(s) {
				// 保留地址，换页/重进会重新尝试加载；这里什么都不做
			},
			isFav(id) {
				return state.favorites.indexOf(id) > -1
			},
			favOnline(s) {
				toggleFavorite(s.id)
				uni.showToast({ title: this.isFav(s.id) ? '已收藏' : '已取消收藏', icon: 'none' })
			},
			delOnline(s) {
				uni.showModal({
					title: '从在线歌单移除',
					content: `把「${s.title}」从在线歌单和播放队列里移掉？`,
					success: res => {
						if (res.confirm) {
							removeTrack(s.id)
							this.onlineSongs = loadOnlineSongs()
						}
					}
				})
			},
			delSong(s) {
				uni.showModal({
					title: '删除本地音乐',
					content: `从曲库移除「${s.title}」？文件本身不会被删除。`,
					success: res => {
						if (res.confirm) {
							removeLocalSong(s.id)
							uni.removeStorageSync('muse_lrc_' + s.id)
							this.refresh()
						}
					}
				})
			},
			unfav(id) {
				toggleFavorite(id)
			},
			clearHis() {
				this.state.history = []
				uni.removeStorageSync('muse_history')
			},
			recognise(song) {
				this.runAsr(song, false)
			},
			async runAsr(song, force) {
				if (this._asrBusy) {
					uni.showToast({ title: '正在识别，请稍候', icon: 'none' })
					return
				}
				if (!hasAsrKey()) {
					uni.showModal({
						title: '先配置识别服务',
						content: '识别歌词需要调用语音识别接口，请先填 API 地址和 Key。支持 OpenAI Whisper、硅基流动等。',
						confirmText: '去配置',
						success: res => { if (res.confirm) this.openSettings() }
					})
					return
				}
				this._asrBusy = true
				uni.showLoading({ title: '识别中…', mask: true })
				try {
					// 时长优先取正在播放的这首，否则临时探一次，纯文本兜底时要用
					let duration = 0
					const cur = this.state.list[this.state.index]
					if (cur && cur.id === song.id && this.state.duration > 0) {
						duration = this.state.duration
					} else {
						duration = await probeDuration(song.src)
					}
					const res = await recogniseLyrics(song.src, duration, { force })
					updateLocalSong(song.id, { lrc: res.lrc, lyricText: res.text || '' })
					uni.setStorageSync('muse_lrc_' + song.id, res.lrc)
					this.refresh()
					uni.hideLoading()
					uni.showToast({
						title: res.mode === 'segment'
							? '识别完成 · ' + res.lines + ' 句'
							: '只拿到纯文本，时间轴已按时长均分',
						icon: 'none'
					})
				} catch (e) {
					uni.hideLoading()
					// 文件超过 25MB：先让用户决定是否强行上传，不直接判死刑
					if (e.code === 'TOO_LARGE' && !force) {
						this._asrBusy = false
						const go = await new Promise(resolve => {
							uni.showModal({
								title: '文件偏大',
								content: e.message + '，识别大概率会失败。仍要试一下吗？',
								confirmText: '仍要识别',
								success: r => resolve(!!r.confirm),
								fail: () => resolve(false)
							})
						})
						if (go) this.runAsr(song, true)
						return
					}
					uni.showModal({
						title: '识别失败',
						content: e.message || '未知错误',
						showCancel: false
					})
				} finally {
					this._asrBusy = false
					uni.hideLoading()
				}
			},
			openSettings() {
				Object.assign(this.form, getAsrConf())
				this.showSettings = true
			},
			saveSettings() {
				if (!this.form.base || !this.form.key) {
					uni.showToast({ title: '地址和 Key 都要填', icon: 'none' })
					return
				}
				saveAsrConf({
					base: this.form.base,
					key: this.form.key,
					model: this.form.model,
					language: this.form.language || ''
				})
				this.showSettings = false
				uni.showToast({ title: '已保存', icon: 'none' })
			},
			// ---- 在线音乐源 ----
			openSource() {
				Object.assign(this.srcForm, getSourceConf())
				this.showSource = true
			},
			onSrcSwitch(e) {
				// 兼容旧的原生 switch 事件；现在整行点击直接取反
				const v = e && e.detail ? e.detail.value : undefined
				this.srcForm.enabled = typeof v === 'boolean' ? v : !this.srcForm.enabled
			},
			async testSource() {
				if (this.testing) return
				this.testing = true
				try {
					const n = await pingSource({
						base: this.srcForm.base.trim(),
						source: this.srcForm.source,
						br: this.srcForm.br
					})
					uni.showToast({ title: n ? `通了，搜到 ${n} 首试听结果` : '通了，但没搜到结果', icon: 'none', duration: 2400 })
				} catch (e) {
					uni.showModal({
						title: '接口没通',
						content: (e && e.message) || '检查一下网络或换个接口地址',
						showCancel: false
					})
				} finally {
					this.testing = false
				}
			},
			saveSource() {
				const base = (this.srcForm.base || '').trim()
				if (!/^http/i.test(base)) {
					uni.showToast({ title: '接口地址要以 http 开头', icon: 'none' })
					return
				}
				this.sourceConf = saveSourceConf({
					enabled: this.srcForm.enabled !== false,
					base,
					source: this.srcForm.source,
					br: this.srcForm.br
				})
				this.showSource = false
				uni.showToast({ title: '已保存，主页搜索已生效', icon: 'none' })
			}
		}
	}
</script>

<style>
	.page {
		height: 100vh;
		width: 100%;
		max-width: 750px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		overflow-x: hidden;
		background: #0f1115;
	}

	.status-bar {
		height: var(--status-bar-height);
	}

	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10rpx 28rpx;
	}

	.back {
		width: 64rpx;
		height: 64rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.chev {
		width: 18rpx;
		height: 18rpx;
		border-left: 3rpx solid #ffffff;
		border-bottom: 3rpx solid #ffffff;
		transform: rotate(45deg);
		margin-left: 6rpx;
	}

	.nav-title {
		font-size: 28rpx;
		color: #ffffff;
		font-weight: 600;
	}

	.nav-right {
		width: 64rpx;
	}

	.content {
		flex: 1;
		height: 0;
	}

	.profile {
		display: flex;
		align-items: center;
		padding: 20rpx 34rpx 10rpx;
	}

	.avatar {
		width: 120rpx;
		height: 120rpx;
		border-radius: 50%;
		background: linear-gradient(135deg, #7c5cff, #3aa0ff);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.avatar-txt {
		font-size: 40rpx;
		color: #ffffff;
		font-weight: 700;
	}

	.profile-info {
		margin-left: 26rpx;
		flex: 1;
	}

	.nickname {
		font-size: 34rpx;
		color: #ffffff;
		font-weight: 700;
	}

	.profile-sub {
		display: block;
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 10rpx;
	}

	.stat-card {
		margin: 18rpx 34rpx 8rpx;
		padding: 24rpx 26rpx;
		border-radius: 22rpx;
		background: #171a23;
		display: flex;
		align-items: center;
	}

	.stat-ico {
		width: 64rpx;
		height: 64rpx;
		border-radius: 18rpx;
		background: #211f36;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		padding-bottom: 12rpx;
	}

	.stat-bar {
		width: 8rpx;
		margin: 0 3rpx;
		background: #8b6cff;
		border-radius: 4rpx;
	}
	.stat-bar.b1 { height: 16rpx; opacity: 0.6; }
	.stat-bar.b2 { height: 28rpx; }
	.stat-bar.b3 { height: 20rpx; opacity: 0.8; }

	.stat-info {
		flex: 1;
		margin-left: 22rpx;
	}
	.stat-title {
		font-size: 28rpx;
		color: #e9e9f2;
		font-weight: 600;
	}
	.stat-sub {
		display: block;
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 6rpx;
	}
	.stat-arrow {
		font-size: 32rpx;
		color: #5b6070;
	}

	.block {
		margin-top: 26rpx;
	}

	.block-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 34rpx 14rpx;
	}

	.block-title {
		font-size: 30rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.block-count {
		font-size: 22rpx;
		color: #6b7180;
	}

	.block-action {
		font-size: 22rpx;
		color: #8a8f9c;
		padding: 4rpx 10rpx;
	}

	.head-actions {
		display: flex;
		align-items: center;
		flex-shrink: 0;
	}

	.import-btn {
		padding: 8rpx 22rpx;
		border-radius: 28rpx;
		background: rgba(124, 92, 255, 0.16);
		border: 1rpx solid rgba(124, 92, 255, 0.5);
		margin-left: 10rpx;
	}

	.import-txt {
		font-size: 22rpx;
		color: #a794ff;
	}

	/* 一键全盘扫描 */
	.all-scan {
		margin: 4rpx 34rpx 20rpx;
		padding: 24rpx 24rpx;
		border-radius: 20rpx;
		background: linear-gradient(135deg, rgba(124, 92, 255, 0.2), rgba(124, 92, 255, 0.05));
		border: 1rpx solid rgba(124, 92, 255, 0.32);
		display: flex;
		align-items: center;
	}

	.as-ico {
		position: relative;
		width: 64rpx;
		height: 64rpx;
		border-radius: 50%;
		background: rgba(124, 92, 255, 0.22);
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 20rpx;
		flex: none;
	}

	.as-ring {
		width: 30rpx;
		height: 30rpx;
		border-radius: 50%;
		border: 3rpx solid #a794ff;
	}

	.as-dot {
		position: absolute;
		width: 8rpx;
		height: 8rpx;
		border-radius: 50%;
		background: #a794ff;
	}

	.as-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}

	.as-title {
		font-size: 26rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.as-sub {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.45);
		line-height: 30rpx;
		margin-top: 6rpx;
	}

	.as-arrow {
		font-size: 30rpx;
		color: #a794ff;
		margin-left: 12rpx;
	}

	.empty {
		padding: 30rpx 34rpx 40rpx;
	}

	.empty-txt {
		display: block;
		width: 100%;
		font-size: 24rpx;
		color: #6b7180;
		line-height: 36rpx;
		white-space: normal;
		word-break: break-all;
	}

	.empty-hint {
		display: block;
		font-size: 20rpx;
		color: #4c5260;
		margin-top: 12rpx;
		line-height: 32rpx;
	}

	.row {
		display: flex;
		align-items: center;
		padding: 16rpx 34rpx;
	}

	.row-cover {
		width: 84rpx;
		height: 84rpx;
		border-radius: 16rpx;
		position: relative;
		overflow: hidden;
	}

	/* 封面加载失败（在线图有时会 403）时露出底下的占位字，不留黑块 */
	.row-cover-img {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
		border-radius: 16rpx;
	}

	.row-ph {
		background: linear-gradient(135deg, #2a2145, #1b2a4a);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.row-ph-txt {
		font-size: 26rpx;
		color: #9b8cff;
	}

	.row-info {
		flex: 1;
		margin-left: 20rpx;
		overflow: hidden;
	}

	.row-title {
		font-size: 26rpx;
		color: #f2f3f7;
	}

	.row-sub {
		display: block;
		font-size: 20rpx;
		color: #6b7180;
		margin-top: 8rpx;
	}

	.row-acts {
		display: flex;
		align-items: center;
	}

	.row-act {
		font-size: 30rpx;
		color: #ff5b7f;
		padding: 10rpx;
	}

	.row-act.small {
		font-size: 20rpx;
		color: #8a8f9c;
		border: 1rpx solid rgba(255, 255, 255, 0.16);
		border-radius: 8rpx;
		padding: 6rpx 12rpx;
	}

	.row-act.del {
		font-size: 22rpx;
		color: #7a7f8c;
	}

	.row-act.heart {
		color: #6b7180;
	}

	.row-act.heart.on {
		color: #ff5b7f;
	}

	.row-arrow {
		font-size: 30rpx;
		color: #3c4150;
	}

	.setting-note {
		padding: 0 34rpx 20rpx;
	}

	.note-txt {
		font-size: 22rpx;
		color: #6b7180;
		line-height: 34rpx;
	}

	.space {
		height: 100rpx;
	}

	.sheet-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.55);
		z-index: 30;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
	}

	.sheet {
		background: #171a21;
		border-radius: 32rpx 32rpx 0 0;
		display: flex;
		flex-direction: column;
		max-height: 84vh;
		overflow: hidden;
		padding-bottom: constant(safe-area-inset-bottom);
		padding-bottom: env(safe-area-inset-bottom);
	}

	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 30rpx 32rpx 10rpx;
	}

	.sheet-title {
		font-size: 30rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.sheet-close {
		font-size: 40rpx;
		color: #6b7180;
	}

	.sheet-body {
		width: 100%;
		box-sizing: border-box;
		height: 52vh;
		/* 底部多留一截：屏幕最下面约 160px 是系统手势区，落进去的按钮点不动，
		   留白让人能把最后几行滚上来 */
		padding: 10rpx 32rpx 140rpx;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
	}

	.form-item {
		margin-top: 24rpx;
	}

	.form-label {
		font-size: 22rpx;
		color: #8a8f9c;
	}

	.form-input {
		height: 82rpx;
		margin-top: 12rpx;
		padding: 0 24rpx;
		border-radius: 16rpx;
		background: rgba(255, 255, 255, 0.06);
		font-size: 24rpx;
		color: #ffffff;
	}

	.form-ph {
		color: #565c69;
		font-size: 24rpx;
	}

	.lang-row {
		display: flex;
		margin-top: 14rpx;
	}

	.lang-row.wrap {
		flex-wrap: wrap;
	}

	.src-chip {
		flex: 0 0 auto;
		min-width: 108rpx;
		padding: 0 18rpx;
		margin-bottom: 12rpx;
	}

	.lang-chip {
		flex: 1;
		height: 64rpx;
		line-height: 64rpx;
		text-align: center;
		margin-right: 12rpx;
		border-radius: 32rpx;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.6);
		background: rgba(255, 255, 255, 0.06);
		border: 1rpx solid rgba(255, 255, 255, 0.08);
	}

	.lang-chip:last-child {
		margin-right: 0;
	}

	.lang-chip.on {
		color: #ffffff;
		background: rgba(120, 140, 255, 0.34);
		border-color: rgba(150, 165, 255, 0.6);
	}

	.form-tip {
		margin-top: 24rpx;
	}

	.tip-txt {
		font-size: 22rpx;
		color: #6b7180;
		line-height: 34rpx;
	}

	.save-btn {
		margin-top: 36rpx;
		height: 88rpx;
		border-radius: 44rpx;
		background: linear-gradient(135deg, #7c5cff, #3aa0ff);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.save-txt {
		font-size: 28rpx;
		color: #ffffff;
		font-weight: 600;
	}

	.switch-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 6rpx 0;
	}

	.test-row {
		display: flex;
		justify-content: flex-end;
		margin-top: 18rpx;
	}

	.test-btn {
		padding: 14rpx 30rpx;
		border-radius: 30rpx;
		border: 1rpx solid rgba(139, 108, 255, 0.5);
	}

	.test-txt {
		font-size: 24rpx;
		color: #b6a6ff;
	}

	/* ---- 资源库 ---- */
	.lib-wrap {
		margin: 0 24rpx;
		background: #161922;
		border-radius: 20rpx;
		overflow: hidden;
	}

	.lib-row {
		display: flex;
		align-items: center;
		padding: 20rpx 20rpx;
		border-bottom: 1rpx solid rgba(255, 255, 255, 0.05);
	}

	.lib-row:last-child {
		border-bottom: none;
	}

	.lib-ico {
		width: 64rpx;
		height: 64rpx;
		border-radius: 18rpx;
		background: rgba(139, 108, 255, 0.16);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.lib-ico-txt {
		font-size: 26rpx;
		color: #b6a6ff;
		font-weight: 700;
	}

	.lib-main {
		flex: 1;
		min-width: 0;
		padding: 0 18rpx;
		display: flex;
		flex-direction: column;
	}

	.lib-name {
		font-size: 28rpx;
		color: #ffffff;
		font-weight: 600;
	}

	.lib-sub {
		font-size: 21rpx;
		color: #6b7180;
		margin-top: 4rpx;
	}

	.lib-count {
		font-size: 22rpx;
		color: #b6a6ff;
		flex-shrink: 0;
	}

	.lib-count.dim {
		color: #6b7180;
	}

	.lib-arrow {
		font-size: 30rpx;
		color: #4b505c;
		margin-left: 10rpx;
	}

	.lib-cap {
		padding: 4rpx 4rpx 16rpx;
	}

	.src-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16rpx 4rpx;
		border-bottom: 1rpx solid rgba(255, 255, 255, 0.05);
	}

	.src-info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding-right: 16rpx;
	}

	.src-name {
		font-size: 27rpx;
		color: #e8e9ee;
	}

	.src-url {
		font-size: 20rpx;
		color: #5d626e;
		margin-top: 2rpx;
	}

	.src-note {
		font-size: 21rpx;
		color: #8a8f9c;
		margin-top: 4rpx;
	}

	/* 纯 CSS 开关：不用原生 <switch>，避开它在 fixed 弹层里画偏、点不到的问题 */
	.tg {
		width: 88rpx;
		height: 50rpx;
		border-radius: 25rpx;
		background: #3a3f4b;
		position: relative;
		flex: none;
		transition: background 0.18s;
	}

	.tg.on {
		background: #8b6cff;
	}

	.tg-knob {
		width: 42rpx;
		height: 42rpx;
		border-radius: 50%;
		background: #ffffff;
		position: absolute;
		top: 4rpx;
		left: 4rpx;
		transition: left 0.18s;
		box-shadow: 0 2rpx 6rpx rgba(0, 0, 0, 0.25);
	}

	.tg.on .tg-knob {
		left: 42rpx;
	}
</style>








