<template>
	<view class="page safe-top">
		<view class="hero">
			<view class="row">
				<text class="back" @click="goBack">‹</text>
				<text class="logo">影视</text>
				<text class="ver">多源聚合 · v1.0.4</text>
				<view class="hisbtn" @click="goHistory">
					<text class="histxt">历史记录</text>
				</view>
			</view>
			<text class="sub">多源聚合搜索 · {{ liveCount }} 路中文直播</text>
		</view>

		<view class="search">
			<input class="ipt" v-model="wd" placeholder="输入片名，如 甄嬛传 / 三体" placeholder-class="ph"
				confirm-type="search" @confirm="doSearch" />
			<view class="btn" @click="doSearch">{{ loading ? '搜索中' : '搜索' }}</view>
		</view>

		<view class="sect" v-if="!resultMode">最新更新</view>
		<view class="sect" v-else>搜索结果 · {{ items.length }}</view>

		<view class="tips" v-if="loading">正在向 {{ sourceCount }} 个源请求，请稍候…</view>

		<view class="grid" v-if="items.length">
			<view class="card" v-for="(it, i) in items" :key="i" @click="openDetail(it)">
				<view class="cover">
					<text class="cover-txt">{{ (it.name || '?').slice(0, 1) }}</text>
					<image v-if="it.pic" class="cover-img" :src="it.pic" mode="aspectFill" @error="picFail(i)"></image>
				</view>
				<text class="nm">{{ it.name }}</text>
				<text class="rm">{{ it.remarks || it.type || ' ' }}</text>
			</view>
		</view>

		<view class="empty" v-if="!loading && !items.length">
			<text>{{ resultMode ? '没有找到结果，换关键词或到设置里换个源' : '暂无内容，请检查网络或点播源' }}</text>
		</view>

		<view class="more" v-if="items.length" @click="loadMore">{{ loadingMore ? '加载中…' : '加载更多' }}</view>

		<view class="bottom-space"></view>
	</view>
</template>

<script>
	import { latestAll, searchAll, searchOne, latestOne } from '@/utils/tv/api.js';
	import { enabledSources } from '@/utils/tv/sources.js';
	import { LIVE_CHANNELS } from '@/utils/tv/live-data.js';
	import { filterChannels } from '@/utils/tv/policy.js';
	import { takeReload } from '@/utils/tv/reload-flag.js';

	export default {
		data() {
			return {
				wd: '',
				items: [],
				loading: false,
				loadingMore: false,
				resultMode: false,
				pg: 1,
				sourceCount: 0,
				liveCount: filterChannels(LIVE_CHANNELS).length
			};
		},
		onLoad(opts) {
			const s = enabledSources();
			this.sourceCount = s.length;
			if (!s.length) return;
			// 从第四屏搜索框带词进来，直接出结果
			let wd = '';
			try {
				wd = decodeURIComponent((opts && opts.wd) || '');
			} catch (e) {}
			if (wd) {
				this.wd = wd;
				this.doSearch();
				return;
			}
			this.loadLatest();
		},
		onShow() {
			// 从横屏播放页返回后刷新本页，修正被放大的字号
			if (takeReload()) {
				setTimeout(() => {
					try {
						plus.webview.currentWebview().reload();
					} catch (e) {}
				}, 60);
			}
		},
		methods: {
			picFail(i) {
				const it = this.items[i];
				if (!it || !it.pic) return;
				// https 先降 http 再试一次，不行才退回首字
				if (/^https:\/\//i.test(it.pic)) {
					this.items[i].pic = it.pic.replace(/^https:\/\//i, 'http://');
				} else {
					this.items[i].pic = '';
				}
			},
			dedupe(list) {				const seen = {};
				const out = [];
				list.forEach((x) => {
					const k = x.name + '|' + (x.year || '');
					if (!seen[k]) {
						seen[k] = 1;
						out.push(x);
					}
				});
				return out;
			},
			loadLatest() {
				const s = enabledSources();
				if (!s.length) return;
				this.loading = true;
				this.sourceCount = s.length;
				latestAll(s)
					.then((list) => {
						this.items = this.dedupe(list).slice(0, 36);
					})
					.catch(() => {})
					.finally(() => {
						this.loading = false;
					});
			},
			doSearch() {
				const s = enabledSources();
				if (!s.length) {
					uni.showToast({ title: '请先到设置里启用点播源', icon: 'none' });
					return;
				}
				if (!this.wd.trim()) {
					this.resultMode = false;
					this.loadLatest();
					return;
				}
				this.resultMode = true;
				this.pg = 1;
				this.loading = true;
				this.sourceCount = s.length;
				searchAll(s, this.wd.trim())
					.then((list) => {
						this.items = list;
						if (!list.length) uni.showToast({ title: '没有搜到，换个关键词试试', icon: 'none' });
					})
					.catch(() => {})
					.finally(() => {
						this.loading = false;
					});
			},
			loadMore() {
				const s = enabledSources();
				if (!s.length || this.loadingMore) return;
				this.loadingMore = true;
				this.pg += 1;
				const done = (list) => {
					const merged = this.resultMode ? this.items.concat(list) : this.dedupe(this.items.concat(list));
					this.items = merged;
					if (!list.length) uni.showToast({ title: '没有更多了', icon: 'none' });
					this.loadingMore = false;
				};
				if (this.resultMode) {
					const tasks = s.map((src) =>
						searchOne(src, this.wd.trim(), this.pg)
							.then((l) => l.map((x) => Object.assign(x, { sourceName: src.name, sourceUrl: src.url })))
							.catch(() => [])
					);
					Promise.all(tasks)
						.then((all) => {
							let out = [];
							all.forEach((l) => (out = out.concat(l)));
							done(out);
						})
						.catch(() => (this.loadingMore = false));
				} else {
					const tasks = s.slice(0, 2).map((src) =>
						latestOne(src, this.pg)
							.then((l) => l.map((x) => Object.assign(x, { sourceName: src.name, sourceUrl: src.url })))
							.catch(() => [])
					);
					Promise.all(tasks)
						.then((all) => {
							let out = [];
							all.forEach((l) => (out = out.concat(l)));
							done(out);
						})
						.catch(() => (this.loadingMore = false));
				}
			},
			goBack() {
				uni.navigateBack();
			},
			goHistory() {
				uni.navigateTo({ url: '/pages/tv/history' });
			},
			openDetail(it) {
				const q =
					'id=' + encodeURIComponent(it.id) +
					'&src=' + encodeURIComponent(it.sourceUrl) +
					'&sn=' + encodeURIComponent(it.sourceName || '') +
					'&nm=' + encodeURIComponent(it.name || '') +
					'&pic=' + encodeURIComponent(it.pic || '');
				uni.navigateTo({ url: '/pages/tv/detail?' + q });
			}
		}
	}
</script>

<style>
	.page {
		padding: 0 24rpx;
	}

	.hero {
		padding: 24rpx 8rpx 8rpx;
	}

	.row {
		display: flex;
		align-items: flex-end;
	}

	.logo {
		font-size: 56rpx;
		font-weight: 700;
		color: #ffffff;
		letter-spacing: 2rpx;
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
		margin-bottom: 8rpx;
	}

	.sub {
		display: block;
		font-size: 24rpx;
		color: #7a8193;
		margin-top: 8rpx;
	}

	.hisbtn {
		margin-left: auto;
		padding: 8rpx 22rpx;
		border-radius: 30rpx;
		background: #171a21;
		border: 1rpx solid #2a2e38;
		margin-bottom: 4rpx;
	}

	.histxt {
		font-size: 22rpx;
		color: #ff8a5c;
	}

	.search {
		display: flex;
		align-items: center;
		margin: 24rpx 0 8rpx;
		background: #171a21;
		border: 1rpx solid #262a34;
		border-radius: 44rpx;
		padding: 8rpx 8rpx 8rpx 28rpx;
	}

	.ipt {
		flex: 1;
		height: 64rpx;
		color: #e8e8ee;
		font-size: 28rpx;
	}

	.ph {
		color: #5b6172;
	}

	.btn {
		background: #ff6a3d;
		color: #ffffff;
		font-size: 26rpx;
		padding: 0 32rpx;
		height: 64rpx;
		line-height: 64rpx;
		border-radius: 36rpx;
	}

	.sect {
		display: block;
		font-size: 30rpx;
		font-weight: 600;
		color: #ffffff;
		margin: 28rpx 8rpx 8rpx;
	}

	.tips {
		font-size: 24rpx;
		color: #7a8193;
		padding: 16rpx 8rpx;
	}

	.grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
	}

	.card {
		width: 32%;
		margin-bottom: 28rpx;
	}

	.cover {
		position: relative;
		width: 100%;
		height: 300rpx;
		border-radius: 14rpx;
		background: linear-gradient(160deg, #23273a 0%, #161922 100%);
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	.cover-txt {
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

	.cover-img {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
	}

	.poster {
		width: 100%;
		height: 300rpx;
		border-radius: 14rpx;
		background: #1b1e26;
	}

	.nm {
		display: block;
		font-size: 24rpx;
		color: #e8e8ee;
		margin-top: 10rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.rm {
		display: block;
		font-size: 20rpx;
		color: #6b7180;
		margin-top: 4rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.empty {
		padding: 80rpx 20rpx;
		text-align: center;
		color: #6b7180;
		font-size: 26rpx;
	}

	.more {
		text-align: center;
		padding: 20rpx;
		margin-bottom: 20rpx;
		color: #ff6a3d;
		font-size: 26rpx;
		border: 1rpx solid #2a2e38;
		border-radius: 40rpx;
	}

	.bottom-space {
		height: 140rpx;
	}
</style>
