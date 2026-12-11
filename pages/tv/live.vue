<template>
	<view class="page safe-top">
		<view class="hero">
			<view class="row">
				<text class="back" @click="goBack">‹</text>
				<text class="logo">直播</text>
				<text class="ver">{{ filtered.length }} / {{ total }}</text>
				<view class="favbtn" @click="goFav">
					<text class="favtxt">★ 收藏 {{ favN }}</text>
				</view>
			</view>
			<text class="sub">央视卫视 + 港澳台 + 海外中文，频道名已全部汉化</text>
			<text class="sub" v-if="hiddenN > 0">已按安全策略隐藏 {{ hiddenN }} 个不加密的频道（影视点播不受影响）</text>
		</view>

		<view class="search">
			<input class="ipt" v-model="kw" placeholder="搜频道，如 湖南 / CCTV5 / 凤凰" placeholder-class="ph" />
		</view>

		<scroll-view class="chips" scroll-x="true" :show-scrollbar="false">
			<view class="chip" v-for="(g, i) in groups" :key="i" :class="{ on: g === group }" @click="group = g">
				<text>{{ g }}</text>
			</view>
		</scroll-view>

		<scroll-view class="chips" scroll-x="true" :show-scrollbar="false">
			<view class="chip sm" v-for="(p, i) in playlists" :key="i" :class="{ on: p === list }" @click="list = p">
				<text>{{ p }}</text>
			</view>
		</scroll-view>

		<view class="list">
			<view class="row2" v-for="(c, i) in shown" :key="i" @click="play(c)">
				<view class="lminfo">
					<text class="cn">{{ c.name }}</text>
					<text class="cg">{{ c.group }} · {{ c.playlist }}</text>
				</view>
				<text class="fstar" :class="{ onf: !!favSet[c.url] }" @click.stop="toggle(c)">{{ favSet[c.url] ? '★' : '☆' }}</text>
				<text class="playico">▶</text>
			</view>
		</view>

		<view class="more" v-if="shown.length < filtered.length" @click="limit += 80">
			<text>加载更多（还有 {{ filtered.length - shown.length }} 个）</text>
		</view>

		<view class="empty" v-if="!filtered.length">
		<text>没有匹配的频道</text>
		</view>

		<view class="bottom-space"></view>
	</view>
</template>

<script>
	import { LIVE_CHANNELS, LIVE_GROUPS } from '@/utils/tv/live-data.js';
	import { filterChannels } from '@/utils/tv/policy.js';
	import { takeReload } from '@/utils/tv/reload-flag.js';
	import { getFavs, toggleFav } from '@/utils/tv/favs.js';

	// 只留能播的台：不加密的 http 流在关掉明文流量后必然黑屏，不如直接不显示
	const AVAIL = filterChannels(LIVE_CHANNELS);

	// 央视置顶，其次卫视、地方台、港澳台、海外中文
	const RANK = { '央视': 0, '卫视': 1, '地方台': 2, '港澳台': 3, '海外中文': 4 };

	function sortChannels(list) {
		const rankOf = (c) => (RANK[c.group] === undefined ? 9 : RANK[c.group]);
		return list
			.map((c, i) => ({ c: c, i: i }))
			.sort((a, b) => rankOf(a.c) - rankOf(b.c) || a.i - b.i)
			.map((x) => x.c);
	}

	export default {
		data() {
			return {
				kw: '',
				group: '全部',
				list: '全部来源',
				groups: ['全部'].concat(LIVE_GROUPS),
				playlists: ['全部来源', '央视卫视直播', '全球中文台'],
				channels: sortChannels(AVAIL),
				total: AVAIL.length,
				hiddenN: LIVE_CHANNELS.length - AVAIL.length,
				limit: 80,
				favSet: {},
				favN: 0
			};
		},
		computed: {
			filtered() {
				const k = this.kw.trim().toLowerCase();
				return this.channels.filter((c) => {
					if (this.group !== '全部' && c.group !== this.group) return false;
					if (this.list !== '全部来源' && c.playlist !== this.list) return false;
					if (k && c.name.toLowerCase().indexOf(k) < 0) return false;
					return true;
				});
			},
			shown() {
				return this.filtered.slice(0, this.limit);
			}
		},
		watch: {
			kw() {
				this.limit = 80;
			},
			group() {
				this.limit = 80;
			},
			list() {
				this.limit = 80;
			}
		},
		onShow() {
			this.refreshFav();
			if (takeReload()) {
				setTimeout(() => {
					try {
						plus.webview.currentWebview().reload();
					} catch (e) {}
				}, 60);
			}
		},
		methods: {
			refreshFav() {
				const list = getFavs();
				const m = {};
				list.forEach((x) => (m[x.url] = 1));
				this.favSet = m;
				this.favN = list.length;
			},
			toggle(c) {
				const on = toggleFav(c);
				this.favSet = Object.assign({}, this.favSet, { [c.url]: on ? 1 : 0 });
				this.favN = Object.keys(this.favSet).filter((k) => this.favSet[k]).length;
				uni.showToast({ title: on ? '已收藏「' + c.name + '」' : '已取消收藏', icon: 'none' });
			},
			goBack() {
				uni.navigateBack();
			},
			goFav() {
				uni.navigateTo({ url: '/pages/tv/fav' });
			},
			play(c) {
				const q =
					'url=' + encodeURIComponent(c.url) +
					'&title=' + encodeURIComponent(c.name + '（直播）');
				uni.navigateTo({ url: '/pages/tv/player?' + q });
			}
		}
	}
</script>

<style>
	.page {
		padding: 0 24rpx;
	}

	.hero {
		padding: 24rpx 8rpx 4rpx;
	}

	.row {
		display: flex;
		align-items: flex-end;
	}

	.logo {
		font-size: 48rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.back {
		font-size: 44rpx;
		color: #cfd3dd;
		line-height: 1;
		padding: 0 14rpx 6rpx 0;
	}

	.ver {
		font-size: 22rpx;
		color: #7a8193;
		margin-left: 16rpx;
		margin-bottom: 6rpx;
	}

	.sub {
		display: block;
		font-size: 24rpx;
		color: #7a8193;
		margin-top: 8rpx;
	}

	.favbtn {
		margin-left: auto;
		padding: 8rpx 22rpx;
		border-radius: 30rpx;
		background: #171a21;
		border: 1rpx solid #2a2e38;
		margin-bottom: 2rpx;
	}

	.favtxt {
		font-size: 22rpx;
		color: #ff8a5c;
	}

	.fstar {
		font-size: 36rpx;
		color: #4a4f5c;
		padding: 0 12rpx 0 8rpx;
		line-height: 1;
	}

	.fstar.onf {
		color: #ff6a3d;
	}

	.search {
		margin: 20rpx 0 8rpx;
		background: #171a21;
		border: 1rpx solid #262a34;
		border-radius: 44rpx;
		padding: 8rpx 28rpx;
	}

	.ipt {
		height: 64rpx;
		color: #e8e8ee;
		font-size: 28rpx;
	}

	.ph {
		color: #5b6172;
	}

	.chips {
		white-space: nowrap;
		margin: 14rpx 0 0;
		width: 100%;
	}

	.chip {
		display: inline-block;
		padding: 10rpx 26rpx;
		margin-right: 14rpx;
		border-radius: 30rpx;
		background: #171a21;
		border: 1rpx solid #242833;
	}

	.chip.sm {
		padding: 8rpx 20rpx;
	}

	.chip text {
		font-size: 24rpx;
		color: #9aa0b2;
	}

	.on {
		background: #ff6a3d;
		border-color: #ff6a3d;
	}

	.on text {
		color: #ffffff;
	}

	.list {
		margin-top: 12rpx;
	}

	.row2 {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 24rpx 20rpx;
		background: #14161c;
		border: 1rpx solid #21242d;
		border-radius: 16rpx;
		margin-bottom: 12rpx;
	}

	.lminfo {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.cn {
		font-size: 28rpx;
		color: #e8e8ee;
	}

	.cg {
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 6rpx;
	}

	.playico {
		color: #ff6a3d;
		font-size: 26rpx;
		margin-left: 16rpx;
	}

	.empty {
		padding: 80rpx 0;
		text-align: center;
		color: #6b7180;
		font-size: 26rpx;
	}

	.more {
		margin: 8rpx 0 24rpx;
		padding: 26rpx 0;
		text-align: center;
		background: #171a21;
		border: 1rpx solid #242833;
		border-radius: 16rpx;
	}

	.more text {
		font-size: 24rpx;
		color: #9aa0b2;
	}

	.bottom-space {
		height: 140rpx;
	}
</style>
