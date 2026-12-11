<template>
	<view class="ms-lyrics">
		<view class="ms-ly-head" :style="{ paddingTop: (top + 14) + 'px' }">
			<view class="ms-ly-disc" :class="{ paused: !playing }">
				<image v-if="cur && cur.cover" class="ms-ly-cover" :src="cur.cover" mode="aspectFill" />
				<view v-else class="ms-ly-cover ms-cover-ph">
					<text class="ms-cover-ph-txt">{{ cur ? (cur.title || '?').slice(0, 1) : '♪' }}</text>
				</view>
			</view>
			<view class="ms-ly-meta">
				<text class="ms-ly-title">{{ cur ? cur.title : '暂未选择歌曲' }}</text>
				<text class="ms-ly-artist">{{ cur ? cur.artist : '' }}</text>
				<text class="ms-ly-tip">点歌词跳到那一句 · 点右上角 × 或返回键收起</text>
			</view>
			<text class="ms-ly-close" @click="$emit('close')">×</text>
		</view>
		<scroll-view scroll-y class="ms-ly-scroll" :scroll-into-view="lyInto" scroll-with-animation>
			<view class="ms-ly-pad"></view>
			<view v-for="(ln, i) in lyricLines" :key="i" :id="'ln-' + i" class="ms-ly-line" :class="{ on: i === lyricIndex, past: i < lyricIndex }"
				@click="seekLine(ln)">
				<text class="ms-ly-txt">{{ ln.text || '♪' }}</text>
			</view>
			<view v-if="!lyricLines.length" class="ms-ly-empty">
				<text class="ms-ly-empty-txt">{{ cur ? '这首歌没有歌词' : '搜一首歌来听吧' }}</text>
			</view>
			<view class="ms-ly-pad"></view>
		</scroll-view>
		<slider class="ms-slider" :value="progPct" max="100" block-size="14" activeColor="#7c6cff" backgroundColor="#2a2e3a" @change="onSeek" />
		<view class="ms-ly-time">
			<text class="ms-time-txt">{{ timeCur }}</text>
			<text class="ms-time-txt">{{ timeDur }}</text>
		</view>
		<!-- 音量 -->
		<view class="ms-vol">
			<text class="ms-vol-txt" @click="toggleMute">{{ state.muted || state.volume === 0 ? '静音' : '音量' }}</text>
			<slider class="ms-vol-slider" :value="volPct" max="100" block-size="12" activeColor="#7c6cff" backgroundColor="#2a2e3a" @changing="onVol" @change="onVol" />
		</view>
		<view class="ms-ly-ctrl">
			<view class="ms-ctl" @click="cycleMode">
				<text class="ms-ctl-txt">{{ modeLabel }}</text>
			</view>
			<view class="ms-ctl" @click="prev">
				<view class="ms-ico big"><view class="ms-ico-bar"></view><text class="ms-ico-tri">◀</text></view>
			</view>
			<view class="ms-ctl-play" @click="toggle">
				<text v-if="!playing" class="ms-tri big">▶</text>
				<view v-else class="ms-pause">
					<view class="ms-pbar"></view>
					<view class="ms-pbar"></view>
				</view>
			</view>
			<view class="ms-ctl" @click="next">
				<view class="ms-ico big"><text class="ms-ico-tri">▶</text><view class="ms-ico-bar"></view></view>
			</view>
			<view class="ms-ctl" @click="favCur">
				<text class="ms-heart big" :class="{ on: cur && isFav(cur.id) }">{{ cur && isFav(cur.id) ? '♥' : '♡' }}</text>
			</view>
		</view>
		<view class="ms-ly-acts">
			<text class="ms-act" @click="downloadCur">↓ 下载</text>
			<text class="ms-act" @click="$emit('add', cur)">＋ 加入歌单</text>
			<text v-if="cur && cur.ms" class="ms-act" @click="changeSrc">⇄ 换源重试</text>
		</view>
		<view class="ms-ly-acts">
			<text class="ms-act" @click="$emit('queue')">≡ 播放队列</text>
			<text class="ms-act" @click="sleepMenu">{{ sleepLabel }}</text>
			<text class="ms-act" @click="rateMenu">倍速 {{ rateLabel }}</text>
		</view>

	</view>
</template>

<script>
	import { state, toggle, next, prev, current, isFavorite, toggleFavorite, seek, setMode, formatTime, playList, setVolume, toggleMute, setRate, setSleepTimer, clearSleepTimer } from '@/store/player.js'
	import { remember, getTrack } from '@/utils/musicSquare.js'
	import { computed } from 'vue'

	export default {
		props: { top: { type: Number, default: 44 } },
		emits: ['close', 'queue', 'add'],
		setup() {
			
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
			const volPct = computed(() => Math.round((state.muted ? 0 : state.volume) * 100))
			const rateLabel = computed(() => (state.rate && state.rate !== 1) ? state.rate + 'x' : '1.0x')
			const sleepLabel = computed(() => {
				if (state.sleepMode === 'track') return '定时：本曲后停'
				if (state.sleepMode === 'off' || !state.sleepMode) return '定时关闭'
				return '定时：' + Math.max(1, Math.ceil(state.sleepRemaining / 60)) + ' 分钟'
			})

			function isFav(id) { return isFavorite(id) }
			function favCur() {
				const c = cur.value
				if (!c) return
				const on = toggleFavorite(c.id)
				if (on && c.ms) remember(getTrack(c.id) || c)
				uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none', duration: 900 })
			}
			function cycleMode() { setMode((state.mode + 1) % 3) }
			function onSeek(e) { if (state.duration) seek(e.detail.value / 100 * state.duration) }
			function seekLine(ln) { if (ln && typeof ln.time === 'number') seek(ln.time) }
			function onVol(e) { setVolume(e.detail.value / 100) }
			function changeSrc() {
				const c = cur.value
				if (!c) return
				c.detailsLoaded = false
				playList(state.list.slice(), state.index)
			}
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

			return {
				state,
				cur, playing, lyricLines, lyricIndex, lyInto, progPct, timeCur, timeDur, modeLabel, volPct, rateLabel, sleepLabel,
				isFav, favCur, cycleMode, onSeek, seekLine, onVol, toggleMute, changeSrc, downloadCur, sleepMenu, rateMenu,
				toggle, next, prev
			}
		}
	}
</script>

<style scoped>
	.ms-lyrics {
		position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 100;
		max-width: 750px; margin: 0 auto;
		background-image: linear-gradient(160deg, #1a1630, #0f1115 70%);
		display: flex; flex-direction: column; padding: 0 32rpx;
		box-sizing: border-box;
	}
	
	.ms-ly-head { display: flex; flex-direction: row; align-items: center; padding: 28rpx 0 16rpx; flex-shrink: 0; }
	.ms-ly-disc { width: 110rpx; height: 110rpx; border-radius: 55rpx; overflow: hidden; flex-shrink: 0; animation: msSpin 18s linear infinite; }
	.ms-ly-disc.paused { animation-play-state: paused; }
	@keyframes msSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
	.ms-ly-cover { width: 110rpx; height: 110rpx; border-radius: 55rpx; }
	.ms-cover-ph { display: flex; background-color: #1f2430; justify-content: center; align-items: center; }
	.ms-cover-ph-txt { font-size: 24rpx; color: #5f6678; }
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
	.ms-ico { display: flex; flex-direction: row; align-items: center; justify-content: center; width: 44rpx; height: 44rpx; }
	.ms-ico-tri { font-size: 22rpx; color: #cfd3dd; line-height: 1; }
	.ms-ico-bar { width: 5rpx; height: 22rpx; background-color: #cfd3dd; border-radius: 2rpx; }
	.ms-ico.big { width: 56rpx; height: 56rpx; }
	.ms-ico.big .ms-ico-tri { font-size: 30rpx; }
	.ms-ico.big .ms-ico-bar { width: 6rpx; height: 28rpx; }
	.ms-tri { font-size: 30rpx; color: #ffffff; line-height: 1; margin-left: 6rpx; }
	.ms-tri.big { font-size: 44rpx; }
	.ms-pause { display: flex; flex-direction: row; }
	.ms-pbar { width: 8rpx; height: 28rpx; background-color: #ffffff; border-radius: 3rpx; margin: 0 5rpx; }
	.ms-heart { font-size: 44rpx; color: #5a6070; }
	.ms-heart.on { color: #ff6b9d; }
	.ms-ly-acts { display: flex; flex-direction: row; justify-content: center; padding: 8rpx 0; flex-shrink: 0; }
	.ms-ly-acts:last-of-type { padding-bottom: 36rpx; }
	.ms-act { font-size: 23rpx; color: #cfd3dd; background-color: #1f2430; padding: 12rpx 24rpx; border-radius: 30rpx; margin: 0 10rpx; }

</style>
