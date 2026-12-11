<template>
	<view class="page">
		<view class="status-bar"></view>

		<view class="nav">
			<view class="back" @click="back">
				<view class="chev"></view>
			</view>
			<text class="nav-title">歌单</text>
			<view class="nav-right"></view>
		</view>

		<scroll-view scroll-y class="content">
			<view class="hero">
				<image class="hero-cover" :src="pl.cover" mode="aspectFill" />
				<view class="hero-mask"></view>
				<view class="hero-info">
					<text class="hero-name">{{ pl.name }}</text>
					<text class="hero-desc">{{ pl.desc }}</text>
					<text class="hero-count">{{ list.length }} 首 · 本地歌单</text>
				</view>
			</view>

			<view class="actions">
				<view class="play-all" @click="playAll">
					<view class="tri"></view>
					<text class="play-all-txt">播放全部</text>
				</view>
			</view>

			<view class="song-list">
				<view v-for="(s, i) in list" :key="s.id" class="song" @click="playOne(i)">
					<text class="idx">{{ i + 1 }}</text>
					<image class="song-cover" :src="s.cover" mode="aspectFill" />
					<view class="song-info">
						<text class="song-title" :class="{ on: isCur(s.id) }">{{ s.title }}</text>
						<text class="song-artist">{{ s.artist }} · {{ s.album }}</text>
					</view>
					<text class="arrow">›</text>
				</view>
			</view>

			<view class="space"></view>
		</scroll-view>
	</view>
</template>

<script>
	import { getPlaylistById, songs } from '@/utils/data.js'
	import { state, initPlayer, playList, playAt, current } from '@/store/player.js'
	import { ref, computed } from 'vue'

	export default {
		setup() {
			initPlayer()
			const pl = ref(null)
			const list = ref([])
			const playing = computed(() => state.playing)
			return { pl, list, playing, state }
		},
		onLoad(options) {
			const pl = getPlaylistById(options.id || 'night')
			if (!pl) {
				uni.showToast({ title: '歌单不存在', icon: 'none' })
				return
			}
			this.pl = pl
			this.list = pl.songIds.map(id => songs.find(s => s.id === id)).filter(Boolean)
		},
		methods: {
			back() { uni.navigateBack() },
			isCur(id) {
				const c = current()
				return c && c.id === id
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
			playAll() {
				if (!this.list.length) return
				playList(this.list, 0)
				this.openPlayer()
			},
			playOne(i) {
				playList(this.list, i)
				this.openPlayer()
			}
		}
	}
</script>

<style>
	.page {
		max-width: 750px;
		margin: 0 auto;
		height: 100vh;
		display: flex;
		flex-direction: column;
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

	.hero {
		position: relative;
		height: 420rpx;
		margin: 10rpx 24rpx 0;
		border-radius: 28rpx;
		overflow: hidden;
	}

	.hero-cover {
		width: 100%;
		height: 420rpx;
	}

	.hero-mask {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(180deg, rgba(0, 0, 0, 0.15) 0%, rgba(0, 0, 0, 0.78) 100%);
	}

	.hero-info {
		position: absolute;
		left: 34rpx;
		right: 34rpx;
		bottom: 32rpx;
	}

	.hero-name {
		font-size: 40rpx;
		font-weight: 800;
		color: #ffffff;
	}

	.hero-desc {
		display: block;
		font-size: 22rpx;
		color: rgba(255, 255, 255, 0.7);
		margin-top: 12rpx;
		line-height: 34rpx;
	}

	.hero-count {
		display: block;
		font-size: 20rpx;
		color: rgba(255, 255, 255, 0.45);
		margin-top: 14rpx;
	}

	.actions {
		padding: 24rpx 28rpx 8rpx;
	}

	.play-all {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 84rpx;
		border-radius: 42rpx;
		background: linear-gradient(135deg, #7c5cff, #3aa0ff);
	}

	.tri {
		width: 0;
		height: 0;
		border-top: 12rpx solid transparent;
		border-bottom: 12rpx solid transparent;
		border-left: 18rpx solid #ffffff;
		margin-right: 12rpx;
	}

	.play-all-txt {
		font-size: 28rpx;
		color: #ffffff;
		font-weight: 600;
	}

	.song-list {
		padding: 8rpx 16rpx;
	}

	.song {
		display: flex;
		align-items: center;
		padding: 16rpx;
		border-radius: 18rpx;
	}

	.idx {
		width: 50rpx;
		font-size: 24rpx;
		color: #6b7180;
		text-align: center;
	}

	.song-cover {
		width: 88rpx;
		height: 88rpx;
		border-radius: 16rpx;
	}

	.song-info {
		flex: 1;
		margin-left: 18rpx;
		overflow: hidden;
	}

	.song-title {
		font-size: 27rpx;
		color: #f2f3f7;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.song-title.on {
		color: #8f7bff;
	}

	.song-artist {
		display: block;
		font-size: 21rpx;
		color: #6b7180;
		margin-top: 8rpx;
	}

	.arrow {
		font-size: 30rpx;
		color: #3c4150;
	}

	.space {
		height: 60rpx;
	}
</style>
