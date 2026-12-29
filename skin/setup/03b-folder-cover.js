// ── フォルダの表紙（T363） ──────────────────────────────────────
// フォルダ（とソース）のカードに表紙を出す。表紙は次の順で決める:
//   1. 利用者が選んだもの（フォルダを右クリック →「表紙を選ぶ」のモーダルで、配下すべての書庫・画像から 1 つ）
//   2. 設定「フォルダの表紙を自動で出す」がオンなら、配下の書庫・画像をパスの自然順に並べた先頭（ユーザーと決めた。
//      今の並び替えに合わせると、並びを変えるたびに表紙が変わるので、名前の順で固定する）
//   3. どちらも無ければ今までどおりフォルダのアイコン
// 選んだ表紙は api.storage の folder_covers（{ フォルダのキー: media_id }）。キーはカードと同じ（ソースは src:<ID>、
// フォルダは dir:<ソース>:<パス>）なので、フォルダの名前を変えると選んだ表紙は外れて自動の表紙に戻る。
// 選んだもの・自動のものがライブラリから消えたら、ライブラリの変化で確かめ直して外す

const _COVER_TYPES = 'type:archive type:image -type:virtual'
const _COVER_PICKER_PAGE = 120

const folderCovers = ref({})
const _autoCovers = reactive(new Map())   // フォルダのキー → media_id（配下に無ければ null）
const _autoCoverPending = new Set()

api.storage.get('folder_covers').then(function (raw) {
  if (!raw) return
  try {
    const obj = JSON.parse(raw)
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) folderCovers.value = obj
  } catch (e) { /* 破損データは無視 */ }
  _dropMissingCovers()
}).catch(function () {})

function _persistFolderCovers() {
  api.storage.set('folder_covers', JSON.stringify(folderCovers.value)).catch(function () {})
}

// 選んだ表紙のうち、ライブラリから消えたものを外す
function _dropMissingCovers() {
  const ids = Array.from(new Set(Object.values(folderCovers.value).filter(function (v) { return typeof v === 'string' })))
  if (ids.length === 0) return
  api.media.getByIds(ids).then(function (items) {
    const alive = new Set((items || []).map(function (m) { return m.media_id }))
    const next = {}
    let changed = false
    Object.keys(folderCovers.value).forEach(function (k) {
      if (alive.has(folderCovers.value[k])) next[k] = folderCovers.value[k]
      else changed = true
    })
    if (changed) { folderCovers.value = next; _persistFolderCovers() }
  }).catch(function () {})
}

// フォルダのカードの絞り込み（配下すべて）。ソースは library:、フォルダは folder:（前方一致で配下も当たる）
function _folderScope(item) {
  if (item.isSource) return 'library:' + item.libraryId
  return 'folder:' + item.libraryId + ':' + String(item.storagePath || '').replace(/ /g, '%20')
}

function _loadAutoCover(item) {
  const key = item.key
  if (_autoCovers.has(key) || _autoCoverPending.has(key)) return
  _autoCoverPending.add(key)
  api.media.searchPaged({ query: _COVER_TYPES + ' ' + _folderScope(item), limit: 1, offset: 0, sortKey: 'path', sortDir: 'asc' })
    .then(function (items) { _autoCovers.set(key, items && items[0] ? items[0].media_id : null) })
    .catch(function () { _autoCovers.set(key, null) })
    .finally(function () { _autoCoverPending.delete(key) })
}

// カードに出す表紙の media_id（無ければ null）。自動の表紙はまだ調べていなければ、描いたあとで調べる
function folderCoverId(item) {
  if (!item || item.kind !== 'folder') return null
  const chosen = folderCovers.value[item.key]
  if (chosen) return chosen
  if (skinSettings.folder_cover_auto === false) return null
  if (!_autoCovers.has(item.key)) {
    // 描いている最中に reactive の中身を変えない（次の番に回す）
    Promise.resolve().then(function () { _loadAutoCover(item) })
    return null
  }
  return _autoCovers.get(item.key) || null
}

// ライブラリが変わったら自動の表紙を調べ直し、選んだ表紙が消えていないか確かめる
let _coverLibraryTimer = null
api.events.onLibraryChanged(function () {
  if (_coverLibraryTimer) clearTimeout(_coverLibraryTimer)
  _coverLibraryTimer = setTimeout(function () {
    _coverLibraryTimer = null
    _autoCovers.clear()
    _dropMissingCovers()
  }, 400)
}).catch(function () {})

// ── 表紙を選ぶモーダル ──
const coverPicker = reactive({ item: null, items: [], total: 0, loading: false })

function openCoverPicker(item) {
  if (!item || item.kind !== 'folder') return
  coverPicker.item = item
  coverPicker.items = []
  coverPicker.total = 0
  const query = _COVER_TYPES + ' ' + _folderScope(item)
  api.media.count({ query: query }).then(function (n) { if (coverPicker.item === item) coverPicker.total = n || 0 }).catch(function () {})
  loadMoreCoverCandidates()
}

function loadMoreCoverCandidates() {
  const item = coverPicker.item
  if (!item || coverPicker.loading) return
  coverPicker.loading = true
  const query = _COVER_TYPES + ' ' + _folderScope(item)
  api.media.searchPaged({ query: query, limit: _COVER_PICKER_PAGE, offset: coverPicker.items.length, sortKey: 'path', sortDir: 'asc' })
    .then(function (items) { if (coverPicker.item === item) coverPicker.items = coverPicker.items.concat(items || []) })
    .catch(function (e) { console.error('[skin-archive] 表紙の候補を読めませんでした:', e) })
    .finally(function () { coverPicker.loading = false })
}

function closeCoverPicker() {
  coverPicker.item = null
  coverPicker.items = []
}

function pickCover(media) {
  const item = coverPicker.item
  if (!item || !media) return
  const next = Object.assign({}, folderCovers.value)
  next[item.key] = media.media_id
  folderCovers.value = next
  _persistFolderCovers()
  closeCoverPicker()
}

// 選んだ表紙を外して自動（設定がオフならアイコン）に戻す
function resetCover() {
  const item = coverPicker.item
  if (!item) return
  const next = Object.assign({}, folderCovers.value)
  delete next[item.key]
  folderCovers.value = next
  _persistFolderCovers()
  closeCoverPicker()
}

function isCoverChosen(item) {
  return !!(item && folderCovers.value[item.key])
}

window.addEventListener('keydown', function (e) {
  // 使ったことを知らせる（本体の「フォーカスを外す」まで続けて動かさない）
  if (e.key === 'Escape' && coverPicker.item) { closeCoverPicker(); e.preventDefault() }
})
