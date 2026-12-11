<template>
	<view class="wrap">
		<web-view :src="wv" @message="onMsg"></web-view>
	</view>
</template>

<script>
	import { getSession, saveSession } from '@/utils/tv/session.js';
	import { recordPlay } from '@/utils/tv/history.js';
	import { ALLOW_INSECURE } from '@/utils/tv/policy.js';

	// 播放页：用本地 H5 播放器（hls.js），原生 video 组件的倍速被限制在 0.5~1.5。
	// 剧集列表、进度都放在 storage 里，页面之间只传一个 key，避免 URL 过长。
	export default {
		data() {
			return {
				wv: '',
				k: '',
				p: null,
				lastSave: 0,
				lastProg: null,
				lastBack: 0
			};
		},
		onLoad(opts) {
			this.k = opts.k || '';
			let p = this.k ? getSession(this.k) : null;
			if (!p) {
				// 直播、以及没有剧集上下文的单条地址
				const first = decodeURIComponent(opts.url || '');
				const title = decodeURIComponent(opts.title || '播放');
				let alts = [];
				try {
					alts = JSON.parse(decodeURIComponent(opts.alts || '[]')) || [];
				} catch (e) {}
				p = {
					id: '',
					src: '',
					sn: '',
					title: title,
					pic: '',
					line: 0,
					eps: [],
					ei: 0,
					pos: 0,
					urls: [first].concat(alts.filter((u) => u && u !== first))
				};
				this.k = '';
			}
			this.p = p;
			this.open();
			recordPlay(this.meta(p.ei || 0, p.pos || 0, 0));
		},
		onUnload() {
			try {
				plus.navigator.setFullscreen(false);
			} catch (e) {}
			try {
				this.applyImmersive(false);
			} catch (e) {}
			try {
				this.persist(this.lastProg);
			} catch (e) {}
		},
		onBackPress() {
			// 只做善后，然后 return false 交给默认返回动作。
			// 在 onBackPress 里自己调 navigateBack 会被运行时的"正在返回"状态忽略，按下去像没反应
			this.leaveCleanup();
			return false;
		},
		methods: {
			leaveCleanup() {
				try {
					plus.navigator.setFullscreen(false);
				} catch (e) {}
				try {
					this.applyImmersive(false);
				} catch (e) {}
				// 存档失败不能拦住返回
				try {
					this.persist(this.lastProg);
				} catch (e) {}
			},
			goBack() {
				// 顶栏 ‹ / 播放页内的返回按钮走这里
				const now = Date.now();
				if (now - (this.lastBack || 0) < 500) return;
				this.lastBack = now;
				this.leaveCleanup();
				uni.navigateBack({ delta: 1 });
			},
			epTitle(i) {
				const p = this.p || {};
				const e = (p.eps || [])[i];
				return e && e.n ? p.title + ' · ' + e.n : p.title || '播放';
			},
			meta(ei, pos, dur) {
				const p = this.p || {};
				return {
					id: p.id || '',
					src: p.src || '',
					sn: p.sn || '',
					title: p.title || '',
					pic: p.pic || '',
					line: p.line || 0,
					eps: p.eps || [],
					ei: ei || 0,
					pos: pos || 0,
					dur: dur || 0
				};
			},
			// 同一集在各条线路上的地址（给播放器里的「线路 / 画质」面板用）
			// 优先用详情页存下来的线路表；没有就退化成备用地址
			lineUrls(ei) {
				const p = this.p || {};
				const cur = (p.eps || [])[ei] || null;
				let out = [];
				(p.lines || []).forEach((l, i) => {
					const same = (l.eps || []).find((x) => x && cur && (x.n === cur.n || x.u === cur.u));
					if (same && same.u) out.push({ n: l.name || ('线路' + (i + 1)), u: same.u });
				});
				if (out.length < 2) {
					const base = p.urls && p.urls.length ? p.urls : cur && cur.u ? [cur.u] : [];
					out = base.map((u, i) => ({ n: '线路' + (i + 1), u: u }));
				}
				return out;
			},
			sbHeight() {
				// 状态栏高度：web-view 顶部会从屏幕最上沿开始，播放器要靠它把顶栏让出来
				try {
					return Math.round(plus.navigator.getStatusbarHeight() || 0);
				} catch (e) {}
				try {
					return Math.round(plus.navigator.getStatusBarHeight() || 0);
				} catch (e) {}
				return 0;
			},
			open() {
				const p = this.p;
				let urls = (p.urls || []).slice();
				const ei = Number(p.ei || 0);
				if (!urls.length && p.eps && p.eps[ei]) urls = [p.eps[ei].u];
				const q = [
					'u=' + encodeURIComponent(JSON.stringify(urls)),
					'i=0',
					't=' + encodeURIComponent(this.epTitle(ei)),
					'n=' + encodeURIComponent(p.title || ''),
					'eps=' + encodeURIComponent(JSON.stringify(p.eps || [])),
					'ei=' + String(ei),
					'pos=' + String(Number(p.pos || 0)),
					'vol=' + String(this.sysVol()),
					'li=' + String(Number(p.line || 0) || 0),
					'lq=' + encodeURIComponent(JSON.stringify(this.lineUrls(ei))),
					// 剧照：播放器拿它当占位图，黑屏闪一下的问题就没了
					'pic=' + encodeURIComponent(p.pic || ''),
					'sb=' + String(this.sbHeight()),
					// 明文策略交给播放器页面自己执行（见 hybrid/html/player.html 的 ok()），
					// 避免两处过滤规则不一致
					'ins=' + (ALLOW_INSECURE ? '1' : '0')
				].join('&');
				this.wv = '/hybrid/html/player.html?' + q;
			},
			audioMgr() {
				try {
					if (!plus.android) return null;
					const main = plus.android.runtimeMainActivity();
					const Context = plus.android.importClass('android.content.Context');
					const AM = plus.android.importClass('android.media.AudioManager');
					const am = main.getSystemService(Context.AUDIO_SERVICE);
					if (!am) return null;
					return { am, AM };
				} catch (err) {}
				return null;
			},
			sysVol() {
				// 播放器里的音量条实际调的是系统媒体音量（Android WebView 的 video.volume 不生效），
				// 进来时先把它当前值告诉 webview，界面显示和真实音量才对得上
				const o = this.audioMgr();
				try {
					if (o) {
						const cur = plus.android.invoke(o.am, 'getStreamVolume', o.AM.STREAM_MUSIC);
						const max = plus.android.invoke(o.am, 'getStreamMaxVolume', o.AM.STREAM_MUSIC);
						if (max > 0) return Math.round(cur / max * 100);
					}
				} catch (err) {}
				return 80;
			},
			setSysVol(p) {
				const x = Math.max(0, Math.min(100, Number(p)));
				if (!isFinite(x)) return;
				// 只动 STREAM_MUSIC，别把铃声、通知、闹钟一起拉上去
				const o = this.audioMgr();
				if (!o) return;
				let max = 0;
				try {
					max = plus.android.invoke(o.am, 'getStreamMaxVolume', o.AM.STREAM_MUSIC);
				} catch (err) {}
				if (!(max > 0)) return;
				const idx = Math.max(0, Math.min(max, Math.round(x / 100 * max)));
				// 老内核里 plus.android.invoke 调 setStreamVolume 会抛异常（参数类型匹配不上），
				// 改成 importClass 之后的直接方法调用，走 JNI 桥更稳
				try {
					o.am.setStreamVolume(o.AM.STREAM_MUSIC, idx, 0);
					return;
				} catch (err) {}
				try {
					plus.android.invoke(o.am, 'setStreamVolume', o.AM.STREAM_MUSIC, idx, 0);
				} catch (err) {}
			},
			applyImmersive(on) {
				// 全屏播放时把状态栏 / 导航栏一起让出来，画面才是真正铺满整块屏；
				// 退出时还原成「内容延伸到栏下、但栏仍然可见」的普通模式
				try {
					if (!plus.android) return;
					const main = plus.android.runtimeMainActivity();
					const decor = plus.android.invoke(main.getWindow(), 'getDecorView');
					plus.android.importClass(decor);
					const HIDE_NAV = 0x2;
					const FULLSCREEN = 0x4;
					const IMMERSIVE_STICKY = 0x1000;
					if (on) {
						// 全屏：状态栏/导航栏都藏掉，画面真正铺满整块屏
						decor.setSystemUiVisibility(HIDE_NAV | FULLSCREEN | IMMERSIVE_STICKY);
					} else {
						// 退出全屏必须清回默认值：LAYOUT_* 一类标志位会让窗口坐标系偏移，
						// 触摸点和实际控件对不上（表现就是整页点不动）
						decor.setSystemUiVisibility(0);
					}
				} catch (e) {}
			},
			onMsg(e) {
				// WebView 桥白名单：播放器只被允许上报这四种动作。
				// 页面里就算被塞进别的脚本 / 别的类型消息，宿主这边一律不认，
				// 也拿不到任何加解密、文件、跳转能力。
				const ALLOWED = { back: 1, fs: 1, vol: 1, prog: 1 };
				let d = null;
				try {
					const raw = e && e.detail && e.detail.data;
					d = Array.isArray(raw) ? raw[0] : raw;
				} catch (err) {}
				if (!d || typeof d !== 'object') return;
				const t = typeof d.type === 'string' ? d.type : '';
				if (!ALLOWED[t]) return;
				if (t === 'back') {
					this.goBack();
					return;
				}
				if (t === 'fs') {
					// 必须是布尔值，字符串 'false' 之类不当真
					if (typeof d.on !== 'boolean') return;
					// 全屏时把系统状态栏也藏掉，画面才真正铺满整块屏
					try {
						plus.navigator.setFullscreen(d.on);
					} catch (e) {}
					this.applyImmersive(d.on);
					return;
				}
				if (t === 'vol') {
					const v = Number(d.v);
					if (!isFinite(v) || v < 0 || v > 100) return;
					this.setSysVol(v);
					return;
				}
				if (t === 'prog') {
					const ei = Number(d.ei);
					const pos = Number(d.pos);
					const dur = Number(d.dur);
					if (!isFinite(ei) || !isFinite(pos) || ei < 0 || pos < 0) return;
					const clean = {
						type: 'prog',
						ei: Math.floor(ei),
						pos: Math.floor(pos),
						dur: isFinite(dur) && dur > 0 ? Math.floor(dur) : 0
					};
					this.lastProg = clean;
					const now = Date.now();
					// 每 8 秒落一次盘就够了，太频繁写 storage 会卡
					if (now - this.lastSave > 8000) {
						this.persist(clean);
						this.lastSave = now;
					}
				}
			},
			persist(d) {
				const p = this.p;
				if (!p) return;
				const ei = d && typeof d.ei === 'number' ? d.ei : p.ei || 0;
				const pos = d && typeof d.pos === 'number' ? d.pos : p.pos || 0;
				const dur = d && typeof d.dur === 'number' ? d.dur : 0;
				if (p.id || p.src) recordPlay(this.meta(ei, pos, dur));
				if (this.k) {
					const s = getSession(this.k);
					if (s) {
						s.ei = ei;
						s.pos = pos;
						saveSession(this.k, s);
					}
				}
			}
		}
	};
</script>

<style>
	.wrap {
		background: #000000;
		min-height: 100vh;
	}
</style>
