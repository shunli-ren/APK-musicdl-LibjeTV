<template>
	<view class="page safe-top">
		<view class="topbar">
			<text class="back" @click="back">‹ 返回</text>
			<text class="ttl">收藏频道</text>
			<text class="clr" v-if="list.length" @click="clearAll">清空</text>
		</view>

		<view class="list" v-if="list.length">
			<view class="row" v-for="(c, i) in list" :key="c.url" @click="play(c)">
				<view class="info">
					<text class="nm">{{ c.name }}</text>
					<text class="grp">{{ c.group }} · {{ c.playlist }}</text>
				</view>
				<text class="star" @click.stop="unfav(i)">★</text>
				<text class="playico">▶</text>
			</view>
		</view>

		<view class="secnote" v-if="hiddenN > 0">
			<text>另有 {{ hiddenN }} 个已收藏的台只有不加密地址，按安全策略暂不显示</text>
		</view>

		<view class="empty" v-if="!list.length">
			<text>还没有收藏频道</text>
			<text class="etip">去「直播」页，点频道右侧的 ☆ 就能收藏，收藏的台会集中在这里</text>
		</view>
	</view>
</template>

<script>
	import { getFavs, removeFav, clearFavs } from '@/utils/tv/favs.js';
	import { okUrl } from '@/utils/tv/policy.js';
	import { putSession } from '@/utils/tv/session.js';

	export default {
		data() {
			return {
				list: [],
				hiddenN: 0
			};
		},
		onShow() {
			const all = getFavs();
			const safe = all.filter((c) => c && okUrl(c.url));
			this.list = safe;
			this.hiddenN = all.length - safe.length;
		},
		methods: {
			back() {
				uni.navigateBack();
			},
			play(c) {
				const k = putSession({
					id: 'live:' + c.url,
					src: '',
					sn: '直播',
					title: c.name + '（直播）',
					pic: '',
					line: 0,
					eps: [{ n: '', u: c.url }],
					ei: 0,
					pos: 0,
					urls: [c.url]
				});
				uni.navigateTo({ url: '/pages/tv/player?k=' + k });
			},
			unfav(i) {
				const c = this.list[i];
				if (!c) return;
				removeFav(c.url);
				this.list = getFavs();
				uni.showToast({ title: '已取消收藏', icon: 'none' });
			},
			clearAll() {
				uni.showModal({
					title: '清空收藏',
					content: '确定清空全部收藏频道？',
					success: (res) => {
						if (!res.confirm) return;
						clearFavs();
						this.list = [];
					}
				});
			}
		}
	};
</script>

<style>
	.page {
		padding: 0 24rpx 60rpx;
	}

	.topbar {
		display: flex;
		align-items: center;
		padding: 16rpx 4rpx 22rpx;
	}

	.back {
		color: #cfd3dd;
		font-size: 28rpx;
		width: 140rpx;
	}

	.ttl {
		flex: 1;
		text-align: center;
		font-size: 32rpx;
		font-weight: 600;
		color: #ffffff;
	}

	.clr {
		width: 140rpx;
		text-align: right;
		font-size: 26rpx;
		color: #ff6a3d;
	}

	.row {
		display: flex;
		align-items: center;
		padding: 26rpx 20rpx;
		background: #14161c;
		border: 1rpx solid #21242d;
		border-radius: 16rpx;
		margin-bottom: 12rpx;
	}

	.info {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.nm {
		font-size: 28rpx;
		color: #e8e8ee;
	}

	.grp {
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 6rpx;
	}

	.star {
		color: #ff6a3d;
		font-size: 32rpx;
		padding: 0 18rpx;
	}

	.playico {
		color: #ff6a3d;
		font-size: 26rpx;
	}

	.empty {
		padding: 160rpx 40rpx;
		text-align: center;
	}

	.empty text {
		display: block;
		font-size: 28rpx;
		color: #7a8193;
	}

	.etip {
		font-size: 23rpx !important;
		color: #5b6172 !important;
		margin-top: 16rpx;
		line-height: 1.7;
	}

	.secnote {
		margin: 24rpx 8rpx 40rpx;
	}

	.secnote text {
		font-size: 22rpx;
		color: #5b6172;
		line-height: 1.7;
	}
</style>
