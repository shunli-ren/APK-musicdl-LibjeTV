// 播放页是横屏，退出后 uni-app 的 rpx 基准不会自动回正，
// 会导致整页字号被放大。用一个全局标记让上一个页面自己刷新一次。
let dirty = false;

export function markReload() {
	dirty = true;
}

export function takeReload() {
	const d = dirty;
	dirty = false;
	return d;
}
