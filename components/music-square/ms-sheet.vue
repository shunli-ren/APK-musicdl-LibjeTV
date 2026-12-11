<template>
	<view class="msh-mask" @click="$emit('close')">
		<view class="msh-sheet" @click.stop>
			<text class="msh-title">把「{{ track ? track.title : '' }}」加入歌单</text>
			<text class="msh-sub">{{ track ? track.artist : '' }} · 点歌单名就加进去</text>
			<view class="msh-list">
				<view class="msh-row new" @click="newAndAdd">
					<text class="msh-row-main acc">＋ 新建歌单</text>
					<text class="msh-row-sub">建好直接加进去</text>
				</view>
				<view v-for="p in playlists" :key="p.id" class="msh-row" @click="pick(p)">
					<text class="msh-row-main">{{ p.name }}</text>
					<text class="msh-row-sub">{{ p.tracks.length }} 首</text>
				</view>
				<view v-if="!playlists.length" class="msh-row">
					<text class="msh-row-sub">还没有歌单，点上面「新建歌单」建一个</text>
				</view>
			</view>
			<text class="msh-cancel" @click="$emit('close')">取消</text>
		</view>
	</view>
</template>

<script>
	import { loadStore, getTrack, newPlaylist, addToPlaylist, LOCAL_PL_ID } from '@/utils/musicSquare.js'
	import { ref } from 'vue'

	export default {
		props: { track: { type: Object, default: null } },
		emits: ['close', 'added'],
		setup(props, { emit }) {
			// 「本地音乐」是自动托管的，不当作可选歌单
			const playlists = ref(loadStore().playlists.filter(p => p.id !== LOCAL_PL_ID))

			function addTo(p) {
				const t = props.track
				if (!t) { emit('close'); return }
				const uid = t.id || t.uid
				const ok = addToPlaylist(playlists.value, p, uid, getTrack(uid) || t)
				uni.showToast({ title: ok ? '已加入「' + p.name + '」· 共 ' + p.tracks.length + ' 首' : '这首歌已经在「' + p.name + '」里了', icon: 'none', duration: 1800 })
				emit('added', p.id)
				emit('close')
			}
			function pick(p) { addTo(p) }
			function newAndAdd() {
				uni.showModal({
					title: '新建歌单', editable: true, placeholderText: '给歌单起个名字',
					confirmText: '建好并加入',
					success: r => {
						if (!r.confirm) return
						const p = newPlaylist(playlists.value, (r.content || '').trim() || '新歌单')
						addTo(p)
					}
				})
			}

			return { playlists, pick, newAndAdd }
		}
	}
</script>

<style scoped>
	.msh-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 120; background-color: rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; justify-content: flex-end; }
	.msh-sheet { background-color: #171a21; border-top-left-radius: 32rpx; border-top-right-radius: 32rpx; padding: 34rpx 34rpx 60rpx; display: flex; flex-direction: column; }
	.msh-title { font-size: 30rpx; color: #ffffff; font-weight: 600; }
	.msh-sub { font-size: 22rpx; color: #7a8193; margin-top: 8rpx; margin-bottom: 10rpx; }
	.msh-list { max-height: 640rpx; overflow-y: auto; }
	.msh-row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; padding: 26rpx 6rpx; border-bottom-width: 1rpx; border-bottom-color: #242833; border-style: solid; }
	.msh-row.new { border-bottom-color: #3a2f70; }
	.msh-row-main { font-size: 28rpx; color: #e8e8ee; }
	.msh-row-main.acc { color: #b9a6ff; }
	.msh-row-sub { font-size: 22rpx; color: #7a8193; }
	.msh-cancel { font-size: 27rpx; color: #b9a6ff; text-align: center; padding: 26rpx 0 0; }
</style>
