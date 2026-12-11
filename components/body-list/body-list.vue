<template>
	<view class="body-list">
		<view v-for="(c, i) in items" :key="start + i" :id="'blk-' + (start + i)" class="chunk">
			<text class="text" :style="styleText">{{ c }}</text>
		</view>
		<view class="pad-bottom"></view>
	</view>
</template>

<script>
	// 正文块单独成组件：自动滚动每帧只更新父层的 scroll-top，
	// 这里 props 不变，Vue 会跳过整段文本的重渲染，老机型才不会一卡一卡
	export default {
		name: 'body-list',
		props: {
			items: { type: Array, default: () => [] },
			start: { type: Number, default: 0 },
			styleText: { type: Object, default: () => ({}) }
		}
	}
</script>

<style>
	.body-list {
		display: block;
	}
</style>
