// ── 表示状態の統合管理 ───────────────────────────────────────────
// activeTab: 'all'（フォルダ閲覧含む） / 'favorites' / 'history'

const activeTab = ref('all')

const searchOpen = ref(false)
const searchQuery = ref('')
function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) searchQuery.value = ''
}

// 「全て」タブ（T233）。ふだんは今いる場所の直下を「フォルダ → 書庫と画像」で並べる。
// 今いる場所以外の絞り込み（タグなど）・テキスト・虫眼鏡の検索欄があるときは「検索」として、今いる場所の配下の
// 書庫と画像（書庫の中のファイルは外す）を平らに並べる
const isSearching = computed(function () {
  return !!(extraFilterQuery.value || searchQuery.value.trim())
})
// 虫眼鏡の検索欄の語。どの語も名前に含むもの（部分一致）を探す（T233。以前は全文検索に渡していて、語の頭が一致するものしか当たらなかった）
const searchWords = computed(function () {
  return searchQuery.value.trim().split(/\s+/).filter(Boolean)
})

// ── 並び替え（「全て」タブ。T233） ───────────────────────────────
// 値は api.media.searchPaged の sortKey。ランダムは 'random:<種>' で引く（ページに分けても順番が崩れない）
const SORT_OPTIONS = [
  { value: 'filename',    labelKey: 'archive.sort.name' },
  { value: 'mtime',       labelKey: 'archive.sort.mtime' },
  { value: 'size',        labelKey: 'archive.sort.size' },
  { value: 'imported_at', labelKey: 'archive.sort.imported' },
  { value: 'view_count',  labelKey: 'archive.sort.viewCount' },
  { value: 'last_viewed', labelKey: 'archive.sort.lastViewed' },
  { value: 'rating',      labelKey: 'archive.sort.rating' },
  { value: 'random',      labelKey: 'archive.sort.random' },
]
const sortKey = ref('filename')
const sortDir = ref('asc')
const randomSeed = ref(Math.floor(Math.random() * 1e9))
api.storage.get('sort').then(function (raw) {
  if (!raw) return
  try {
    const s = JSON.parse(raw)
    if (SORT_OPTIONS.some(function (o) { return o.value === s.key })) sortKey.value = s.key
    if (s.dir === 'asc' || s.dir === 'desc') sortDir.value = s.dir
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})
function _persistSort() {
  api.storage.set('sort', JSON.stringify({ key: sortKey.value, dir: sortDir.value })).catch(function () {})
}
function setSortKey(value) {
  sortKey.value = value
  // ランダムを選ぶたびに並びを変える
  if (value === 'random') randomSeed.value = Math.floor(Math.random() * 1e9)
  _persistSort()
}
function toggleSortDir() {
  sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  _persistSort()
}
function _mediaSort() {
  if (sortKey.value === 'random') return { sortKey: 'random:' + randomSeed.value, sortDir: 'asc' }
  return { sortKey: sortKey.value, sortDir: sortDir.value }
}
// フォルダの並び: ふだんは名前順。名前の降順なら逆、ランダムなら種で決まる順（書庫・画像と同じく選び直すたびに変わる）
function _sortFolders(list) {
  if (sortKey.value === 'filename' && sortDir.value === 'desc') return list.slice().reverse()
  if (sortKey.value === 'random') {
    const seed = randomSeed.value
    const h = function (s) { let x = seed | 0; for (let i = 0; i < s.length; i++) x = (Math.imul(x, 31) + s.charCodeAt(i)) | 0; return x }
    return list.slice().sort(function (a, b) { return h(a.key) - h(b.key) })
  }
  return list
}

// 検索のときのフォルダ: 今いる場所の配下（いちばん上ならすべてのソース）で、名前がどの語も含むもの
const searchFolders = computed(function () {
  const words = searchWords.value.map(function (w) { return w.toLowerCase() })
  if (!words.length) return []
  const place = currentPlace.value
  const libs = place ? [place.libraryId] : sourceList.value.map(function (s) { return s.library_id })
  const here = place && place.storagePath ? place.storagePath.toLowerCase() : null
  const out = []
  libs.forEach(function (lib) {
    (folderMap.value[lib] || []).forEach(function (f) {
      const sp = f.storagePath.toLowerCase()
      if (here && !(sp.startsWith(here + '\\') || sp.startsWith(here + '/'))) return
      const n = f.name.toLowerCase()
      if (!words.every(function (w) { return n.includes(w) })) return
      out.push({ kind: 'folder', key: 'dir:' + f.libraryId + ':' + f.storagePath, name: f.name, libraryId: f.libraryId, storagePath: f.storagePath, relPath: f.relPath, isSource: false })
    })
  })
  return out.sort(function (a, b) { return _nameCollator.compare(a.name, b.name) })
})
// 検索の範囲のソースのフォルダの一覧を読んでおく（まだ読んでいなければ）
watch([searchWords, currentPlace, sourceList], function () {
  if (!searchWords.value.length) return
  const place = currentPlace.value
  const libs = place ? [place.libraryId] : sourceList.value.map(function (s) { return s.library_id })
  libs.forEach(function (lib) { if (!folderMap.value[lib]) _loadFolders(lib) })
})

// 書庫と画像を引くクエリ。null ならいちばん上（ソースのカードだけで、書庫・画像は出さない）
const mediaQuery = computed(function () {
  if (isSearching.value) {
    let q = 'type:archive type:image -type:virtual'
    if (activeFilterQuery.value) q += ' ' + activeFilterQuery.value
    // 名前の部分一致（filename: は LIKE。語ごとに AND）
    searchWords.value.forEach(function (w) { q += ' filename:' + w })
    return q
  }
  const place = currentPlace.value
  if (!place) return null
  return 'type:archive type:image dir:' + place.libraryId + ':' + place.storagePath.replace(/ /g, '%20')
})
// 先頭に並べるフォルダのカード（検索のときは名前が当たる配下のフォルダ。タグなどの絞り込みだけのときは出さない）
const folderItems = computed(function () {
  if (searchWords.value.length) return _sortFolders(searchFolders.value)
  if (isSearching.value) return []
  return _sortFolders(childFolders.value)
})
// 取り直しの合図（クエリ・並び・フォルダの並びが変わったら取り直す）
const allKey = computed(function () {
  const s = _mediaSort()
  return (mediaQuery.value || '') + '\u0000' + s.sortKey + ':' + s.sortDir + '\u0000' + folderItems.value.map(function (f) { return f.key }).join('\u0001')
})

// 「全て」タブ用: 先頭にフォルダ、その後ろに書庫と画像をサーバー側ページングで取得するスパース配列（数十万件でも破綻しない）
const allTotalCount = ref(0)
const allItems = ref([])

function _searchMedia(query, start, end) {
  const s = _mediaSort()
  return api.media.searchPaged({ query: query, limit: end - start, offset: start, sortKey: s.sortKey, sortDir: s.sortDir })
}

function refetchAll() {
  if (activeTab.value !== 'all') return
  clearSelection()
  const key = allKey.value
  const query = mediaQuery.value
  const folders = folderItems.value
  const counting = query ? api.media.count({ query: query }) : Promise.resolve(0)
  counting.then(function (n) {
    if (allKey.value !== key) return
    allTotalCount.value = folders.length + n
    allItems.value = folders.concat(new Array(n).fill(null))
    vsScrollToTop()
    vsRecalcNow()
  }).catch(function (e) {
    console.error('[skin-archive] media.count failed:', query, e)
    allTotalCount.value = folders.length
    allItems.value = folders.slice()
  })
}

// 見えている範囲 [start, end) のうち、書庫と画像の分を取る（先頭のフォルダの数だけずらす）
function fetchAllRange(start, end) {
  if (activeTab.value !== 'all' || end <= start) return
  const query = mediaQuery.value
  if (!query) return
  const nFolders = folderItems.value.length
  const from = Math.max(start, nFolders) - nFolders
  const to = end - nFolders
  if (to <= from) return
  const key = allKey.value
  _searchMedia(query, from, to)
    .then(function (items) {
      // クエリが変わっていたら破棄（フォルダ移動・検索の連打対策）
      if (allKey.value !== key) return
      for (let i = 0; i < items.length; i++) allItems.value[nFolders + from + i] = items[i]
    }).catch(function (e) {
      console.error('[skin-archive] media.searchPaged failed:', query, e)
    })
}

// 「全て」タブを、スクロール位置と選択を保ったまま取り直す（ライブラリの変化に追従するため。T167）。
// 見えている範囲を先に取ってから配列を差し替え、取り直している間にカードが空（読み込み中の表示）にならないようにする
function softRefetchAll() {
  const key = allKey.value
  const query = mediaQuery.value
  const folders = folderItems.value
  const nFolders = folders.length
  const counting = query ? api.media.count({ query: query }) : Promise.resolve(0)
  counting.then(function (n) {
    if (activeTab.value !== 'all' || allKey.value !== key) return null
    const total = nFolders + n
    const start = Math.max(Math.min(vs_startIdx.value, total), nFolders) - nFolders
    const end = Math.min(Math.max(vs_endIdx.value, nFolders), total) - nFolders
    const range = query && end > start ? _searchMedia(query, start, end) : Promise.resolve([])
    return range.then(function (items) {
      if (activeTab.value !== 'all' || allKey.value !== key) return
      const next = folders.concat(new Array(n).fill(null))
      for (let i = 0; i < items.length && start + i < n; i++) next[nFolders + start + i] = items[i]
      allTotalCount.value = total
      allItems.value = next
      // 件数が変わると棚の高さと見える範囲が変わる。範囲外の分はここから fetchAllRange が取る
      vsRecalcNow()
    })
  }).catch(function (e) {
    console.error('[skin-archive] refetch after library-changed failed:', query, e)
  })
}

// ライブラリの中身が変わった（監視で書庫が増えた・消えた、書庫を展開した、フォルダが増えた、など）ら表示中のタブを取り直す（T167）。
// 書庫を何本もコピーすると続けて届くので、少し待ってまとめて 1 回にする。フォルダとソースの一覧も読み直す（T233）
let _libraryChangedTimer = null
api.events.onLibraryChanged(function () {
  if (_libraryChangedTimer) clearTimeout(_libraryChangedTimer)
  _libraryChangedTimer = setTimeout(function () {
    _libraryChangedTimer = null
    reloadPlaces()
    if (activeTab.value === 'all') softRefetchAll()
    else if (activeTab.value === 'favorites') loadFavoriteItems({ keepScroll: true })
    else if (activeTab.value === 'history') loadHistoryItems({ keepScroll: true })
  }, 400)
}).catch(function () {})

// ── 右パネル選択状態 ─────────────────────────────────────────────
// Pinia の useSelectionStore はスキン JS から直接触れないため、
// 独自の選択状態を持ち、コアの右パネル（iframe の外側）には api.panel.setMedia で渡す（T137）
// ※ 下の watch(..., { immediate: true }) が setup 中に refetchAll → clearSelection を呼ぶため、
//   selectedItem はその前に宣言しておく必要がある（後ろにあると TDZ で ReferenceError。T115 で修正）
const selectedItem = ref(null)
function selectItem(item) {
  selectedItem.value = item
  // コアの右パネル（iframe の外）に渡す。T137 で <right-panel :media> から置き換え。
  // 既定では自動で開かない（設定 open_right_panel。misc-20261106）。OFF でもメディアは渡すので、
  // ユーザーが右端のボタンで開けば選んだ書庫の情報・タグが出る
  api.panel.setMedia(item, { open: !!skinSettings.open_right_panel }).catch(() => {})
}
function clearSelection() {
  selectedItem.value = null
  api.panel.setMedia(null).catch(() => {})
}
// Esc で選択を外す。★の色・まとめ・表紙を選ぶ画面が開いているときは、そちらを閉じるのが先
window.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || e.defaultPrevented || !selectedItem.value || coverPicker.item) return
  const tag = e.target && e.target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  clearSelection()
})

watch(allKey, refetchAll, { immediate: true })

watch(activeTab, function (tab) {
  vsScrollToTop()
  clearSelection()
  if (tab === 'all') refetchAll()
  else if (tab === 'favorites') loadFavoriteItems()
  else if (tab === 'history') loadHistoryItems()
  vsRecalcNow()
})

// 現在のタブの表示対象アイテム配列・件数
const currentTotalCount = computed(function () {
  if (activeTab.value === 'all') return allTotalCount.value
  if (activeTab.value === 'favorites') return filteredFavoriteItems.value.length
  return historyItems.value.length
})

// コアのステータスバーに、表示中のタブ（全て / お気に入り / 閲覧履歴）の冊数を出す（T168）。
// <media-provider> を使わず自前で取っているので、知らせないと件数が出ない
watch(currentTotalCount, function (n) {
  api.ui.setItemCount(n).catch(function () {})
  // 件数が変わったら、描く範囲を計算し直す（お気に入りでまとめから取り出したときなど、
  // 計算し直さないと増えた分が描かれなかった。T235）
  vsRecalcNow()
}, { immediate: true })
const currentDisplayItems = computed(function () {
  const src = activeTab.value === 'all' ? allItems.value
    : activeTab.value === 'favorites' ? filteredFavoriteItems.value
    : historyItems.value
  return src.slice(vs_startIdx.value, vs_endIdx.value)
})

// 仮想スクロールのマウント（テンプレートの棚グリッドがマウントされたら呼ぶ）
function mountShelfGrid(scrollEl, gridEl) {
  vsMount(scrollEl, gridEl, function () { return currentTotalCount.value }, function (start, end) {
    if (activeTab.value === 'all') fetchAllRange(start, end)
  })
}

// フォルダのカードを押したとき（T233）。お気に入りタブからでも「全て」タブに切り替えて、そのフォルダの中へ入る
function openFolderCard(folder) {
  if (activeTab.value !== 'all') activeTab.value = 'all'
  enterFolder(folder)
}

// ダブルクリック: 書庫と画像はコアの開き方で開く（ビューアーには同じ種類のものだけを渡し、前後のファイルで種類が混ざらないようにする）。
// フォルダは中へ入る（T233）
function onCardOpen(item) {
  if (!item) return
  if (item.kind === 'folder') { openFolderCard(item); return }
  const src = activeTab.value === 'all' ? allItems.value.filter(function (x) { return x && x.kind !== 'folder' })
    : activeTab.value === 'favorites' ? filteredFavoriteItems.value
    : historyItems.value
  const items = src.filter(function (x) { return x.media_type === item.media_type })
  openArchive(item.media_id, items)
}

// 右クリックでコアのメニュー（コア項目 + Extension 項目）を iframe の外側に出す（T158）。
// 座標は iframe 内の clientX / clientY のままでよい（コアが iframe の位置を足す）
function onItemContextMenu(item, e) {
  if (!item) return
  api.ui.showContextMenu({ mediaId: item.media_id, x: e.clientX, y: e.clientY }).catch(console.error)
}
