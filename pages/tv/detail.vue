<template>
	<view class="page safe-top">
		<view class="topbar">
			<text class="back" @click="back">‹ 返回</text>
			<view class="srcw" @click="openSwitch">
				<text class="src">{{ sn }}</text>
				<text class="srcchg">{{ switching ? ('→' + switchToName) : '换源' }}</text>
				<text class="chev">▾</text>
			</view>
		</view>

		<view class="hero">
			<image class="poster" :src="picUrl" mode="aspectFill" @error="picFail"></image>
			<view class="meta">
				<text class="name">{{ title }}</text>
				<text class="line">{{ [info.year, info.area, info.type].filter(Boolean).join(' · ') }}</text>
				<text class="line">{{ info.remarks }}</text>
			</view>
		</view>

		<view class="desc" v-if="info.desc">
			<text class="dtitle">简介</text>
			<text class="dtext" :class="{ fold: !descOpen }" @click="descOpen = !descOpen">{{ info.desc }}</text>
		</view>

		<view class="tips" v-if="loading || switching">正在获取剧集…</view>

		<view class="lines" v-if="lines.length > 1">
			<text class="ltitle">线路</text>
			<view class="lgrid">
				<view class="lchip" :class="{ on: i === lineIdx }" v-for="(l, i) in lines" :key="i"
					@click="useLine(i)">
					<text>{{ l.name }}</text>
				</view>
			</view>
		</view>

		<view class="eps" v-if="episodes.length">
			<text class="sect">选集 · {{ episodes.length }}</text>
			<view class="epgrid">
				<view class="ep" v-for="(ep, i) in episodes" :key="i" @click="play(ep)">
					<text>{{ ep.name }}</text>
				</view>
			</view>
		</view>

		<view class="empty" v-if="!loading && !switching && !episodes.length">
			<text>这个源没拿到播放地址，点右上角换个源试试</text>
		</view>

		<view class="mask" v-if="srcPanel" @click="srcPanel = false"></view>
		<view class="sp" v-if="srcPanel">
			<text class="spt">选择资源</text>
			<view class="sprow" v-for="(s, i) in srcList" :key="i" @click="pickSource(s)">
				<view class="spleft">
					<text class="spname">{{ s.name }}</text>
					<text class="spurl">{{ s.url }}</text>
				</view>
				<text class="sptag" :class="{ cur: s.url === src }">{{ s.url === src ? '当前' : '切换' }}</text>
			</view>
			<view class="spcancel" @click="srcPanel = false">取消</view>
		</view>
	</view>
</template>

<script>
	import { fetchDetail, findInSource, parseLines } from '@/utils/tv/api.js';
	import { enabledSources } from '@/utils/tv/sources.js';
	import { takeReload } from '@/utils/tv/reload-flag.js';
	import { putSession } from '@/utils/tv/session.js';

	export default {
		data() {
			return {
				id: '',
				src: '',
				sn: '',
				title: '',
				picUrl: '',
				info: {},
				lines: [],
				lineIdx: 0,
				loading: false,
				switching: false,
				descOpen: false,
				srcPanel: false,
				srcList: [],
				switchToName: ''
			};
		},
		computed: {
			episodes() {
				const l = this.lines[this.lineIdx];
				return (l && l.eps) || [];
			}
		},
		onLoad(opts) {
			this.id = decodeURIComponent(opts.id || '');
			this.src = decodeURIComponent(opts.src || '');
			this.sn = decodeURIComponent(opts.sn || '点播源');
			this.title = decodeURIComponent(opts.nm || '');
			this.picUrl = decodeURIComponent(opts.pic || '');
			this.load();
		},
		onShow() {
			if (takeReload()) {
				setTimeout(() => {
					try {
						plus.webview.currentWebview().reload();
					} catch (e) {}
				}, 60);
			}
		},
		methods: {
			picFail() {
				if (!this.picUrl) return;
				// https 先降 http 再试一次，再不行就交给渐变底
				if (/^https:\/\//i.test(this.picUrl)) {
					this.picUrl = this.picUrl.replace(/^https:\/\//i, 'http://');
				} else {
					this.picUrl = '';
				}
			},
			back() {
				uni.navigateBack();
			},
			load() {
				if (!this.id || !this.src) return;
				this.loading = true;
				fetchDetail({ name: this.sn, url: this.src }, this.id)
					.then((d) => {
						if (!d) return;
						this.applyDetail(d);
					})
					.catch(() => {
						uni.showToast({ title: '详情获取失败，请检查网络', icon: 'none' });
					})
					.finally(() => {
						this.loading = false;
					});
			},
			applyDetail(d) {
				this.info = d;
				if (d.name) this.title = d.name;
				if (d.pic) this.picUrl = d.pic;
				this.descOpen = false;
				this.lines = parseLines(d.playUrl);
				this.lineIdx = 0;
				if (!this.picUrl) this.fetchCoverFromOther();
			},
			// 当前源的图床不可用时，去别的源找同名片的海报
			fetchCoverFromOther() {
				const others = enabledSources().filter((s) => s.url !== this.src);
				if (!others.length || !this.title) return;
				let i = 0;
				const step = () => {
					if (i >= others.length || this.picUrl) return;
					const s = others[i++];
					findInSource(s, this.title, this.info && this.info.year)
						.then((hit) => {
							if (hit && hit.pic) {
								this.picUrl = hit.pic;
								return;
							}
							step();
						})
						.catch(() => step());
				};
				step();
			},
			// 右上角资源名：点击弹出换源面板
			openSwitch() {
				if (this.switching) return;
				this.srcList = enabledSources();
				if (!this.srcList.length) {
					uni.showModal({ title: '没有可用的源', content: '去设置里启用至少一个点播源。', showCancel: false });
					return;
				}
				this.srcPanel = true;
			},
			pickSource(s) {
				this.srcPanel = false;
				this.switchTo(s);
			},
			switchTo(s) {
				if (!s || s.url === this.src) return;
				this.switching = true;
				this.switchToName = s.name;
				uni.showLoading({ title: '在「' + s.name + '」里查找…', mask: true });
				findInSource(s, this.title, this.info.year)
					.then((hit) => {
						if (!hit) {
							uni.hideLoading();
							this.switching = false;
							uni.showModal({ title: '没找到', content: '「' + s.name + '」里搜不到《' + this.title + '》，换别的源试试。', showCancel: false });
							return;
						}
						void this.loadFrom(s, hit);
					})
					.catch((e) => {
						uni.hideLoading();
						this.switching = false;
						uni.showModal({ title: '换源失败', content: '「' + s.name + '」连不上：' + ((e && e.message) || '网络错误'), showCancel: false });
					});
			},
			loadFrom(s, hit) {
				fetchDetail({ name: s.name, url: s.url }, hit.id)
					.then((d) => {
						uni.hideLoading();
						if (!d) {
							uni.showModal({ title: '换源失败', content: '「' + s.name + '」里这部片取不到详情，换别的源试试。', showCancel: false });
							return;
						}
						this.id = hit.id;
						this.src = s.url;
						this.sn = s.name;
						this.applyDetail(d);
						uni.showToast({ title: '已切到「' + s.name + '」', icon: 'none' });
					})
					.catch((e) => {
						uni.hideLoading();
						uni.showModal({ title: '换源失败', content: '「' + s.name + '」详情获取失败：' + ((e && e.message) || '网络错误'), showCancel: false });
					})
					.finally(() => {
						this.switching = false;
					});
			},
			useLine(i) {
				if (i === this.lineIdx) return;
				this.lineIdx = i;
				uni.showToast({ title: '已切到' + this.lines[i].name, icon: 'none' });
			},
			play(ep) {
				// 把其它线路里同一集的地址一起带上，播放页播不动时自动换线
				const alts = [];
				this.lines.forEach((l) => {
					const same = l.eps.find((x) => x.name === ep.name);
					if (same && same.url && same.url !== ep.url) alts.push(same.url);
				});
				const list = this.episodes || [];
				let ei = list.findIndex((x) => x.name === ep.name && x.url === ep.url);
				if (ei < 0) ei = 0;
				// 当前线路的全部剧集，交给播放页做自动连播
				const eps = list.map((x) => ({ n: x.name, u: x.url }));
				// 各条线路的完整剧集表也带上：播放页的「线路 / 画质」面板靠它做同集换线
				const lineTbl = this.lines.map((l) => ({
					name: l.name,
					eps: (l.eps || []).map((x) => ({ n: x.name, u: x.url }))
				}));
				const k = putSession({
					id: this.id,
					src: this.src,
					sn: this.sn,
					title: this.title,
					pic: this.picUrl,
					line: this.lineIdx,
					eps: eps,
					ei: ei,
					pos: 0,
					lines: lineTbl,
					urls: alts.length ? [ep.url].concat(alts) : [ep.url]
				});
				uni.navigateTo({ url: '/pages/tv/player?k=' + k });
			}
		}
	}
</script>

<style>
	.page {
		padding: 0 24rpx 60rpx;
	}

	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16rpx 4rpx;
	}

	.back {
		color: #cfd3dd;
		font-size: 28rpx;
	}

	.srcw {
		display: flex;
		align-items: center;
		padding: 8rpx 18rpx;
		background: #171a21;
		border: 1rpx solid #262a34;
		border-radius: 30rpx;
	}

	.src {
		color: #cfd3dd;
		font-size: 24rpx;
	}

	.srcchg {
		color: #ff6a3d;
		font-size: 22rpx;
		margin-left: 10rpx;
	}

	.chev {
		color: #7a8193;
		font-size: 22rpx;
		margin-left: 6rpx;
	}

	.hero {
		display: flex;
		margin-top: 8rpx;
	}

	.poster {
		width: 220rpx;
		background: linear-gradient(160deg, #23273a 0%, #161922 100%);
		height: 310rpx;
		border-radius: 16rpx;
		background: #1b1e26;
	}

	.meta {
		flex: 1;
		margin-left: 24rpx;
		display: flex;
		flex-direction: column;
	}

	.name {
		font-size: 38rpx;
		font-weight: 700;
		color: #ffffff;
		line-height: 52rpx;
	}

	.line {
		font-size: 24rpx;
		color: #8a90a2;
		margin-top: 10rpx;
	}

	.desc {
		margin-top: 30rpx;
	}

	.dtitle {
		font-size: 28rpx;
		font-weight: 600;
		color: #ffffff;
	}

	.dtext {
		display: block;
		font-size: 24rpx;
		color: #9aa0b2;
		line-height: 40rpx;
		margin-top: 12rpx;
	}

	.fold {
		max-height: 120rpx;
		overflow: hidden;
	}

	.tips {
		padding: 40rpx 0;
		color: #7a8193;
		font-size: 24rpx;
	}

	.lines {
		margin-top: 34rpx;
	}

	.ltitle {
		font-size: 26rpx;
		color: #8a90a2;
	}

	.lgrid {
		display: flex;
		flex-wrap: wrap;
		margin-top: 14rpx;
	}

	.lchip {
		padding: 0 30rpx;
		height: 64rpx;
		line-height: 64rpx;
		border-radius: 32rpx;
		border: 1rpx solid #262a34;
		background: #171a21;
		margin: 0 16rpx 16rpx 0;
	}

	.lchip text {
		font-size: 24rpx;
		color: #9aa0b2;
	}

	.lchip.on {
		border-color: #ff6a3d;
		background: #241812;
	}

	.lchip.on text {
		color: #ff8a5c;
	}

	.sect {
		display: block;
		font-size: 30rpx;
		font-weight: 600;
		color: #ffffff;
		margin: 40rpx 0 20rpx;
	}

	.epgrid {
		display: flex;
		flex-wrap: wrap;
	}

	.ep {
		width: 23%;
		margin: 0 2.6% 20rpx 0;
		background: #171a21;
		border: 1rpx solid #242833;
		border-radius: 12rpx;
		padding: 0 8rpx;
		height: 72rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.ep text {
		font-size: 24rpx;
		color: #cfd3dd;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.empty {
		padding: 60rpx 20rpx;
		text-align: center;
		color: #6b7180;
		font-size: 26rpx;
	}

	.mask {
		position: fixed;
		left: 0;
		right: 0;
		top: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.6);
		z-index: 900;
	}

	.sp {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		background: #14161c;
		border-top-left-radius: 24rpx;
		border-top-right-radius: 24rpx;
		padding: 28rpx 24rpx 40rpx;
		z-index: 901;
	}

	.spt {
		display: block;
		font-size: 30rpx;
		font-weight: 600;
		color: #ffffff;
		margin-bottom: 16rpx;
	}

	.sprow {
		display: flex;
		align-items: center;
		padding: 20rpx 20rpx;
		border-bottom: 1rpx solid #22252e;
	}

	.spleft {
		flex: 1;
		overflow: hidden;
	}

	.spname {
		display: block;
		font-size: 28rpx;
		color: #e8e8ee;
	}

	.spurl {
		display: block;
		font-size: 20rpx;
		color: #5f6472;
		margin-top: 6rpx;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.sptag {
		font-size: 24rpx;
		color: #ff6a3d;
	}

	.sptag.cur {
		color: #7a8193;
	}

	.spcancel {
		margin-top: 24rpx;
		text-align: center;
		font-size: 28rpx;
		color: #8a90a2;
		padding: 16rpx 0;
	}
</style>
