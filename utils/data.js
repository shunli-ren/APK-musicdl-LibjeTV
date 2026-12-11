// 曲库数据：本地静态资源，离线也能播放
export const songs = [
	{
		id: 1,
		title: '霓虹夜行',
		artist: '陈默',
		album: '霓虹三部曲',
		cover: '/static/covers/cover1.jpg',
		src: '/static/music/track1.wav',
		tag: '电子'
	},
	{
		id: 2,
		title: '旧唱片',
		artist: '林夏',
		album: '木纹与光',
		cover: '/static/covers/cover2.jpg',
		src: '/static/music/track2.wav',
		tag: '复古'
	},
	{
		id: 3,
		title: '流体',
		artist: '江野',
		album: '液态色彩',
		cover: '/static/covers/cover3.jpg',
		src: '/static/music/track3.wav',
		tag: '氛围'
	},
	{
		id: 4,
		title: '雨夜赛博',
		artist: 'KAI',
		album: 'Neon Rain',
		cover: '/static/covers/cover4.jpg',
		src: '/static/music/track4.wav',
		tag: '电子'
	},
	{
		id: 5,
		title: '极简心跳',
		artist: '白鸽乐队',
		album: '留白',
		cover: '/static/covers/cover5.jpg',
		src: '/static/music/track5.wav',
		tag: '独立'
	},
	{
		id: 6,
		title: '云端之上',
		artist: '苏晚',
		album: '粉色云海',
		cover: '/static/covers/cover6.jpg',
		src: '/static/music/track6.wav',
		tag: '治愈'
	},
	{
		id: 7,
		title: '晚风与旧街道',
		artist: '苏晚',
		album: '夜行民谣',
		cover: '/static/covers/cover7.jpg',
		src: '/static/music/track7.wav',
		tag: '民谣'
	}
]

// 推荐歌单
export const playlists = [
	{
		id: 'night',
		name: '深夜电子',
		desc: '午夜两点的低频与光斑，适合戴着耳机一个人待着。',
		cover: '/static/covers/cover1.jpg',
		songIds: [1, 4, 3]
	},
	{
		id: 'vinyl',
		name: '复古留声',
		desc: '黑胶、木纹、旧磁带，时间慢下来的声音。',
		cover: '/static/covers/cover2.jpg',
		songIds: [2, 5]
	},
	{
		id: 'heal',
		name: '安静治愈',
		desc: '睡前十分钟，把音量调小一点。',
		cover: '/static/covers/cover6.jpg',
		songIds: [7, 6, 3]
	},
	{
		id: 'minimal',
		name: '极简主义',
		desc: '白底、红点、留白，干净利落的节奏。',
		cover: '/static/covers/cover5.jpg',
		songIds: [5, 2, 6]
	}
]

export function getSongById(id) {
	return songs.find(s => s.id === id)
}

export function getPlaylistById(id) {
	return playlists.find(p => p.id === id)
}
