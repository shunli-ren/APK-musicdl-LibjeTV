<template>
	<view class="page safe-top">
		<view class="hero">
			<view class="hrow">
				<text class="back" @click="goBack">‹</text>
				<text class="logo">片源设置</text>
			</view>
			<text class="sub">点播源管理 · 换源后搜索结果会自动更新</text>
		</view>

		<view class="sect-row">
			<text class="sect">点播源（{{ sources.length }}）</text>
			<text class="add" @click="addSource">+ 添加</text>
		</view>

		<view class="src" v-for="(s, i) in sources" :key="i">
			<view class="srow">
				<view class="sinfo">
					<text class="sname">{{ s.name }}</text>
					<text class="surl">{{ s.url }}</text>
				</view>
				<switch class="sw" :checked="s.enabled" color="#ff6a3d" @change="toggle(i, $event)" />
			</view>
			<view class="acts">
				<text class="act" @click="editSource(i)">编辑</text>
				<text class="act danger" @click="removeSource(i)">删除</text>
			</view>
		</view>

		<view class="acts2">
			<text class="act2" @click="reset">恢复默认源</text>
		</view>

		<view class="about">
			<text class="sect">关于</text>
			<text class="line">LibreTV 安卓版 v1.0.4 · 独立运行，不依赖电脑</text>
			<text class="line">点播：聚合 {{ enabledCount }} 个采集接口搜索全集/电影，选集播放 m3u8</text>
			<text class="line">直播：内置 {{ liveCount }} 个中文频道（央视 / 卫视 / 地方台 / 港澳台 / 海外）</text>
			<text class="line">频道名全部汉化，名单来自 iptv-org，每次改名单运行 tools/gen-live.py 重新生成</text>
			<text class="line">部分海外频道受源站地区限制会播不出来，属正常情况</text>
			<text class="line">内容均来自第三方公开接口，仅供个人学习测试</text>
		</view>

		<view class="bottom-space"></view>
	</view>
</template>

<script>
	import { getSources, saveSources, resetSources } from '@/utils/tv/sources.js';
	import { LIVE_CHANNELS } from '@/utils/tv/live-data.js';
	import { filterChannels } from '@/utils/tv/policy.js';

	export default {
		data() {
			return {
				sources: [],
				liveCount: filterChannels(LIVE_CHANNELS).length
			};
		},
		onShow() {
			this.sources = getSources();
		},
		computed: {
			enabledCount() {
				return this.sources.filter((x) => x.enabled).length;
			}
		},
		methods: {
			goBack() {
				uni.navigateBack();
			},
			persist() {
				saveSources(this.sources);
			},
			toggle(i) {
				this.sources[i].enabled = !this.sources[i].enabled;
				this.persist();
			},
			removeSource(i) {
				uni.showModal({
					title: '删除源',
					content: '确定删除「' + this.sources[i].name + '」？',
					success: (r) => {
						if (r.confirm) {
							this.sources.splice(i, 1);
							this.persist();
						}
					}
				});
			},
			askName(cb) {
				uni.showModal({
					title: '源名称',
					editable: true,
					placeholderText: '例如：某某资源',
					success: (r) => {
						if (r.confirm && r.content) cb(r.content.trim());
					}
				});
			},
			askUrl(cb) {
				uni.showModal({
					title: '接口地址',
					editable: true,
					placeholderText: 'https://xxx/api.php/provide/vod',
					success: (r) => {
						if (r.confirm && r.content) cb(r.content.trim());
					}
				});
			},
			addSource() {
				this.askName((name) => {
					this.askUrl((url) => {
						if (url.indexOf('http') !== 0) {
							uni.showToast({ title: '地址要以 http(s):// 开头', icon: 'none' });
							return;
						}
						this.sources.push({ name: name, url: url, enabled: true });
						this.persist();
						uni.showToast({ title: '已添加', icon: 'none' });
					});
				});
			},
			editSource(i) {
				const old = this.sources[i];
				this.askName((name) => {
					this.askUrl((url) => {
						this.sources[i] = { name: name || old.name, url: url || old.url, enabled: old.enabled };
						this.persist();
						uni.showToast({ title: '已保存', icon: 'none' });
					});
				});
			},
			reset() {
				uni.showModal({
					title: '恢复默认',
					content: '恢复成内置的默认点播源？',
					success: (r) => {
						if (r.confirm) {
							this.sources = resetSources();
							uni.showToast({ title: '已恢复默认', icon: 'none' });
						}
					}
				});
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

	.hrow {
		display: flex;
		align-items: center;
	}

	.back {
		font-size: 44rpx;
		color: #cfd3dd;
		line-height: 1;
		padding-right: 14rpx;
	}

	.logo {
		display: block;
		font-size: 48rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.sub {
		display: block;
		font-size: 24rpx;
		color: #7a8193;
		margin-top: 8rpx;
	}

	.sect-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 30rpx 8rpx 12rpx;
	}

	.sect {
		font-size: 30rpx;
		font-weight: 600;
		color: #ffffff;
	}

	.add {
		font-size: 26rpx;
		color: #ff6a3d;
	}

	.src {
		background: #14161c;
		border: 1rpx solid #21242d;
		border-radius: 16rpx;
		padding: 20rpx 22rpx;
		margin-bottom: 14rpx;
	}

	.srow {
		display: flex;
		align-items: center;
	}

	.sinfo {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.sname {
		font-size: 28rpx;
		color: #e8e8ee;
	}

	.surl {
		font-size: 22rpx;
		color: #6b7180;
		margin-top: 6rpx;
		word-break: break-all;
	}

	.sw {
		transform: scale(0.8);
	}

	.acts {
		display: flex;
		margin-top: 10rpx;
	}

	.act {
		font-size: 24rpx;
		color: #8a90a2;
		margin-right: 40rpx;
	}

	.act.danger {
		color: #ff5f57;
	}

	.acts2 {
		margin: 24rpx 8rpx;
	}

	.act2 {
		display: inline-block;
		font-size: 26rpx;
		color: #ff6a3d;
		border: 1rpx solid #30343f;
		border-radius: 40rpx;
		padding: 12rpx 30rpx;
	}

	.about {
		margin-top: 30rpx;
	}

	.line {
		display: block;
		font-size: 24rpx;
		color: #8a90a2;
		line-height: 40rpx;
		margin-top: 8rpx;
	}

	.bottom-space {
		height: 140rpx;
	}
</style>
