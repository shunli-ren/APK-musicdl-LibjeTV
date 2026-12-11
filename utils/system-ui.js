// 窗口层面的适配：让页面内容铺到状态栏 / 导航栏底下。
// 历史问题：长屏手机（20:9 等）底部会露出一条白带 —— 那是 Android 导航栏 / 手势条的底色，
// 说明 webview 没延伸到屏幕最底。这里统一给窗口加 layout flags，并把窗口底色刷成深色，
// 即使某台机器上仍然留一条，也不会是刺眼的白。
export function edgeToEdge() {
	// #ifdef APP-PLUS
	try {
		if (!plus || !plus.android) return;
		const main = plus.android.runtimeMainActivity();
		const win = main.getWindow();

		// 只把窗口底色刷成深色：长屏手机上偶尔露出来的那一小条就不会是刺眼的白。
		// 注意：不要在这里给 decorView 加 LAYOUT_* 标志位 —— 实测那会让页面高度与实际渲染区错位，
		// 反而在部分页面底部多出一条空白。
		try {
			const Color = plus.android.importClass('android.graphics.Color');
			const CD = plus.android.importClass('android.graphics.drawable.ColorDrawable');
			plus.android.importClass(win);
			win.setBackgroundDrawable(new CD(Color.parseColor('#0f1115')));

			// 长屏机（20:9 等）底部那条白带其实是「系统导航栏 / 手势条」自己的底色，
			// 不是窗口底色 —— 只刷窗口背景治不到它，得直接给导航栏上色。
			// 诊断：先不动导航栏和系统 UI 标志位，验证是不是它们把 view 层的绘制冻住了
			// win.setNavigationBarColor(Color.parseColor('#0f1115'));

			// 导航栏刷深色后要把 LIGHT_NAVIGATION_BAR(0x10) 清掉，否则是深底配黑色图标看不见。
			// 只动这一位，不碰 LAYOUT_* 系列（那套会让页面高度错位，已验证过不能用）。
			const decor = win.getDecorView();
			plus.android.importClass(decor);
			// 诊断：暂时不碰系统 UI 标志位
			const vis = decor.getSystemUiVisibility();
			// decor.setSystemUiVisibility(vis & ~16);
		} catch (e) {}
	} catch (e) {}
	// #endif
}

// 顶部留白自适应：不同机型有的页面「沉浸式」（内容铺到状态栏下面，需要自己垫一条），
// 有的不沉浸（系统已经让开了状态栏，再垫就会多出一条空白）。
// 20:9 长屏机上多垫一条会非常明显，所以改成运行时判断，只在该垫的时候垫。
export function topInsetPx() {
	// #ifdef APP-PLUS
	try {
		let immersed = false
		try {
			immersed = !!(plus.navigator && plus.navigator.isImmersedStatusbar && plus.navigator.isImmersedStatusbar())
		} catch (e) {}
		if (!immersed) return 0
		const info = uni.getSystemInfoSync() || {}
		return Number(info.statusBarHeight) || 0
	} catch (e) {
		return 0
	}
	// #endif
	return 0
}

// 冷启动后偶尔出现「页面在动、手指点不动」：窗口的触摸区域没跟着首次布局刷新，
// 切一次后台再回来就恢复。这里主动让窗口重新布局一次，效果等价于那个恢复动作。
export function refreshWindow() {
	// #ifdef APP-PLUS
	try {
		plus.navigator.setFullscreen(false);
	} catch (e) {}
	try {
		const main = plus.android.runtimeMainActivity();
		const decor = main.getWindow().getDecorView();
		plus.android.importClass(decor);
		decor.requestLayout();
		decor.invalidate();
	} catch (e) {}
	// #endif
}
