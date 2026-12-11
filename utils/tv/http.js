// 简易请求封装：统一超时 / 错误处理
//
// 早先这里有个「https 失败就退回 http 再试一次」的兜底，为的是迁就 360zy 这类证书不受信的老站。
// 那个兜底本身就是个风险：中间人只要把 https 掐断，App 就会乖乖改用明文，
// 之后返回什么内容（包括播放地址）都能被替换。
// 现在启用的三个源（百度云 / 豪华 / 光速）证书都正常，兜底已删除：
// 接口只走加密通道，失败就如实报错，不降级。
function once(url, opts) {
	const timeout = opts.timeout || 12000;
	return new Promise((resolve, reject) => {
		uni.request({
			url: url,
			method: opts.method || 'GET',
			timeout: timeout,
			header: opts.header || {},
			success: (res) => {
				if (res.statusCode >= 200 && res.statusCode < 400) {
					resolve(res.data);
				} else {
					reject(new Error('HTTP ' + res.statusCode));
				}
			},
			fail: (err) => {
				reject(new Error((err && err.errMsg) || '网络错误'));
			}
		});
	});
}

export function request(url, opts = {}) {
	const u = String(url || '');
	if (u.indexOf('https://') !== 0) {
		// 非加密接口一律拒绝，避免把搜索词、设备信息发到明文通道上
		return Promise.reject(new Error('接口不是加密连接，已拒绝'));
	}
	return once(u, opts);
}

export function buildUrl(base, params) {
	const keys = Object.keys(params || {});
	const qs = keys
		.filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
		.map((k) => k + '=' + encodeURIComponent(params[k]))
		.join('&');
	if (!qs) return base;
	return base + (base.indexOf('?') >= 0 ? '&' : '?') + qs;
}

// 部分采集站的图床 SSL 握手不通，图片加载失败时走公共图片代理兜底
export function proxyPic(url) {
	if (!url) return url;
	const clean = String(url).replace(/^https?:\/\//, '').replace(/^\/\//, '');
	return 'https://images.weserv.nl/?url=' + encodeURIComponent(clean) + '&w=480';
}
