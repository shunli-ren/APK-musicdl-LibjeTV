<script>
	import { initPlayer } from './store/player.js'
	import { flushStats } from './utils/stats.js'
	import { edgeToEdge } from './utils/system-ui.js'

	export default {
		onLaunch: function() {
			initPlayer()
			// 等首屏渲染完再动窗口，太早会被框架的初始化覆盖
			setTimeout(edgeToEdge, 260)
		},
		onShow: function() {
			// 从后台回来、或系统重置了 UI 标志位，再补一次
			setTimeout(edgeToEdge, 220)
		},
		onHide: function() {
			// 切后台/退出前把听歌时长写盘，避免丢最后几秒
			flushStats(true)
		}
	}
</script>

<style>
	/* nvue 只认 class 选择器，这些全局规则只在 vue 页面生效 */
	/* #ifndef APP-NVUE */
	page {
		background-color: #0f1115;
		color: #ffffff;
		font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif;
	}

	/* 全局滚动条隐藏 */
	::-webkit-scrollbar {
		width: 0;
		height: 0;
		background: transparent;
	}

	/* 影视页（pages/tv）用：让内容避开状态栏 */
	.safe-top {
		padding-top: var(--status-bar-height) !important;
	}

	/* 全局按压反馈：可点击的卡片、胶囊、按钮按下时统一变淡，手感有回应 */
	.ep:active,
	.lchip:active,
	.srcw:active,
	.sprow:active,
	.card:active,
	.item:active,
	.cbtn:active,
	.hbtn:active,
	.btnm:active {
		opacity: 0.62;
	}
	/* 底部安全区兜底：手势条那一条不会再压住最后一排内容 */
	.safe-bottom {
		padding-bottom: calc(12rpx + constant(safe-area-inset-bottom));
		padding-bottom: calc(12rpx + env(safe-area-inset-bottom));
	}
	/* 页面根容器统一铺底色：内容比屏幕短时不会在底部露出一条白 */
	.page {
		background-color: #0f1115;
		min-height: 100vh;
	}
	/* #endif */
</style>
