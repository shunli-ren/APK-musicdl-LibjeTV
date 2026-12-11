// 由 tools/gen-netsafe.mjs 生成，别手改
window.CLEAR_HOSTS = ["107.150.60.122","110.185.237.164","111.59.24.227","113.64.146.48","120.70.60.179","120.76.248.139","192.151.150.154","198.204.228.26","221.7.175.154","38.64.72.148","38.75.136.137","63.141.230.178","ali-m-l.cztv.com","hwapi.yntv.net","live.zohi.tv","m3u8.channel.wsrtv.com.cn","play.kankanlive.com","play1-qk.nmtv.cn","r.jdshipin.com","stream2.jlntv.cn","video10.qtv.com.cn"];
window.isClearHost = function (u) {
	var s = String(u || '').trim();
	var i = s.indexOf('//');
	if (i < 0) return false;
	var h = s.slice(i + 2).split('/')[0].split('?')[0].replace(/:\d+$/, '');
	return window.CLEAR_HOSTS.indexOf(h.toLowerCase()) >= 0;
};
