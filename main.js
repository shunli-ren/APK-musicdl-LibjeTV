import App from './App'
import { createSSRApp } from 'vue'

export function createApp() {
	const app = createSSRApp(App)
	// 顶部留白自适应：有的机型 webview 已经让开了状态栏（windowTop>0），
	// 再按 --status-bar-height 垫一条就会多出一大截空白；运行时按实际情况覆盖 .safe-top
	app.mixin({
		onReady() {
			// #ifdef APP-PLUS
			try {
				const si = uni.getSystemInfoSync() || {}
				const top = (si.windowTop && si.windowTop > 0) ? 0 : (Number(si.statusBarHeight) || 0)
				const el = document.querySelector('.safe-top')
				if (el) el.style.setProperty('padding-top', top + 'px', 'important')
			} catch (e) {}
			// #endif
		}
	})
	return {
		app
	}
}
