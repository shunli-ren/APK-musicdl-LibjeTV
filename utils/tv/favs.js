const KEY = 'ltv_fav_channels_v1';

function read() {
	try {
		const a = uni.getStorageSync(KEY);
		return Array.isArray(a) ? a : [];
	} catch (e) {
		return [];
	}
}

function write(list) {
	try {
		uni.setStorageSync(KEY, list);
	} catch (e) {}
}

export function getFavs() {
	return read();
}

export function favCount() {
	return read().length;
}

export function isFav(url) {
	const u = String(url || '');
	return read().some((x) => x.url === u);
}

// 收藏 / 取消收藏，返回操作后是否处于收藏状态
export function toggleFav(ch) {
	if (!ch || !ch.url) return false;
	const u = String(ch.url);
	const list = read();
	const i = list.findIndex((x) => x.url === u);
	if (i >= 0) {
		list.splice(i, 1);
		write(list);
		return false;
	}
	list.unshift({
		name: String(ch.name || ''),
		url: u,
		group: String(ch.group || ''),
		playlist: String(ch.playlist || ''),
		ts: Date.now()
	});
	write(list);
	return true;
}

export function removeFav(url) {
	const u = String(url || '');
	write(read().filter((x) => x.url !== u));
}

export function clearFavs() {
	write([]);
}
