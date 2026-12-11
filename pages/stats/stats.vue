<template>
	<view class="page">
		<view class="status-bar"></view>

		<view class="nav">
			<view class="back" @click="back">
				<view class="chev"></view>
			</view>
			<text class="nav-title">听歌统计</text>
			<view class="nav-right"></view>
		</view>

		<scroll-view scroll-y class="content">
			<!-- 总览 -->
			<view class="hero">
				<text class="hero-label">累计收听</text>
				<text class="hero-value">{{ totalText }}</text>
				<text class="hero-sub">从 {{ summary.since }} 开始 · 共听过 {{ summary.songCount }} 首</text>
			</view>

			<view class="grid">
				<view class="cell">
					<text class="cell-v">{{ summary.plays }}</text>
					<text class="cell-k">播放次数</text>
				</view>
				<view class="cell">
					<text class="cell-v">{{ todayText }}</text>
					<text class="cell-k">今日收听</text>
				</view>
				<view class="cell">
					<text class="cell-v">{{ avgText }}</text>
					<text class="cell-k">平均每天</text>
				</view>
			</view>

			<!-- 最近 7 天 -->
			<view class="card">
				<view class="card-head">
					<text class="card-title">最近 7 天</text>
					<text class="card-tip">{{ weekTotalText }}</text>
				</view>
				<view class="bars">
					<view v-for="d in days" :key="d.key" class="bar-col">
						<view class="bar-wrap">
							<view class="bar" :class="{ zero: d.sec === 0 }"
								:style="{ height: barH(d.sec) + 'rpx' }"></view>
						</view>
						<text class="bar-v">{{ d.sec ? Math.round(d.sec / 60) : '' }}</text>
						<text class="bar-k">{{ d.label }}</text>
					</view>
				</view>
			</view>

			<!-- 最常听 -->
			<view class="card">
				<view class="card-head">
					<text class="card-title">最常听</text>
					<text class="card-tip">按收听时长</text>
				</view>
				<view v-if="top.length === 0" class="empty">
					<text class="empty-txt">还没有足够的数据，先去听几首吧</text>
				</view>
				<view v-for="(s, i) in top" :key="s.id" class="top-row">
					<text class="rank">{{ i + 1 }}</text>
					<view class="top-main">
						<view class="top-line">
							<text class="top-title">{{ s.title || '未知曲目' }}</text>
							<text class="top-meta">{{ fmt(s.sec) }} · {{ s.n }} 次</text>
						</view>
						<view class="top-bar-wrap">
							<view class="top-bar" :style="{ width: topW(s.sec) + '%' }"></view>
						</view>
					</view>
				</view>
			</view>

			<view class="foot">
				<text class="foot-txt">数据只存在这台手机里，不会上传</text>
				<text class="foot-reset" @click="reset">清空统计</text>
			</view>
			<view class="space"></view>
		</scroll-view>
	</view>
</template>

<script>
	import { recentDays, statsSummary, topSongs, formatDuration, resetStats } from '@/utils/stats.js'
	import { ref } from 'vue'

	export default {
		setup() {
			const summary = ref(statsSummary())
			const days = ref(recentDays(7))
			const top = ref(topSongs(5))
			const totalText = ref('')
			const todayText = ref('')
			const avgText = ref('')
			const weekTotalText = ref('')
			const maxSec = ref(1)

			const refresh = () => {
				summary.value = statsSummary()
				days.value = recentDays(7)
				top.value = topSongs(5)
				totalText.value = formatDuration(summary.value.totalSec)
				todayText.value = formatDuration(summary.value.today)
				avgText.value = formatDuration(summary.value.avgSec)
				const week = days.value.reduce((a, b) => a + b.sec, 0)
				weekTotalText.value = '本周 ' + formatDuration(week)
				maxSec.value = Math.max(1, ...days.value.map(d => d.sec))
			}
			refresh()

			const barH = sec => (sec <= 0 ? 4 : Math.max(10, Math.round(sec / maxSec.value * 150)))
			const topMax = () => Math.max(1, ...top.value.map(s => s.sec))
			const topW = sec => Math.max(6, Math.round(sec / topMax() * 100))
			const fmt = sec => formatDuration(sec)

			const reset = () => {
				uni.showModal({
					title: '清空听歌统计',
					content: '会删掉累计时长、播放次数和每日曲线，清空后无法恢复。',
					confirmText: '清空',
					success: r => {
						if (!r.confirm) return
						resetStats()
						refresh()
						uni.showToast({ title: '已清空', icon: 'none' })
					}
				})
			}

			return {
				summary, days, top, totalText, todayText, avgText, weekTotalText,
				barH, topW, fmt, refresh, reset
			}
		},
		onShow() {
			if (this.refresh) this.refresh()
		},
		methods: {
			back() { uni.navigateBack() }
		}
	}
</script>

<style lang="scss">
	.page {
		min-height: 100vh;
		background: #0f1115;
		display: flex;
		flex-direction: column;
	}
	.status-bar {
		height: var(--status-bar-height);
	}
	.nav {
		height: 88rpx;
		display: flex;
		align-items: center;
		padding: 0 28rpx;
		justify-content: space-between;
	}
	.back {
		width: 60rpx;
		height: 60rpx;
		display: flex;
		align-items: center;
	}
	.chev {
		width: 18rpx;
		height: 18rpx;
		border-left: 3rpx solid #cfd3dc;
		border-bottom: 3rpx solid #cfd3dc;
		transform: rotate(45deg);
		margin-left: 6rpx;
	}
	.nav-title {
		color: #e9e9f2;
		font-size: 34rpx;
		font-weight: 600;
	}
	.nav-right { width: 60rpx; }

	.content {
		flex: 1;
		width: 100%;
		box-sizing: border-box;
		padding: 0 28rpx;
	}

	.hero {
		margin-top: 20rpx;
		padding: 44rpx 36rpx;
		border-radius: 28rpx;
		background: linear-gradient(140deg, #2b2350 0%, #1a1c2b 70%);
	}
	.hero-label { color: #a8a3c9; font-size: 24rpx; }
	.hero-value {
		display: block;
		margin-top: 12rpx;
		color: #ffffff;
		font-size: 64rpx;
		font-weight: 700;
	}
	.hero-sub {
		display: block;
		margin-top: 10rpx;
		color: #8f8aa8;
		font-size: 24rpx;
	}

	.grid {
		display: flex;
		margin-top: 20rpx;
		gap: 16rpx;
	}
	.cell {
		flex: 1;
		padding: 26rpx 0;
		border-radius: 22rpx;
		background: #171a23;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.cell-v { color: #e9e9f2; font-size: 32rpx; font-weight: 600; }
	.cell-k { color: #757b8c; font-size: 22rpx; margin-top: 8rpx; }

	.card {
		margin-top: 22rpx;
		padding: 30rpx 30rpx 24rpx;
		border-radius: 24rpx;
		background: #171a23;
	}
	.card-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.card-title { color: #e9e9f2; font-size: 30rpx; font-weight: 600; }
	.card-tip { color: #757b8c; font-size: 22rpx; }

	.bars {
		display: flex;
		margin-top: 30rpx;
		align-items: flex-end;
	}
	.bar-col {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.bar-wrap { height: 170rpx; display: flex; align-items: flex-end; }
	.bar {
		width: 26rpx;
		border-radius: 10rpx 10rpx 4rpx 4rpx;
		background: linear-gradient(180deg, #8b6cff 0%, #5a4bd0 100%);
	}
	.bar.zero { background: #262a36; }
	.bar-v { color: #6d7385; font-size: 20rpx; height: 30rpx; line-height: 30rpx; }
	.bar-k { color: #6d7385; font-size: 20rpx; }

	.empty { padding: 30rpx 0; }
	.empty-txt { color: #6d7385; font-size: 24rpx; }

	.top-row {
		display: flex;
		align-items: center;
		margin-top: 24rpx;
	}
	.rank {
		width: 40rpx;
		color: #8b6cff;
		font-size: 26rpx;
		font-weight: 600;
	}
	.top-main { flex: 1; }
	.top-line {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.top-title {
		color: #dfe1ea;
		font-size: 26rpx;
		max-width: 420rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.top-meta { color: #757b8c; font-size: 22rpx; }
	.top-bar-wrap {
		height: 6rpx;
		margin-top: 12rpx;
		background: #242835;
		border-radius: 3rpx;
		overflow: hidden;
	}
	.top-bar { height: 100%; background: #8b6cff; border-radius: 3rpx; }

	.foot {
		margin-top: 30rpx;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.foot-txt { color: #5b6070; font-size: 22rpx; }
	.foot-reset { color: #b98c8c; font-size: 24rpx; }
	.space { height: 60rpx; }
</style>
