import { ALLOW_INSECURE } from './policy.js';
import { vodSources } from '../libs.js';

// 点播源（影视页在用）：预置条目来自 utils/libs.js 的「点播源库 + 电影源库」，
// 在「我的 → 资源库」里开关，这里只负责本机存储、去重和明文过滤。

const KEY = 'ltv_sources_v1';
const MIG = 'ltv_src_mig_v3';

const WUJIN_URL = 'api.wujinapi.com';

function presetList() {
	const out = [];
	try {
		vodSources().forEach((s) => out.push({ name: s.name, url: s.url, enabled: true }));
	} catch (e) {}
	if (!out.length) out.push({ name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod', enabled: true });
	return out;
}

export const DEFAULT_SOURCES = presetList();

function clone(list) {
	return list.map((x) => ({ name: x.name, url: x.url, enabled: x.enabled !== false }));
}

function sameUrl(a, b) {
	return String(a || '').replace(/\/+$/, '') === String(b || '').replace(/\/+$/, '');
}

// 老配置升级：把资源库里新增的源补进来，同时把已知坏源（无尽图床）关掉
function migrate(list) {
	let done = false;
	try {
		done = uni.getStorageSync(MIG) === '1';
	} catch (e) {}
	if (done) return clone(list);

	const out = clone(list).map((x) => (x.url.indexOf(WUJIN_URL) >= 0 ? { ...x, enabled: false } : x));
	presetList().forEach((p) => {
		if (!out.some((x) => sameUrl(x.url, p.url))) out.push(p);
	});
	try {
		uni.setStorageSync(KEY, out);
		uni.setStorageSync(MIG, '1');
	} catch (e) {}
	return out;
}

export function getSources() {
	let stored = null;
	try {
		const s = uni.getStorageSync(KEY);
		if (Array.isArray(s) && s.length) stored = s;
	} catch (e) {}

	if (!stored) return clone(DEFAULT_SOURCES);

	const fixed = migrate(stored);
	if (JSON.stringify(fixed) !== JSON.stringify(stored)) saveSources(fixed);
	return fixed;
}

export function saveSources(list) {
	try {
		uni.setStorageSync(KEY, clone(list));
	} catch (e) {}
}

export function resetSources() {
	try {
		uni.setStorageSync(MIG, '1');
	} catch (e) {}
	saveSources(DEFAULT_SOURCES);
	return clone(DEFAULT_SOURCES);
}

export function enabledSources() {
	const list = getSources().filter((s) => s.enabled);
	// 自己加过的 http 接口在安全策略下用不了（request 会直接拒绝），
	// 这里提前滤掉，免得搜索时每个源都报一次错
	if (ALLOW_INSECURE) return list;
	return list.filter((s) => /^https:\/\//i.test(String(s.url || '')));
}
