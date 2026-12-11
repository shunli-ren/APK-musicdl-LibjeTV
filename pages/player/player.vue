<template>
	<view class="page">
		<!-- 封面模糊背景 -->
		<view class="bg">
			<image v-if="cur && cur.cover" class="bg-img" :src="cur.cover" mode="aspectFill" />
			<view v-else class="bg-img bg-ph"></view>
			<view class="bg-mask"></view>
		</view>

		<view class="status-bar"></view>

		<!-- 顶部导航 -->
		<view class="nav">
			<view class="nav-btn" @click="back">
				<text class="chev">⌄</text>
			</view>
			<view class="nav-mid">
				<text class="nav-title">{{ cur ? cur.title : 'MUSE' }}</text>
				<text class="nav-sub">{{ cur ? cur.artist : '' }}</text>
			</view>
			<view class="nav-right">
				<view class="nav-btn sleep-btn" :class="{ on: sleepMode !== 'off' }" @click="toggleSleepPanel">
					<text v-if="sleepLabel" class="sleep-mini">{{ sleepLabel }}</text>
					<text v-else class="moon">☾</text>
				</view>
				<view class="nav-btn" @click="showList = true">
					<view class="nav-list-ico">
						<view class="nl-line"></view>
						<view class="nl-line"></view>
						<view class="nl-line short"></view>
					</view>
				</view>
			</view>
		</view>

		<!-- 舞台：黑胶唱片 / 歌词 -->
		<view class="stage" @touchstart="onStageTouchStart" @touchend="onStageTouchEnd">
			<view v-if="!showLyrics" class="cover-area" @click="toggleStage">
				<view class="turntable">
					<view class="disc">
						<view class="disc-grooves"></view>
						<image v-if="cur && cur.cover" class="disc-cover" :src="cur.cover" mode="aspectFill"
							:style="{ animationPlayState: playing ? 'running' : 'paused' }" />
						<view v-else class="disc-cover disc-ph">
							<text class="ph-txt">{{ firstChar }}</text>
						</view>
						<view class="disc-hole"></view>
					</view>
					<view class="arm">
						<view class="arm-pivot"></view>
						<view class="arm-rod"></view>
						<view class="arm-head"></view>
					</view>
				</view>
				<text class="hint">{{ lyricCount ? '点击唱片或左滑看歌词' : '纯音乐 · 暂无歌词' }}</text>
			</view>

			<view v-else class="lyric-area">
				<view class="lyric-hint" @click.stop="toggleStage">
					<text class="hint-txt">右滑 / 点这里回唱片</text>
					<text class="poster-entry" @click.stop="makePoster">歌词海报</text>
				</view>
				<view class="lyric-viewport" @touchstart="onLyricTouchStart" @touchmove="onLyricTouchMove"
					@touchend="onLyricTouchEnd">
					<view class="lyric-track" :class="{ dragging: dragging }"
						:style="{ transform: 'translateY(' + offset + 'px)' }">
						<view class="lyric-pad"></view>
						<block v-if="lyricCount">
							<view v-for="(l, i) in lines" :key="i" class="lyric-line" :class="{ on: i === lyricIndex }"
								@click.stop="seekTo(l.time)">
								<text class="l-txt">{{ l.text }}</text>
							</view>
						</block>
						<view v-else class="lyric-empty">
							<text class="empty-main">这首歌还没有歌词</text>
							<text class="empty-sub">{{ cur && cur.local ? '可以用「识别歌词」把歌声转成歌词' : '纯音乐曲目，暂时不需要歌词' }}</text>
							<view v-if="cur && cur.local" class="empty-actions">
								<view class="act-btn primary" @click.stop="recognise">
									<text class="act-txt">识别歌词</text>
								</view>
								<view class="act-btn" @click.stop="pasteLyric">
									<text class="act-txt light">粘贴歌词</text>
								</view>
							</view>
						</view>
						<view class="lyric-pad"></view>
					</view>
				</view>
			</view>
		</view>

		<!-- 歌曲信息 -->
		<view v-if="!showLyrics" class="meta" @touchstart="onStageTouchStart" @touchend="onStageTouchEnd">
			<view class="meta-line">
				<text class="title">{{ cur ? cur.title : '暂无播放' }}</text>
				<view class="fav" @click="onFav">
					<text class="fav-ico" :class="{ on: favored }">{{ favored ? '♥' : '♡' }}</text>
				</view>
			</view>
			<view class="sub-line">
				<text class="artist">{{ cur ? cur.artist : '' }}</text>
				<text class="chip">{{ cur ? cur.tag : '' }}</text>
				<text v-if="cur && cur.local" class="chip local">本地</text>
			</view>
			<text class="sub-desc">{{ cur ? cur.title + ' - ' + cur.artist : '' }}</text>
		</view>

		<!-- 进度条 -->
		<view class="progress" @touchstart="onStageTouchStart" @touchend="onStageTouchEnd">
			<slider :value="pct" :min="0" :max="100" block-size="14" activeColor="#e9e9f2"
				backgroundColor="rgba(255,255,255,0.18)" @changing="onChanging" @change="onChange" />
			<view class="time-row">
				<text class="t">{{ timeText }}</text>
				<text class="t">{{ totalText }}</text>
			</view>
		</view>

		<!-- 底部控制 -->
		<view class="controls">
			<!-- 倍速：平时只显示当前倍数，点开才浮出档位 -->
			<view class="ctl mode" @click="toggleRatePanel">
				<text class="ctl-ico rate-ico" :class="{ on: ratePanel }">{{ rateText }}</text>
				<text class="ctl-label">倍速</text>
			</view>

			<view class="ctl mode" @click="toggleMode">
				<text class="ctl-ico">{{ modeIcon }}</text>
				<text class="ctl-label">{{ modeText }}</text>
			</view>

			<view class="ctl" @click="prev">
				<view class="tri-l"></view>
				<view class="v-bar"></view>
			</view>

			<view class="ctl main" @click="toggle">
				<view v-if="!playing" class="tri-big"></view>
				<view v-else class="pause-big">
					<view class="pb"></view>
					<view class="pb"></view>
				</view>
			</view>

			<view class="ctl" @click="next">
				<view class="v-bar"></view>
				<view class="tri-r"></view>
			</view>

			<view class="ctl mode" @click="showList = true">
				<view class="list-ico">
					<view class="li-line"></view>
					<view class="li-line"></view>
					<view class="li-line short"></view>
				</view>
				<text class="ctl-label">列表</text>
			</view>

			<!-- 音量：平时只显示喇叭，点开才浮出滑杆 -->
			<view class="ctl mode" @click="toggleVolPanel">
				<text class="ctl-ico vol-ico" :class="{ on: volPanel }">{{ volIcon }}</text>
				<text class="ctl-label">{{ muted ? '静音' : '音量' }}</text>
			</view>
		</view>

		<!-- 倍速浮层 -->
		<view v-if="ratePanel" class="rate-pop" @click.stop>
			<view class="vp-head">
				<text class="vp-title">播放速度 · {{ rateText }}</text>
				<text class="vp-mute" @click.stop="setRate(1)">恢复原速</text>
			</view>
			<view class="rate-grid">
				<text v-for="r in RATES" :key="r" class="rate-chip" :class="{ on: Math.abs(rate - r) < 0.01 }"
					@click.stop="pickRate(r)">×{{ r.toFixed(1) }}</text>
			</view>
		</view>

		<!-- 音量浮层 -->
		<view v-if="volPanel" class="vol-pop" @click.stop>
			<view class="vp-head">
				<text class="vp-title">音量{{ muted ? ' · 静音' : ' ' + volPct + '%' }}</text>
				<text class="vp-mute" @click.stop="onMute">{{ muted ? '恢复声音' : '静音' }}</text>
			</view>
			<view class="vp-slider">
				<slider :value="volPct" :min="0" :max="100" block-size="16" activeColor="#e9e9f2"
					backgroundColor="rgba(255,255,255,0.18)" @changing="onVolChanging" @change="onVolChange" />
			</view>
		</view>

		<!-- 睡眠定时浮层 -->
		<view v-if="sleepPanel" class="sleep-pop" @click.stop>
			<view class="vp-head">
				<text class="vp-title">睡眠定时{{ sleepMode === 'off' ? '' : ' · ' + sleepLabel }}</text>
				<text class="vp-mute" @click.stop="pickSleep('off')">关闭</text>
			</view>
			<view class="sleep-grid">
				<text v-for="m in SLEEP_OPTIONS" :key="m" class="sleep-chip"
					:class="{ on: sleepMode === m }" @click.stop="pickSleep(m)">{{ m }} 分钟</text>
				<text class="sleep-chip" :class="{ on: sleepMode === 'track' }"
					@click.stop="pickSleep('track')">本曲播完</text>
			</view>
			<text class="sleep-tip">{{ sleepMode === 'off' ? '到点会先渐弱音量再暂停，不会突然掐断' : (sleepMode === 'track' ? '当前这首播完后自动暂停' : '剩余 ' + sleepLabel + '，到点渐弱后暂停') }}</text>
		</view>

		<view class="footer">
			<text class="footer-txt">MUSE · 第 {{ index + 1 }} / {{ state.list.length }} 首 · {{ lyricCount ? lyricCount + ' 句歌词' : '无歌词' }}{{ sleepMode === 'off' ? '' : ' · ☾ ' + (sleepMode === 'track' ? '本曲后停' : sleepLabel) }}</text>
		</view>

		<!-- 播放列表弹层 -->
		<view v-if="showList" class="sheet-mask" @click="showList = false">
			<view class="sheet" @click.stop>
				<view class="sheet-bar"></view>
				<view class="sheet-head">
					<text class="sheet-title">播放列表（{{ state.list.length }}）</text>
					<text class="sheet-close" @click="showList = false">×</text>
				</view>
				<scroll-view scroll-y class="sheet-body">
					<view v-for="(s, i) in state.list" :key="s.id" class="sl-item" @click="pick(i)">
						<image v-if="s.cover" class="sl-cover" :src="s.cover" mode="aspectFill" />
						<view v-else class="sl-cover sl-ph">
							<text class="sl-ph-txt">{{ s.title.slice(0, 1) }}</text>
						</view>
						<view class="sl-info">
							<text class="sl-title" :class="{ on: i === index }">{{ s.title }}</text>
							<text class="sl-artist">{{ s.artist }}</text>
						</view>
						<text v-if="i === index" class="sl-badge">播放中</text>
						<view v-else class="sl-acts">
							<text class="sl-act" @click.stop="onMoveNext(i)">下一个</text>
							<text class="sl-act" @click.stop="onRemove(i)">移除</text>
						</view>
					</view>
				</scroll-view>
			</view>
		</view>

		<!-- 歌词海报预览 -->
		<view v-if="showPoster" class="poster-mask" @click="showPoster = false">
			<view class="poster-box" @click.stop>
				<image class="poster-img" :src="posterPath" mode="widthFix" />
				<view class="poster-acts">
					<view class="p-btn" @click="savePoster">
						<text class="p-txt">保存到相册</text>
					</view>
					<view class="p-btn ghost" @click="showPoster = false">
						<text class="p-txt ghost">关闭</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 离屏画布：画完直接导出成图片，不显示在界面上 -->
		<canvas canvas-id="lyricPoster" id="lyricPoster" class="poster-canvas"></canvas>
	</view>
</template>

<script>
	import {
		state, current, toggle, next, prev, seek, setMode, toggleFavorite, isFavorite,
		formatTime, initPlayer, playAt, setLyric, setVolume, toggleMute, setRate,
		setSleepTimer, removeAt, moveNext, loadLyric
	} from '@/store/player.js'
	import { recogniseLyrics, hasAsrKey, probeDuration } from '@/utils/asr.js'
	import { updateLocalSong } from '@/utils/localMusic.js'
	import { todaySeconds, formatDuration } from '@/utils/stats.js'
	import { computed, ref, watch } from 'vue'

	export default {
		setup() {
			const showList = ref(false)
			const seeking = ref(false)
			const seekVal = ref(0)
			const showLyrics = ref(false)
			// 歌词海报
			const showPoster = ref(false)
			const posterPath = ref('')
			const offset = ref(0)
			// 手势 + 手动滚动
			const viewportH = ref(0)
			const autoPausedTill = ref(0)
			let stageX = 0, stageY = 0, stageT = 0
			let dragY = 0, dragOffset = 0, movedY = 0
			const dragging = ref(false)

			function measureViewport() {
				uni.createSelectorQuery()
					.select('.lyric-viewport')
					.boundingClientRect(rect => {
						if (rect && rect.height) viewportH.value = rect.height
					})
					.exec()
			}

			initPlayer()

			const cur = computed(() => current())
			const playing = computed(() => state.playing)
			const index = computed(() => state.index)
			const lines = computed(() => state.lyricLines)
			const lyricCount = computed(() => state.lyricLines.length)
			const lyricIndex = computed(() => state.lyricIndex)
			const firstChar = computed(() => (cur.value ? cur.value.title.slice(0, 1) : ''))

			const pct = computed(() => {
				if (seeking.value) return seekVal.value
				if (!state.duration) return 0
				return Math.min(100, (state.currentTime / state.duration) * 100)
			})
			const timeText = computed(() =>
				formatTime(seeking.value ? (seekVal.value * state.duration) / 100 : state.currentTime)
			)
			const totalText = computed(() => formatTime(state.duration))
			const modeText = computed(() => ['循环', '单曲', '随机'][state.mode])
			const modeIcon = computed(() => ['↻', '↻1', '⇄'][state.mode])
			const favored = computed(() => (cur.value ? isFavorite(cur.value.id) : false))

			// 音量：平时只留一个喇叭按钮，点开才浮出滑杆
			const volDrag = ref(null)
			const volPanel = ref(false)
			const volPct = computed(() => {
				const v = volDrag.value == null ? state.volume : volDrag.value
				return Math.round(Math.max(0, Math.min(1, v)) * 100)
			})
			const muted = computed(() => state.muted || state.volume <= 0)
			const volIcon = computed(() => {
				if (muted.value) return '🔇'
				return volPct.value < 50 ? '🔈' : '🔊'
			})

			function toggleVolPanel() {
				ratePanel.value = false
				sleepPanel.value = false
				volPanel.value = !volPanel.value
			}

			// 倍速：八个档位，点按钮才浮出
			const RATES = [1.2, 1.5, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0]
			const ratePanel = ref(false)
			const rate = computed(() => state.rate)
			const rateText = computed(() => {
				// 1 倍显示 1×，其余保留一位小数，避免出现 "2×" 与 "2.0×" 不一致
				const r = state.rate
				return (Math.abs(r - Math.round(r)) < 0.01 ? String(Math.round(r)) : r.toFixed(1)) + '×'
			})
			function toggleRatePanel() {
				volPanel.value = false
				sleepPanel.value = false
				ratePanel.value = !ratePanel.value
			}

			// 睡眠定时：15/30/60 分钟或本曲播完
			const SLEEP_OPTIONS = [15, 30, 60, 120]
			const sleepPanel = ref(false)
			const sleepMode = computed(() => state.sleepMode)
			const sleepLabel = computed(() => {
				const mode = state.sleepMode
				if (mode === 'off') return ''
				if (mode === 'track') return '本曲后停'
				return formatTime(state.sleepRemaining)
			})
			function toggleSleepPanel() {
				volPanel.value = false
				ratePanel.value = false
				sleepPanel.value = !sleepPanel.value
			}
			function pickSleep(m) {
				setSleepTimer(m)
				sleepPanel.value = false
			}
			function pickRate(r) {
				setRate(r)
				ratePanel.value = false
			}

			function onVolChanging(e) {
				volDrag.value = e.detail.value / 100
			}

			function onVolChange(e) {
				volDrag.value = null
				setVolume(e.detail.value / 100)
			}

			function onMute() {
				toggleMute()
			}

			function alignScroll(idx) {
				if (idx < 0) return
				if (Date.now() < autoPausedTill.value) return // 用户刚手动划过，先别抢
				const lineH = uni.upx2px(96)
				const padTop = uni.upx2px(200)
				const viewH = viewportH.value || uni.upx2px(520)
				const centerY = padTop + idx * lineH + lineH / 2
				offset.value = Math.min(0, viewH / 2 - centerY)
			}

			watch(showList, on => {
				if (on) {
					volPanel.value = false
					ratePanel.value = false
					sleepPanel.value = false
				}
			})

			watch(lyricIndex, idx => {
				if (!showLyrics.value) return
				alignScroll(idx)
			})

			watch(showLyrics, on => {
				volPanel.value = false
				ratePanel.value = false
				if (on) {
					setTimeout(() => {
						measureViewport()
						alignScroll(lyricIndex.value)
					}, 80)
				}
			})

			return {
				state, cur, playing, index, lines, lyricCount, lyricIndex, firstChar, pct,
				timeText, totalText, modeText, modeIcon, favored, showList, seekVal, seeking,
				showLyrics, offset, dragging, viewportH, autoPausedTill,
				showPoster, posterPath,
				volPct, muted, volIcon, volPanel, toggleVolPanel, onVolChanging, onVolChange, onMute,
				RATES, rate, rateText, ratePanel, toggleRatePanel, pickRate, setRate,
				SLEEP_OPTIONS, sleepPanel, sleepMode, sleepLabel, toggleSleepPanel, pickSleep
			}
		},
		onLoad(options) {
			// 从迷你播放条直接进来时没有走 playAt，歌词表是空的，先补一次
			if (!state.lyricLines.length) loadLyric(current())
			// 调试/直达用：?index=6 指定播放第几首，?lyrics=1 直接打开歌词视图
			if (options && options.index !== undefined) {
				const i = parseInt(options.index, 10)
				if (!isNaN(i)) setTimeout(() => playAt(i), 60)
				if (options.lyrics === '1') this.showLyrics = true
			}
		},
		methods: {
			back() { uni.navigateBack() },
			toggle() { toggle() },
			next() { next() },
			prev() { prev() },
			toggleStage() {
				// 刚做完上下/左右滑动时，手势末尾的点击不要误触切换
				if (Date.now() - (this._gestureAt || 0) < 350) return
				this.showLyrics = !this.showLyrics
				this.ratePanel = false
				this.volPanel = false
				this.sleepPanel = false
			},

			// ---- 舞台手势：左右滑动切唱片/歌词，上下滑动换歌 ----
			onStageTouchStart(e) {
				const t = e.touches[0]
				if (!t) return
				this._sx = t.clientX
				this._sy = t.clientY
				this._st = Date.now()
			},
			onStageTouchEnd(e) {
				const t = e.changedTouches && e.changedTouches[0]
				if (!t || this._sx === undefined) return
				const dx = t.clientX - this._sx
				const dy = t.clientY - this._sy
				const dt = Date.now() - this._st
				const quick = dt < 700
				if (!quick) return

				// 上下滑：上滑下一首，下滑上一首
				// 但歌词区里的上下拖动是滚歌词，不当作换歌
				if (Math.abs(dy) >= 80 && Math.abs(dy) > Math.abs(dx) * 1.3) {
					if (Date.now() - (this._lyricAt || 0) < 200) return
					this._gestureAt = Date.now()
					if (dy < 0) next()
					else prev()
					return
				}

				// 左右滑：左滑看歌词，右滑回唱片
				if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return
				this._gestureAt = Date.now()
				if (dx < 0 && !this.showLyrics) {
					this.showLyrics = true
				} else if (dx > 0 && this.showLyrics) {
					this.showLyrics = false
				}
			},

			// ---- 歌词手动滚动 ----
			lyricContentHeight() {
				const lineH = uni.upx2px(96)
				return uni.upx2px(400) + this.lines.length * lineH
			},
			onLyricTouchStart(e) {
				const t = e.touches[0]
				if (!t) return
				this.dragging = true
				this._dragY = t.clientY
				this._dragOffset = this.offset
			},
			onLyricTouchMove(e) {
				if (!this.dragging) return
				const t = e.touches[0]
				if (!t) return
				const dy = t.clientY - this._dragY
				const min = -(this.lyricContentHeight() - (this.viewportH || 0))
				let v = this._dragOffset + dy
				if (v > 0) v = 0
				if (v < min) v = min
				this.offset = v
				this.autoPausedTill = Date.now() + 4000
			},
			onLyricTouchEnd() {
				this.dragging = false
				// 给舞台手势留个时间戳：歌词里的拖动不算换歌手势
				this._lyricAt = Date.now()
				this._gestureAt = Date.now()
			},
			seekTo(t) {
				seek(t)
			},
			pick(i) {
				playAt(i)
				this.showList = false
			},
			onMoveNext(i) {
				if (moveNext(i)) uni.showToast({ title: '已设为下一首', icon: 'none' })
			},
			onRemove(i) {
				if (removeAt(i)) uni.showToast({ title: '已从播放列表移除', icon: 'none' })
			},
			onChanging(e) {
				this.seeking = true
				this.seekVal = e.detail.value
			},
			onChange(e) {
				this.seeking = false
				const sec = (e.detail.value / 100) * (this.state.duration || 0)
				seek(sec)
			},
			toggleMode() {
				// 按「单曲 → 循环 → 随机」的顺序轮转，点到哪个就提示哪个
				const nextMode = { 1: 0, 0: 2, 2: 1 }[this.state.mode] ?? 0
				setMode(nextMode)
				uni.showToast({ title: ['循环播放', '单曲循环', '随机播放'][nextMode], icon: 'none' })
			},
			onFav() {
				if (!this.cur) return
				const added = toggleFavorite(this.cur.id)
				uni.showToast({ title: added ? '已收藏' : '已取消收藏', icon: 'none' })
			},

			// 识别歌词
			recognise() {
				return this.runRecognise(false)
			},
			async runRecognise(force) {
				const song = this.cur
				if (!song) return
				if (this._asrBusy) return
				if (!song.local) {
					uni.showToast({ title: '内置曲目无需识别', icon: 'none' })
					return
				}
				if (!hasAsrKey()) {
					uni.showModal({
						title: '还没有配置识别服务',
						content: '去「我的 → 歌词识别设置」填入 API 地址和 Key（支持 OpenAI Whisper、硅基流动等兼容接口），就能把歌声自动转成歌词。',
						confirmText: '去设置',
						success: res => {
							if (res.confirm) {
								uni.navigateTo({ url: '/pages/mine/mine?settings=1' })
							}
						}
					})
					return
				}
				this._asrBusy = true
				uni.showLoading({ title: '识别中…', mask: true })
				try {
					let duration = this.state.duration > 0 ? this.state.duration : 0
					if (!duration) duration = await probeDuration(song.src)
					const res = await recogniseLyrics(song.src, duration, { force })
					setLyric(song.id, res.lrc)
					updateLocalSong(song.id, { lrc: res.lrc, lyricText: res.text || '' })
					uni.hideLoading()
					uni.showToast({
						title: res.mode === 'segment' ? '识别完成 · ' + res.lines + ' 句' : '只拿到纯文本，时间轴按字数均分',
						icon: 'none'
					})
				} catch (e) {
					uni.hideLoading()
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
						if (go) this.runRecognise(true)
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

			// 手动粘贴 LRC
			pasteLyric() {
				const song = this.cur
				if (!song) return
				uni.showModal({
					title: '粘贴歌词',
					editable: true,
					placeholderText: '支持 LRC 格式，例如 [00:12.50]歌词；普通文本会按时间平均分配',
					confirmText: '保存',
					success: res => {
						if (!res.confirm || !res.content) return
						setLyric(song.id, res.content)
						if (song.local) updateLocalSong(song.id, { lyricText: res.content, lrc: res.content })
						uni.showToast({ title: '歌词已保存', icon: 'none' })
					}
				})

			},

			// ---- 歌词海报：Canvas 画一张 1080×1440 的竖版图，存相册 ----
			makePoster() {
				if (!this.cur) {
					uni.showToast({ title: '先播放一首歌', icon: 'none' })
					return
				}
				uni.showLoading({ title: '正在生成海报…', mask: true })
				this.$nextTick(() => {
					setTimeout(() => this.drawPoster(), 60)
				})
			},

			// 画布坐标用 540×720，导出时放大到 1080×1440，够清晰也不占内存
			drawPoster() {
				const ctx = uni.createCanvasContext('lyricPoster', this)
				const W = 540
				const H = 720
				const song = this.cur || {}
				const lines = this.lines || []

				// 取当前这句和上下各一句；先剔掉作词/作曲这类信息行，海报上只留真正的歌词
				let rows = []
				const META_RE = /^(作词|作曲|编曲|制作|监制|混音|和声|录音|出品|发行|统筹|策划|原唱|演唱|词|曲)\s*[:：]/
				const eff = lines.filter(l => l && l.text && !META_RE.test(l.text))
				if (eff.length) {
					let base = 0
					if (state.currentTime > 0) {
						for (let i = 0; i < eff.length; i++) {
							if (eff[i].time <= state.currentTime) base = i
						}
					}
					for (let k = -1; k <= 1; k++) {
						const i = base + k
						if (i >= 0 && i < eff.length) {
							rows.push({ text: eff[i].text, on: k === 0 })
						}
					}
				}
				if (!rows.length) rows = [{ text: '在 Muse 里，听见这一刻', on: true }]

				// 底
				ctx.setFillStyle('#12141c')
				ctx.fillRect(0, 0, W, H)
				// 两团光晕，避免纯黑flat
				ctx.setFillStyle('rgba(139,108,255,0.22)')
				ctx.beginPath()
				ctx.arc(480, 30, 200, 0, Math.PI * 2)
				ctx.fill()
				ctx.setFillStyle('rgba(58,160,255,0.16)')
				ctx.beginPath()
				ctx.arc(30, 700, 190, 0, Math.PI * 2)
				ctx.fill()

				// 顶部品牌 + 日期
				const now = new Date()
				const dateStr = `${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()}`
				ctx.setTextBaseline('alphabetic')
				ctx.setTextAlign('left')
				ctx.setFillStyle('rgba(255,255,255,0.6)')
				ctx.setFontSize(15)
				ctx.fillText('MUSE', 36, 52)
				ctx.setTextAlign('right')
				ctx.setFillStyle('rgba(255,255,255,0.32)')
				ctx.setFontSize(12)
				ctx.fillText(dateStr, 504, 52)
				ctx.setTextAlign('left')

				ctx.setStrokeStyle('rgba(255,255,255,0.12)')
				ctx.setLineWidth(1)
				ctx.beginPath()
				ctx.moveTo(36, 68)
				ctx.lineTo(504, 68)
				ctx.stroke()

				// 歌名/歌手：本地歌的文件名常写成「歌名 - 歌手」，拆开更好看
				let titleRaw = song.title || 'Muse'
				let artistRaw = song.artist || ''
				const dash = titleRaw.split(/\s*-\s*/)
				if (dash.length >= 2 && dash[1]) {
					titleRaw = dash[0]
					if (!artistRaw || /本地音乐|未知/.test(artistRaw)) artistRaw = dash[1]
				}
				if (/本地音乐|未知艺人/.test(artistRaw)) artistRaw = ''

				// 歌名（最多两行）
				let y = 170
				ctx.setFillStyle('#ffffff')
				ctx.setFontSize(36)
				this.wrapText(titleRaw, 13).slice(0, 2).forEach(t => {
					ctx.fillText(t, 36, y)
					y += 50
				})
				y += 4
				if (artistRaw) {
					ctx.setFillStyle('rgba(255,255,255,0.5)')
					ctx.setFontSize(16)
					ctx.fillText(artistRaw, 36, y)
				}

				// 歌词块：从下半屏开始
				let ly = Math.max(y + 64, 330)
				rows.forEach(r => {
					const size = r.on ? 25 : 20
					ctx.setFontSize(size)
					ctx.setFillStyle(r.on ? '#c9baff' : 'rgba(255,255,255,0.3)')
					this.wrapText(r.text, r.on ? 17 : 21).slice(0, 2).forEach(p => {
						if (ly > 640) return
						ctx.fillText(p, 36, ly)
						ly += size + 16
					})
					ly += 10
				})

				// 页脚上方补一句今日收听，把听歌统计也带到海报上
				ctx.setFillStyle('rgba(185,166,255,0.7)')
				ctx.setFontSize(13)
				ctx.fillText('今天在 MUSE 听了 ' + formatDuration(todaySeconds()), 36, 622)

				// 页脚
				ctx.setFillStyle('rgba(255,255,255,0.3)')
				ctx.setFontSize(12)
				ctx.fillText('MUSE · 本地音乐 · 此刻在听', 36, 688)

				ctx.draw(false, () => {
					setTimeout(() => this.exportPoster(), 80)
				})
			},

			// 中文按 1 个字、英文数字按 0.55 个字宽估算，做简单折行
			wrapText(text, perLine) {
				text = String(text || '')
				const out = []
				let cur = ''
				let w = 0
				for (let i = 0; i < text.length; i++) {
					const ch = text[i]
					const cw = /[\u4e00-\u9fa5，。！？、；：（）“”…]/.test(ch) ? 1 : 0.55
					if (w + cw > perLine) {
						out.push(cur)
						cur = ''
						w = 0
					}
					cur += ch
					w += cw
				}
				if (cur) out.push(cur)
				return out
			},

			exportPoster() {
				uni.canvasToTempFilePath(
					{
						canvasId: 'lyricPoster',
						destWidth: 1080,
						destHeight: 1440,
						success: res => {
							uni.hideLoading()
							this.posterPath = res.tempFilePath
							this.showPoster = true
						},
						fail: e => {
							uni.hideLoading()
							uni.showToast({ title: '海报生成失败：' + ((e && e.errMsg) || ''), icon: 'none' })
						}
					},
					this
				)
			},

			savePoster() {
				if (!this.posterPath) return
				uni.saveImageToPhotosAlbum({
					filePath: this.posterPath,
					success: () => {
						uni.showToast({ title: '已保存到相册', icon: 'none' })
					},
					fail: e => {
						const m = (e && e.errMsg) || ''
						if (/auth|deny|denied|permission|取消/i.test(m)) {
							uni.showModal({
								title: '需要相册权限',
								content: '请在系统设置里允许 Muse 访问相册，再点一次保存。',
								showCancel: false
							})
							return
						}
						uni.showToast({ title: '保存失败：' + m, icon: 'none', duration: 2600 })
					}
				})
			}
		}
	}
</script>

<style lang="scss">
	.page {
		height: 100vh;
		display: flex;
		flex-direction: column;
		position: relative;
		overflow: hidden;
		background: #0b0d12;
		color: #ffffff;
	}

	/* ---------- 背景 ---------- */
	.bg {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		overflow: hidden;
	}

	.bg-img {
		position: absolute;
		left: -12%;
		top: -6%;
		width: 124%;
		height: 112%;
		filter: blur(26px) saturate(1.15);
		transform: scale(1.05);
	}

	.bg-ph {
		background: linear-gradient(160deg, #2a2f45, #141821);
	}

	.bg-mask {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(180deg, rgba(9, 11, 16, 0.34) 0%, rgba(9, 11, 16, 0.62) 38%, rgba(8, 10, 14, 0.9) 72%, #08090d 100%);
	}

	.status-bar {
		height: var(--status-bar-height);
	}

	/* ---------- 导航 ---------- */
	.nav {
		position: relative;
		z-index: 3;
		height: 96rpx;
		padding: 0 24rpx;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.nav-btn {
		width: 76rpx;
		height: 76rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.08);
	}

	.chev {
		font-size: 34rpx;
		color: rgba(255, 255, 255, 0.9);
	}

	.nav-mid {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.nav-title {
		font-size: 26rpx;
		color: rgba(255, 255, 255, 0.92);
		max-width: 420rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.nav-sub {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.45);
		margin-top: 2rpx;
	}

	.nav-list-ico {
		display: flex;
		flex-direction: column;
	}

	.nl-line {
		width: 34rpx;
		height: 3rpx;
		background: rgba(255, 255, 255, 0.85);
		margin: 4rpx 0;
		border-radius: 3rpx;
	}

	.nl-line.short {
		width: 24rpx;
	}

	/* ---------- 舞台 ---------- */
	.stage {
		position: relative;
		z-index: 2;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	.cover-area {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	/* 黑胶唱机 */
	.turntable {
		position: relative;
		width: 560rpx;
		height: 560rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.disc {
		position: relative;
		width: 540rpx;
		height: 540rpx;
		border-radius: 50%;
		background: radial-gradient(circle at 50% 45%, #23252b 0%, #16171b 46%, #0d0e11 78%, #050506 100%);
		box-shadow:
			0 26rpx 70rpx rgba(0, 0, 0, 0.55),
			inset 0 0 0 2rpx rgba(255, 255, 255, 0.06),
			inset 0 0 90rpx rgba(0, 0, 0, 0.8);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.disc-grooves {
		position: absolute;
		left: 0;
		top: 0;
		width: 540rpx;
		height: 540rpx;
		border-radius: 50%;
		background: repeating-radial-gradient(circle at 50% 50%,
			rgba(255, 255, 255, 0.075) 0,
			rgba(255, 255, 255, 0.075) 2rpx,
			rgba(0, 0, 0, 0) 2rpx,
			rgba(0, 0, 0, 0) 9rpx);
		opacity: 0.85;
	}

	.disc-cover {
		position: absolute;
		width: 300rpx;
		height: 300rpx;
		border-radius: 50%;
		z-index: 2;
		border: 4rpx solid rgba(255, 255, 255, 0.14);
		animation: spin 20s linear infinite;
	}

	.disc-ph {
		background: linear-gradient(135deg, #3a2f5e, #1f2b4d);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.ph-txt {
		font-size: 64rpx;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.75);
	}

	.disc-hole {
		position: absolute;
		width: 24rpx;
		height: 24rpx;
		border-radius: 50%;
		background: #08090c;
		border: 2rpx solid rgba(255, 255, 255, 0.18);
		z-index: 3;
	}

	/* 唱臂 */
	.arm {
		position: absolute;
		right: -26rpx;
		top: 6rpx;
		width: 120rpx;
		height: 250rpx;
		z-index: 4;
	}

	.arm-pivot {
		position: absolute;
		right: 0;
		top: 0;
		width: 46rpx;
		height: 46rpx;
		border-radius: 50%;
		background: linear-gradient(160deg, #5a5f6c, #2a2d35);
		box-shadow: 0 6rpx 14rpx rgba(0, 0, 0, 0.5);
	}

	.arm-rod {
		position: absolute;
		right: 30rpx;
		top: 40rpx;
		width: 7rpx;
		height: 128rpx;
		background: linear-gradient(180deg, #8a8f9c, #3c4048);
		transform-origin: top center;
		transform: rotate(-13deg);
		border-radius: 6rpx;
	}

	.arm-head {
		position: absolute;
		right: 52rpx;
		top: 158rpx;
		width: 30rpx;
		height: 16rpx;
		border-radius: 8rpx;
		background: #2f333c;
		transform: rotate(-13deg);
		box-shadow: 0 4rpx 10rpx rgba(0, 0, 0, 0.4);
	}

	@keyframes spin {
		from {
			transform: rotate(0deg);
		}

		to {
			transform: rotate(360deg);
		}
	}

	.hint {
		margin-top: 30rpx;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.45);
	}

	/* ---------- 歌词 ---------- */
	.lyric-area {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		z-index: 3;
	}

	.lyric-hint {
		flex: none;
		height: 60rpx;
		line-height: 60rpx;
		text-align: center;
		position: relative;
	}

	.poster-entry {
		position: absolute;
		right: 28rpx;
		top: 9rpx;
		line-height: 1.4;
		padding: 6rpx 18rpx;
		font-size: 22rpx;
		color: #b6a6ff;
		border: 1rpx solid rgba(139, 108, 255, 0.45);
		border-radius: 22rpx;
	}

	.hint-txt {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.42);
	}

	.lyric-viewport {
		position: relative;
		flex: 1;
		min-height: 0;
		width: 100%;
		overflow: hidden;
	}

	.lyric-track {
		width: 100%;
		transition: transform 0.5s cubic-bezier(0.22, 0.61, 0.36, 1);
	}

	.lyric-track.dragging {
		transition: none;
	}

	.lyric-pad {
		height: 200rpx;
	}

	.lyric-line {
		min-height: 96rpx;
		padding: 8rpx 60rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.l-txt {
		font-size: 28rpx;
		color: rgba(255, 255, 255, 0.42);
		text-align: center;
		line-height: 48rpx;
	}

	.lyric-line.on .l-txt {
		font-size: 34rpx;
		font-weight: 700;
		color: #ffffff;
		text-shadow: 0 0 24rpx rgba(255, 255, 255, 0.35);
	}

	.lyric-empty {
		padding: 60rpx 40rpx;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.empty-main {
		font-size: 30rpx;
		color: rgba(255, 255, 255, 0.8);
	}

	.empty-sub {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.42);
		margin-top: 16rpx;
		text-align: center;
	}

	.empty-actions {
		display: flex;
		margin-top: 34rpx;
	}

	.act-btn {
		padding: 14rpx 34rpx;
		border-radius: 40rpx;
		border: 1rpx solid rgba(255, 255, 255, 0.2);
		margin: 0 10rpx;
	}

	.act-btn.primary {
		background: rgba(255, 255, 255, 0.14);
		border-color: rgba(255, 255, 255, 0.32);
	}

	.act-txt {
		font-size: 24rpx;
		color: #ffffff;
	}

	.act-txt.light {
		color: rgba(255, 255, 255, 0.6);
	}

	/* ---------- 歌曲信息 ---------- */
	.meta {
		position: relative;
		z-index: 3;
		padding: 10rpx 44rpx 0;
	}

	.meta-line {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.title {
		font-size: 44rpx;
		font-weight: 700;
		letter-spacing: 1rpx;
		max-width: 540rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.fav {
		width: 76rpx;
		height: 76rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.fav-ico {
		font-size: 42rpx;
		color: rgba(255, 255, 255, 0.55);
	}

	.fav-ico.on {
		color: #ff6b8b;
	}

	.sub-line {
		display: flex;
		align-items: center;
		margin-top: 14rpx;
	}

	.artist {
		font-size: 26rpx;
		color: rgba(255, 255, 255, 0.68);
		margin-right: 16rpx;
	}

	.chip {
		font-size: 18rpx;
		color: rgba(255, 255, 255, 0.55);
		border: 1rpx solid rgba(255, 255, 255, 0.22);
		border-radius: 6rpx;
		padding: 2rpx 10rpx;
		margin-right: 10rpx;
	}

	.chip.local {
		color: #9b8cff;
		border-color: rgba(155, 140, 255, 0.45);
	}

	.sub-desc {
		display: block;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.38);
		margin-top: 14rpx;
	}

	/* ---------- 进度 ---------- */
	.progress {
		position: relative;
		z-index: 3;
		padding: 10rpx 34rpx 0;
	}

	.time-row {
		display: flex;
		justify-content: space-between;
		padding: 0 12rpx;
		margin-top: -6rpx;
	}

	.t {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.45);
	}

	/* ---------- 音量浮层 ---------- */
	.vol-ico.on {
		color: #ffffff;
	}

	.vol-pop {
		position: fixed;
		right: 20rpx;
		bottom: 210rpx;
		z-index: 12;
		width: 430rpx;
		padding: 22rpx 26rpx 10rpx;
		border-radius: 24rpx;
		background: rgba(28, 30, 38, 0.92);
		border: 1rpx solid rgba(255, 255, 255, 0.1);
		box-shadow: 0 16rpx 44rpx rgba(0, 0, 0, 0.45);
	}

	.vp-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.vp-title {
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.7);
	}

	.vp-mute {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.55);
		padding: 4rpx 12rpx;
		border-radius: 20rpx;
		border: 1rpx solid rgba(255, 255, 255, 0.16);
	}

	.vp-slider {
		margin: 4rpx 0 0;
	}

	/* ---------- 倍速浮层 ---------- */
	.rate-ico {
		font-size: 24rpx;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.72);
	}

	.rate-ico.on {
		color: #ffffff;
	}

	.rate-pop {
		position: fixed;
		left: 20rpx;
		right: 20rpx;
		bottom: 210rpx;
		z-index: 12;
		padding: 22rpx 24rpx 18rpx;
		border-radius: 24rpx;
		background: rgba(20, 22, 29, 0.97);
		border: 1rpx solid rgba(255, 255, 255, 0.1);
		box-shadow: 0 16rpx 44rpx rgba(0, 0, 0, 0.45);
	}

	.rate-grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		margin-top: 14rpx;
	}

	.rate-chip {
		width: 150rpx;
		height: 52rpx;
		line-height: 52rpx;
		text-align: center;
		margin-bottom: 12rpx;
		border-radius: 26rpx;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.6);
		background: rgba(255, 255, 255, 0.06);
		border: 1rpx solid rgba(255, 255, 255, 0.08);
	}

	.rate-chip.on {
		color: #ffffff;
		background: rgba(120, 140, 255, 0.34);
		border-color: rgba(150, 165, 255, 0.6);
	}

	/* ---------- 睡眠定时 ---------- */
	.nav-right {
		display: flex;
		align-items: center;
	}

	.sleep-btn {
		margin-right: 16rpx;
	}

	.sleep-btn.on {
		background: rgba(120, 140, 255, 0.22);
		border: 1rpx solid rgba(150, 165, 255, 0.45);
	}

	.moon {
		font-size: 34rpx;
		color: rgba(255, 255, 255, 0.8);
		line-height: 1;
	}

	.sleep-mini {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.92);
	}

	.sleep-pop {
		position: fixed;
		left: 20rpx;
		right: 20rpx;
		bottom: 210rpx;
		z-index: 12;
		padding: 22rpx 24rpx 16rpx;
		border-radius: 24rpx;
		background: #14161d;
		border: 1rpx solid rgba(255, 255, 255, 0.1);
		box-shadow: 0 16rpx 44rpx rgba(0, 0, 0, 0.45);
	}

	.sleep-grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		margin-top: 14rpx;
	}

	.sleep-chip {
		width: 218rpx;
		height: 52rpx;
		line-height: 52rpx;
		text-align: center;
		margin-bottom: 12rpx;
		border-radius: 26rpx;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.6);
		background: rgba(255, 255, 255, 0.06);
		border: 1rpx solid rgba(255, 255, 255, 0.08);
	}

	.sleep-chip.on {
		color: #ffffff;
		background: rgba(120, 140, 255, 0.34);
		border-color: rgba(150, 165, 255, 0.6);
	}

	.sleep-tip {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.42);
		margin-top: 2rpx;
	}

	/* ---------- 控制 ---------- */
	.controls {
		position: relative;
		z-index: 3;
		height: 170rpx;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 12rpx;
	}

	.ctl {
		width: 78rpx;
		height: 100rpx;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	.ctl-ico {
		font-size: 34rpx;
		color: rgba(255, 255, 255, 0.72);
	}

	.ctl-label {
		font-size: 18rpx;
		color: rgba(255, 255, 255, 0.4);
		margin-top: 6rpx;
	}

	.list-ico {
		display: flex;
		flex-direction: column;
	}

	.li-line {
		width: 36rpx;
		height: 3rpx;
		background: rgba(255, 255, 255, 0.72);
		margin: 3rpx 0;
		border-radius: 3rpx;
	}

	.li-line.short {
		width: 24rpx;
	}

	.ctl.main {
		width: 132rpx;
		height: 132rpx;
		border-radius: 50%;
		background: #ffffff;
		box-shadow: 0 14rpx 40rpx rgba(0, 0, 0, 0.4);
	}

	.tri-big {
		width: 0;
		height: 0;
		border-left: 34rpx solid #16181d;
		border-top: 22rpx solid transparent;
		border-bottom: 22rpx solid transparent;
		margin-left: 8rpx;
	}

	.pause-big {
		display: flex;
	}

	.pb {
		width: 9rpx;
		height: 40rpx;
		background: #16181d;
		border-radius: 4rpx;
		margin: 0 4rpx;
	}

	.tri-l {
		width: 0;
		height: 0;
		border-right: 24rpx solid rgba(255, 255, 255, 0.85);
		border-top: 18rpx solid transparent;
		border-bottom: 18rpx solid transparent;
	}

	.tri-r {
		width: 0;
		height: 0;
		border-left: 24rpx solid rgba(255, 255, 255, 0.85);
		border-top: 18rpx solid transparent;
		border-bottom: 18rpx solid transparent;
	}

	.v-bar {
		width: 4rpx;
		height: 36rpx;
		background: rgba(255, 255, 255, 0.85);
		border-radius: 4rpx;
	}

	.ctl {
		flex-direction: row;
	}

	.ctl.prev,
	.ctl.next {
		gap: 0;
	}

	.ctl.prev .v-bar {
		margin-left: 8rpx;
	}

	.ctl.next .v-bar {
		margin-right: 8rpx;
	}

	.ctl.mode {
		flex-direction: column;
	}

	.footer {
		position: relative;
		z-index: 3;
		padding: 4rpx 0 18rpx;
		display: flex;
		justify-content: center;
	}

	.footer-txt {
		font-size: 18rpx;
		color: rgba(255, 255, 255, 0.28);
	}

	/* ---------- 播放列表弹层 ---------- */
	.sheet-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.45);
		z-index: 20;
		display: flex;
		align-items: flex-end;
	}

	.sheet {
		width: 100%;
		max-height: 68vh;
		background: #14161d;
		border-radius: 28rpx 28rpx 0 0;
		padding: 14rpx 0 30rpx;
		display: flex;
		flex-direction: column;
	}

	.sheet-bar {
		width: 76rpx;
		height: 8rpx;
		border-radius: 8rpx;
		background: rgba(255, 255, 255, 0.18);
		margin: 0 auto 14rpx;
	}

	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 34rpx 16rpx;
	}

	.sheet-title {
		font-size: 28rpx;
		font-weight: 700;
	}

	.sheet-close {
		font-size: 34rpx;
		color: rgba(255, 255, 255, 0.5);
		padding: 0 10rpx;
	}

	.sheet-body {
		flex: 1;
		min-height: 0;
		height: 52vh;
	}

	.sl-item {
		display: flex;
		align-items: center;
		padding: 16rpx 34rpx;
	}

	.sl-cover {
		width: 76rpx;
		height: 76rpx;
		border-radius: 12rpx;
	}

	.sl-ph {
		background: linear-gradient(135deg, #2a2145, #1b2a4a);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.sl-ph-txt {
		font-size: 26rpx;
		color: #9b8cff;
	}

	.sl-info {
		flex: 1;
		min-width: 0;
		margin-left: 20rpx;
		display: flex;
		flex-direction: column;
	}

	.sl-title {
		font-size: 26rpx;
		color: rgba(255, 255, 255, 0.82);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.sl-title.on {
		color: #ffffff;
		font-weight: 700;
	}

	.sl-artist {
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.4);
		margin-top: 6rpx;
	}

	.sl-badge {
		font-size: 18rpx;
		color: #a794ff;
	}

	.sl-acts {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
	}

	.sl-act {
		font-size: 18rpx;
		color: rgba(255, 255, 255, 0.45);
		padding: 3rpx 12rpx;
		border-radius: 14rpx;
		border: 1rpx solid rgba(255, 255, 255, 0.14);
		margin-bottom: 6rpx;
	}

	/* 歌词海报 */
	.poster-canvas {
		position: fixed;
		left: -2000px;
		top: 0;
		width: 540px;
		height: 720px;
	}

	.poster-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		z-index: 900;
		background: rgba(0, 0, 0, 0.86);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.poster-box {
		width: 600rpx;
		max-height: 88vh;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.poster-img {
		width: 600rpx;
		border-radius: 16rpx;
	}

	.poster-acts {
		display: flex;
		margin-top: 28rpx;
	}

	.p-btn {
		padding: 18rpx 40rpx;
		border-radius: 40rpx;
		background: #8b6cff;
		margin: 0 12rpx;
	}

	.p-btn.ghost {
		background: rgba(255, 255, 255, 0.1);
	}

	.p-txt {
		font-size: 26rpx;
		color: #ffffff;
	}

	.p-txt.ghost {
		color: rgba(255, 255, 255, 0.7);
	}
</style>
