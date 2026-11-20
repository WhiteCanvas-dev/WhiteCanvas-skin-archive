// ── お気に入り（skin 独自★。アプリの rating とは別軸） ─────────────
// extension_storage（api.storage、ライブラリ単位で DB 永続化）に保存する。
// - 書庫・画像: 'favorites' に media_id の配列（追加順）、'favorite_colors' に { media_id: 色のキー }
// - フォルダ: 'favorite_folders' に { key, libraryId, storagePath, name, isSource, color } の配列（T233。フォルダはメディアではないので場所で持つ）
// ★の色はお気に入りごとに選ぶ（T233。以前は設定の「お気に入り★の色」1 色だけだった）。色のキーが無い（以前の）お気に入りは金色

// ★の色（10 色）。キーで保存するので、色の値を変えても保存したお気に入りはそのまま
const STAR_COLORS = [
  { key: 'gold',   color: '#f5c518' },
  { key: 'orange', color: '#ff8b3d' },
  { key: 'red',    color: '#e5484d' },
  { key: 'pink',   color: '#e93d82' },
  { key: 'purple', color: '#8e4ec6' },
  { key: 'blue',   color: '#3e7bfa' },
  { key: 'cyan',   color: '#12a5c4' },
  { key: 'green',  color: '#30a46c' },
  { key: 'brown',  color: '#a0714f' },
  { key: 'gray',   color: '#8b8d98' },
]
const DEFAULT_STAR = 'gold'
function starColor(key) {
  const c = STAR_COLORS.find(function (x) { return x.key === key })
  return (c || STAR_COLORS[0]).color
}

const favoriteIds = reactive(new Set())
const favoriteColors = reactive({})   // media_id → 色のキー
const favoriteItems = ref([])   // お気に入りタブ表示用（フォルダ + api.media.getByIds の結果）
const favoritesLoading = ref(false)

api.storage.get('favorites').then(function (raw) {
  if (!raw) return
  try {
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) arr.forEach(function (id) { favoriteIds.add(id) })
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})
api.storage.get('favorite_colors').then(function (raw) {
  if (!raw) return
  try {
    const obj = JSON.parse(raw)
    if (obj && typeof obj === 'object') Object.assign(favoriteColors, obj)
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})

function _persistFavorites() {
  api.storage.set('favorites', JSON.stringify(Array.from(favoriteIds))).catch(function () {})
  const colors = {}
  favoriteIds.forEach(function (id) { if (favoriteColors[id]) colors[id] = favoriteColors[id] })
  api.storage.set('favorite_colors', JSON.stringify(colors)).catch(function () {})
}

const favoriteFolders = ref([])
api.storage.get('favorite_folders').then(function (raw) {
  if (!raw) return
  try {
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) favoriteFolders.value = arr.filter(function (f) { return f && f.key && f.libraryId })
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})
function _persistFavoriteFolders() {
  api.storage.set('favorite_folders', JSON.stringify(favoriteFolders.value)).catch(function () {})
}

function isFavorite(item) {
  if (!item) return false
  if (item.kind === 'folder') return favoriteFolders.value.some(function (f) { return f.key === item.key })
  return favoriteIds.has(item.media_id)
}
// お気に入りの★の色のキー（お気に入りでなければ null）
function favoriteColorKey(item) {
  if (!isFavorite(item)) return null
  if (item.kind === 'folder') {
    const f = favoriteFolders.value.find(function (x) { return x.key === item.key })
    return (f && f.color) || DEFAULT_STAR
  }
  return favoriteColors[item.media_id] || DEFAULT_STAR
}
function favoriteStarStyle(item) {
  const key = favoriteColorKey(item)
  return key ? { color: starColor(key) } : {}
}

// 色を選んでお気に入りに入れる（すでに入っていれば色を変える）。colorKey が null なら外す
function setFavorite(item, colorKey) {
  if (!item) return
  if (item.kind === 'folder') {
    const rest = favoriteFolders.value.filter(function (f) { return f.key !== item.key })
    if (colorKey) {
      const prev = favoriteFolders.value.find(function (f) { return f.key === item.key })
      // added: お気に入りに入れた時刻（並び替えの「追加順」でまとめと比べるため。T235。以前のお気に入りには無い）
      const entry = { key: item.key, libraryId: item.libraryId, storagePath: item.storagePath, name: item.name, isSource: !!item.isSource, color: colorKey, added: prev ? (prev.added || 0) : Date.now() }
      // 色を変えるだけなら並び（追加順）は変えない
      favoriteFolders.value = prev ? favoriteFolders.value.map(function (f) { return f.key === item.key ? entry : f }) : rest.concat([entry])
    } else {
      favoriteFolders.value = rest
    }
    _persistFavoriteFolders()
  } else {
    if (colorKey) {
      favoriteIds.add(item.media_id)
      favoriteColors[item.media_id] = colorKey
    } else {
      favoriteIds.delete(item.media_id)
      delete favoriteColors[item.media_id]
    }
    _persistFavorites()
  }
  // 外したら、手動の並びとまとめからも消す（入れ直したときに前の場所に戻らないように。T235）
  if (!colorKey) removeFromFavoriteLayout(favoriteKey(item))
  if (activeTab.value === 'favorites') loadFavoriteItems({ keepScroll: true })
}

// ★を押すと出す色のポップアップ（T233）。{ item, x, y } か null。x / y はポップアップの左上（iframe の中の座標）
const starPicker = ref(null)
function openStarPicker(item, e) {
  const r = e.currentTarget.getBoundingClientRect()
  // 横に 10 個 + 外すボタンが並ぶ幅。画面の右端からはみ出さないように寄せる
  const w = 330
  const x = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))
  starPicker.value = { item: item, x: x, y: r.bottom + 6 }
}
function closeStarPicker() { starPicker.value = null }
function pickStar(colorKey) {
  const p = starPicker.value
  starPicker.value = null
  if (p) setFavorite(p.item, colorKey)
}
// ポップアップの外を押す・Esc で閉じる（capture で受けて、カードのクリックより先に閉じる）
document.addEventListener('mousedown', function (e) {
  if (!starPicker.value) return
  if (e.target.closest && e.target.closest('.arc-star-picker, .arc-book__fav')) return
  starPicker.value = null
}, true)
document.addEventListener('keydown', function (e) {
  // stopImmediatePropagation: まとめのモーダル（01b-arrange.js）の Esc より先に、ポップアップだけを閉じる
  if (e.key === 'Escape' && starPicker.value) { starPicker.value = null; e.stopPropagation(); e.stopImmediatePropagation() }
}, true)

// お気に入りタブの色の絞り込み（T233）。null = すべて
const favoriteFilter = ref(null)
// 絞り込みのメニュー（{ x, y } か null）。上のバーの中に置くと、バーのぼかし（backdrop-filter）で重なりの層が分かれて
// 下の本棚がメニューの上に来てしまい押せなかったので、★の色のポップアップと同じくルートに固定の位置で縦に出す
const filterPicker = ref(null)
function toggleFilterPicker(e) {
  if (filterPicker.value) { filterPicker.value = null; return }
  const r = e.currentTarget.getBoundingClientRect()
  // メニューの幅（星 32px + 左右の余白 4px）。ボタンの中央とメニューの中央をそろえる
  const w = 40
  filterPicker.value = { x: Math.max(8, Math.min(r.left + (r.width - w) / 2, window.innerWidth - w - 8)), y: r.bottom + 6 }
}
function setFavoriteFilter(colorKey) {
  favoriteFilter.value = colorKey
  filterPicker.value = null
  vsScrollToTop()
  vsRecalcNow()
}
document.addEventListener('mousedown', function (e) {
  if (!filterPicker.value) return
  if (e.target.closest && e.target.closest('.arc-fav-filter, .arc-fav-filter-menu')) return
  filterPicker.value = null
}, true)
// お気に入りタブに並べるもの（絞り込み・並び替え・まとめ）は 01b-arrange.js の filteredFavoriteItems

// お気に入りタブの元になる、お気に入り全部（フォルダ + 書庫と画像）。並びは 01b-arrange.js が決める。
// opts.keepScroll: ライブラリの変化で取り直すとき（T167）・★を変えたときはスクロール位置を保つ
function loadFavoriteItems(opts) {
  const keepScroll = !!(opts && opts.keepScroll)
  const folders = favoriteFolders.value.slice().reverse().map(function (f) {
    return { kind: 'folder', key: f.key, name: f.name, libraryId: f.libraryId, storagePath: f.storagePath || '', isSource: !!f.isSource, added: f.added || 0 }
  })
  const ids = Array.from(favoriteIds)
  if (ids.length === 0) { favoriteItems.value = folders; vsRecalcNow(); return }
  // 取り直しのときは「読み込み中」を出さない（今の一覧を出したまま差し替える）
  if (!keepScroll) favoritesLoading.value = true
  api.media.getByIds(ids).then(function (items) {
    // 追加順（新しいお気に入りが先頭）で表示する
    const order = new Map(ids.slice().reverse().map(function (id, i) { return [id, i] }))
    items.sort(function (a, b) { return (order.get(a.media_id) ?? 0) - (order.get(b.media_id) ?? 0) })
    favoriteItems.value = folders.concat(items)
    if (!keepScroll) vsScrollToTop()
    vsRecalcNow()
  }).catch(function () {
    favoriteItems.value = folders
  }).finally(function () {
    favoritesLoading.value = false
  })
}

// ── 閲覧履歴（コアの media.last_viewed_at / view_count を表示。T107 でコアが記録するようになった） ──
// 以前は skin 専用のローカル履歴（api.storage 'history'）を持っていたが、ビューアー・外部アプリで開いた
// 時点でコアが記録するようになったため、Skin は「最終閲覧の新しい順に並べて表示する」だけになった。
// 旧ローカル履歴は不要になったので空にする（skinApi.storage に remove は無い）

const historyItems = ref([])
const historyLoading = ref(false)

api.storage.set('history', '').catch(function () {})

// opts.keepScroll: ライブラリの変化で取り直すとき（T167）はスクロール位置を保つ
function loadHistoryItems(opts) {
  const keepScroll = !!(opts && opts.keepScroll)
  if (!keepScroll) historyLoading.value = true
  const max = skinSettings.history_max_items || 100
  // last_viewed 降順は未閲覧（NULL）が末尾に来るので、先頭から閲覧済みだけを取り出す。
  // searchPaged には manifest の mediaFilter が付かないので、書庫だけに絞るのはここで書く
  // （付けないと、ビューアーで見た画像や動画も履歴に混ざる。T187）
  api.media.searchPaged({ query: 'type:archive', limit: max, offset: 0, sortKey: 'last_viewed', sortDir: 'desc' })
    .then(function (items) {
      historyItems.value = items.filter(function (it) { return it.last_viewed_at })
      if (!keepScroll) vsScrollToTop()
      vsRecalcNow()
    }).catch(function (e) {
      console.error('[skin-archive] history load failed:', e)
      historyItems.value = []
    }).finally(function () {
      historyLoading.value = false
    })
}

// ビューアーで開いた（＝コアが閲覧を記録した）ら、履歴タブ表示中なら並びを更新する
api.events.onMediaViewed(function () {
  if (activeTab.value === 'history') loadHistoryItems()
}).catch(function () {})

// アーカイブを開いたときに呼ぶ共通処理。items は前後ナビ用の同一グリッド内アイテム一覧
function openArchive(mediaId, items) {
  api.media.open(mediaId, items).catch(function () {})
}
