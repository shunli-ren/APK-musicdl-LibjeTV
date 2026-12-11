<template>
	<view class="page safe-top">
		<view class="topbar">
			<text class="back" @click="back">‹ 返回</text>
			<text class="ttl">播放历史</text>
			<text class="clr" v-if="list.length" @click="clearAll">清空</text>
		</view>

		<view class="list" v-if="list.length">
			<view class="row" v-for="(r, i) in list" :key="r.key" @click="resume(r)">
				<image class="pic" :src="r.pic" mode="aspectFill"></image>
				<view class="info">
					<text class="nm">{{ r.title }}</text>
					<text class="pr">{{ progressText(r) }}</text>
					<text class="sub">{{ r.sn }} · {{ agoText(r.upd) }}</text>
				</view>
				<text class="del" @click.stop="del(i)">✕</text>
			</view>
		</view>

		<view class="empty" v-if="!list.length">
			<text>还没有播放记录</text>
			<text class="etip">看过的片子会自动记在这里，下次点一下就能接着看</text>
		</view>
	</view>
</template>

<script>
	import { getHistory, removeHistory, clearHistory, progressText, agoText } from '@/utils/tv/history.js';
	import { putSession } from '@/utils/tv/session.js';

	export default {
		data() {
			return {
				list: []
			};
		},
		onShow() {
			this.list = getHistory();
		},
		methods: {
			progressText,
			agoText,
			back() {
				uni.navigateBack();
			},
			del(i) {
				const r = this.list[i];
				if (!r) return;
				removeHistory(r.key);
				this.list = getHistory();
				uni.showToast({ title: '已删除', icon: 'none' });
			},
			clearAll() {
				uni.showModal({
					title: '清空历史',
					content: '确定清空全部播放记录？',
					success: (res) => {
						if (!res.confirm) return;
						clearHistory();
						this.list = [];
					}
				});
			},
			resume(r) {
				const eps = (r.eps || []).map((x) => ({ n: x.n, u: x.u }));
				const ei = Math.min(Number(r.ei || 0), Math.max(0, eps.length - 1));
				const cur = eps[ei];
				if (!cur || !cur.u) {
					uni.showToast({ title: '这条记录没有地址了', icon: 'none' });
					return;
				}
				const k = putSession({
					id: r.id,
					src: r.src,
					sn: r.sn,
					title: r.title,
					pic: r.pic,
					line: r.line || 0,
					eps: eps,
					ei: ei,
					pos: Number(r.pos || 0),
					urls: [cur.u]
				});
				uni.navigateTo({ url: '/pages/tv/player?k=' + k });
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
		padding: 18rpx;
		background: #14161c;
		border: 1rpx solid #21242d;
		border-radius: 16rpx;
		margin-bottom: 14rpx;
	}

	.pic {
		width: 120rpx;
		height: 168rpx;
		border-radius: 10rpx;
		background: #1b1e26;
		flex: none;
	}

	.info {
		flex: 1;
		margin-left: 20rpx;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.nm {
		font-size: 28rpx;
		color: #e8e8ee;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.pr {
		font-size: 24rpx;
		color: #ff8a5c;
		margin-top: 10rpx;
	}

	.sub {
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 8rpx;
	}

	.del {
		width: 56rpx;
		text-align: center;
		font-size: 26rpx;
		color: #5b6172;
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
</style>
