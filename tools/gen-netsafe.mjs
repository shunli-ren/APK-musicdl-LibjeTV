// 生成「明文白名单」三件套，保证三处规则完全一致：
//   1) nativeResources/android/res/xml/network_security_config.xml  —— 系统层强制（打包后生效）
//   2) utils/tv/clear-hosts.js                                     —— 页面逻辑用
//   3) hybrid/html/netsafe.js                                      —— 播放器页面用
// 白名单来源：utils/tv/live-data.js 里所有 http:// 的直播台主机。
// 影视点播三条源实测全是 https，不需要进白名单。
//
// 用法：node tools/gen-netsafe.mjs
import fs from 'fs';
import path from 'path';

const root = path.resolve(process.cwd());
const livePath = path.join(root, 'utils/tv/live-data.js');
const src = fs.readFileSync(livePath, 'utf8');

// { "url": "http://1.2.3.4:8080/xxx.m3u8" }
const urls = [...src.matchAll(/"url"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
const hosts = new Set();
urls.forEach((u) => {
	if (!/^http:\/\//i.test(u)) return;
	let h = u.slice(7).split('/')[0];
	h = h.split('?')[0];
	h = h.replace(/:\d+$/, ''); // NSS 的 domain 不能带端口
	if (h) hosts.add(h.toLowerCase());
});
const list = [...hosts].sort();

const sql = (s) => String(s).replace(/"/g, '');

// 1) network_security_config.xml
const domains = list.map((h) => `        <domain includeSubdomains="true">${h}</domain>`).join('\n');
const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- 由 tools/gen-netsafe.mjs 生成，别手改 -->
<!-- 默认禁止明文；只有内置直播台的主机允许 http，其余一律必须 https -->
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    <domain-config cleartextTrafficPermitted="true">
${domains}
    </domain-config>
</network-security-config>
`;
const xmlDir = path.join(root, 'nativeResources/android/res/xml');
fs.mkdirSync(xmlDir, { recursive: true });
fs.writeFileSync(path.join(xmlDir, 'network_security_config.xml'), xml, 'utf8');

// 2) utils/tv/clear-hosts.js
const esm = `// 由 tools/gen-netsafe.mjs 生成，别手改（改名单请改 utils/tv/live-data.js 后重新运行）
// 这些主机允许明文 http，和 nativeResources 下的 network_security_config.xml 一一对应
export const CLEAR_HOSTS = ${JSON.stringify(list, null, '\t')};

export function hostOf(u) {
	const s = String(u || '').trim();
	if (!s) return '';
	const i = s.indexOf('//');
	if (i < 0) return '';
	let h = s.slice(i + 2).split('/')[0].split('?')[0];
	h = h.replace(/:\\d+$/, '');
	return h.toLowerCase();
}

export function isClearHost(u) {
	return CLEAR_HOSTS.indexOf(hostOf(u)) >= 0;
}
`;
fs.writeFileSync(path.join(root, 'utils/tv/clear-hosts.js'), esm, 'utf8');

// 3) hybrid/html/netsafe.js
const plain = `// 由 tools/gen-netsafe.mjs 生成，别手改
window.CLEAR_HOSTS = ${JSON.stringify(list)};
window.isClearHost = function (u) {
	var s = String(u || '').trim();
	var i = s.indexOf('//');
	if (i < 0) return false;
	var h = s.slice(i + 2).split('/')[0].split('?')[0].replace(/:\\d+$/, '');
	return window.CLEAR_HOSTS.indexOf(h.toLowerCase()) >= 0;
};
`;
fs.writeFileSync(path.join(root, 'hybrid/html/netsafe.js'), plain, 'utf8');

console.log('hosts=' + list.length);
console.log(list.join('\n'));
