// ── フォルダ・タグ等の絞り込み（<left-panel> のフォルダツリー等と連携） ──
// folder-tree Extension 等がフォルダをクリックすると tab.filters（pill配列）に
// folder:/library:/tag: 等の pill が積まれる。これは useSkin.ts が skinFilters
// として公開している（コアの MediaProvider が effectiveQuery を組み立てる際に
// 使っているのと同じデータソース）。
//
// pill.value は「folder:{libraryId}:{path}」のようなクエリトークンそのもの
// なので、そのままクエリ文字列に連結できる（skin-cinema の 02-search.js のように
// オブジェクト形式へ変換する必要はない。こちらは searchPaged/count が受け取る
// クエリ構文がコアの検索バーと共通のため）。
//
// フォルダツリー UI 自体は自前実装せず <left-panel>（folder-tree Extension が
// 提供）をそのまま利用する。folder-tree はコア Extension のため常に存在する前提。
//
// T233: 「全て」タブはエクスプローラーのように「今いる場所」の直下を並べる。今いる場所はタブの絞り込みの
// folder: / library: pill（フォルダツリーで選んだのと同じ）。無ければいちばん上（ソースのカードを並べる）。
// フォルダのカードを押すと pill を置き換えて中へ入る（フォルダツリーで選んだのと同じ値）

function _isTypePill(v) { return /^type:/i.test(v) }
function _isPlacePill(v) { return /^(folder|library):/i.test(v) }

// 今いる場所以外の絞り込み（タグ・取り込み日など）とテキスト。これがあると「検索」として今いる場所の配下を平らに並べる
const extraFilterQuery = computed(function () {
  const parts = []
  for (const pill of skinFilters.value) {
    const v = (pill.value || '').trim()
    // type: pill はタブに残っていた以前の絞り込み（本スキン適用前からの状態）の可能性があるため無視する
    // （本スキンが並べる種別は決まっていて、他の type: と OR 結合されて対象外の種別まで出るのを防ぐ）
    if (!v || _isTypePill(v) || _isPlacePill(v)) continue
    parts.push(v)
  }
  if (skinTextQuery.value && skinTextQuery.value.trim()) parts.push(skinTextQuery.value.trim())
  return parts.join(' ')
})

// 今いる場所の pill を含む絞り込み全部（検索のときの範囲。folder: は配下すべて）
const activeFilterQuery = computed(function () {
  const parts = []
  for (const pill of skinFilters.value) {
    const v = (pill.value || '').trim()
    if (!v || _isTypePill(v)) continue
    parts.push(v)
  }
  if (skinTextQuery.value && skinTextQuery.value.trim()) parts.push(skinTextQuery.value.trim())
  return parts.join(' ')
})

// 今いる場所。{ libraryId, storagePath }（storagePath が空ならソースの直下）。null ならいちばん上。
// pill が複数あれば最後のもの（フォルダツリーは folder: と library: を入れ替えて 1 つだけ置く）
const currentPlace = computed(function () {
  let place = null
  for (const pill of skinFilters.value) {
    const v = (pill.value || '').trim()
    let m = v.match(/^folder:([^:]+):(.+)$/i)
    if (m) { place = { libraryId: m[1], storagePath: m[2].replace(/%20/g, ' ') }; continue }
    m = v.match(/^library:(.+)$/i)
    if (m) place = { libraryId: m[1], storagePath: '' }
  }
  return place
})

// ── ソースとフォルダの一覧 ──────────────────────────────────────
const sourceList = ref([])
// libraryId → ソース全体のフォルダの一覧（中間のフォルダを補ったもの）。名前で検索するときだけ使う
// （ソースの全ファイルを読むので、ふだんの移動では読まない。T234）
const folderMap = ref({})
// 今いる場所ごとの直下のフォルダ（api.source.childFolders。直下の数だけ読む。T234）。キーは _placeKey
const childMap = ref({})
// storagePath のうちソースより上の部分（例 'picture\'。ソースがストレージの直下なら ''）。パンくずに使う。
// ソースの一覧の relative_root から出す。ソースが見つからなければ undefined
function _rootPrefix(libraryId) {
  const s = sourceList.value.find(function (x) { return x.library_id === libraryId })
  if (!s || typeof s.relative_root !== 'string') return undefined
  return s.relative_root ? s.relative_root + '\\' : ''
}

function _loadSources() {
  return api.source.list().then(function (list) { sourceList.value = list || [] }).catch(function () { sourceList.value = [] })
}

// api.source.folderList() は直下にファイルを持つフォルダだけを返すので、サブフォルダしか持たない中間のフォルダが無い。
// 祖先をたどって補う（folder-tree・skin-cinema と同じ。storagePath は末尾が relPath と一致するので、その手前をソースの接頭辞にする）
function _withAncestorFolders(list) {
  const out = []
  const seen = new Set()
  const key = function (relPath) { return relPath.toLowerCase() }
  list.forEach(function (f) { seen.add(key(f.relPath)) })
  list.forEach(function (f) {
    out.push(f)
    const prefix = f.storagePath.slice(0, f.storagePath.length - f.relPath.length)
    let rel = f.relPath
    for (;;) {
      const idx = Math.max(rel.lastIndexOf('/'), rel.lastIndexOf('\\'))
      if (idx <= 0) break
      rel = rel.slice(0, idx)
      if (seen.has(key(rel))) break
      seen.add(key(rel))
      const nameIdx = Math.max(rel.lastIndexOf('/'), rel.lastIndexOf('\\'))
      out.push({
        libraryId: f.libraryId, sourceName: f.sourceName,
        name: nameIdx >= 0 ? rel.slice(nameIdx + 1) : rel,
        relPath: rel, storagePath: prefix + rel, count: 0,
      })
    }
  })
  return out
}

function _loadFolders(libraryId) {
  return api.source.folderList(libraryId).then(function (list) {
    const next = Object.assign({}, folderMap.value)
    next[libraryId] = _withAncestorFolders(list || [])
    folderMap.value = next
  }).catch(function () {})
}

function _placeKey(libraryId, storagePath) {
  return libraryId + '\u0000' + (storagePath || '').toLowerCase()
}
function _loadChildren(libraryId, storagePath) {
  return api.source.childFolders(libraryId, storagePath || '').then(function (list) {
    list = list || []
    const next = Object.assign({}, childMap.value)
    next[_placeKey(libraryId, storagePath)] = list
    childMap.value = next
  }).catch(function () {})
}
// 今いる場所の直下のフォルダを読む（まだ読んでいなければ）
function _loadPlace(place) {
  if (!place) return
  if (!childMap.value[_placeKey(place.libraryId, place.storagePath)]) _loadChildren(place.libraryId, place.storagePath)
}
watch(currentPlace, _loadPlace, { immediate: true })
_loadSources()

const _nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// 今いる場所の直下のフォルダ（いちばん上ならソース）。名前順。カードに使う形 { kind: 'folder', ... }
const childFolders = computed(function () {
  const place = currentPlace.value
  if (!place) {
    return sourceList.value
      .map(function (s) {
        return { kind: 'folder', key: 'src:' + s.library_id, name: s.name || s.full_path, libraryId: s.library_id, storagePath: '', relPath: '', isSource: true }
      })
  }
  return (childMap.value[_placeKey(place.libraryId, place.storagePath)] || [])
    .map(function (f) {
      return { kind: 'folder', key: 'dir:' + f.libraryId + ':' + f.storagePath, name: f.name, libraryId: f.libraryId, storagePath: f.storagePath, relPath: f.relPath, isSource: false }
    })
    .sort(function (a, b) { return _nameCollator.compare(a.name, b.name) })
})

// ── 移動（フォルダツリーで選んだのと同じ pill に置き換える） ─────────────────
function _sourceName(libraryId) {
  const s = sourceList.value.find(function (x) { return x.library_id === libraryId })
  return s ? (s.name || s.full_path) : libraryId
}

async function goToPlace(target) {
  // 今の場所の pill（folder: / library:）を外してから新しいものを置く。target が null ならいちばん上（外すだけ）
  for (const pill of skinFilters.value.slice()) {
    if (_isPlacePill((pill.value || '').trim())) await api.search.removeFilter(pill.id).catch(function () {})
  }
  if (!target) return
  if (!target.storagePath) {
    await api.search.addFilter({ label: 'source: ' + _sourceName(target.libraryId), value: 'library:' + target.libraryId }).catch(function () {})
  } else {
    await api.search.addFilter({ label: 'folder: ' + target.name, value: 'folder:' + target.libraryId + ':' + target.storagePath.replace(/ /g, '%20') }).catch(function () {})
  }
}

function enterFolder(folder) {
  goToPlace({ libraryId: folder.libraryId, storagePath: folder.storagePath, name: folder.name })
}

// パンくず: いちばん上 › ソース › フォルダ › …。押したところへ戻る
const breadcrumbs = computed(function () {
  const crumbs = [{ key: 'root', label: api.i18n.t('archive.breadcrumbRoot'), target: null }]
  const place = currentPlace.value
  if (!place) return crumbs
  crumbs.push({ key: 'src', label: _sourceName(place.libraryId), target: { libraryId: place.libraryId, storagePath: '' } })
  if (!place.storagePath) return crumbs
  const here = place.storagePath
  const prefix = _rootPrefix(place.libraryId)
  if (prefix === undefined || here.length <= prefix.length || here.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) {
    // ソースの一覧をまだ読んでいない・ソースの外のパス。パスの最後の名前だけ出す
    const idx = Math.max(here.lastIndexOf('/'), here.lastIndexOf('\\'))
    crumbs.push({ key: 'cur', label: here.slice(idx + 1), target: place })
    return crumbs
  }
  // ソースからの相対パスを区切りごとに辿る（区切りの文字はパスのまま使う）
  const rel = here.slice(prefix.length)
  let pos = 0
  rel.split(/[\/\\]/).forEach(function (name, i) {
    pos += name.length
    crumbs.push({ key: 'f' + i, label: name, target: { libraryId: place.libraryId, storagePath: prefix + rel.slice(0, pos), name: name } })
    pos += 1
  })
  return crumbs
})
function onBreadcrumb(crumb, isLast) {
  if (isLast) return
  goToPlace(crumb.target)
}

// ライブラリが変わったら（フォルダが増えた・消えた）、ソースと今いる場所の直下のフォルダを読み直す。
// ほかの場所の直下は捨てて、行ったときに読み直す。ソース全体のフォルダの一覧は、名前で検索している間だけ読み直す
// （スキャンの間は何度も届くので、ソースの全ファイルを読む一覧をそのたびに作らない。T234）
function reloadPlaces() {
  _loadSources()
  // 今いる場所の分は読み直すまで残す（消すとフォルダのカードが一度消え、取り直しでスクロール位置が先頭に戻る）
  const place = currentPlace.value
  const keep = place ? _placeKey(place.libraryId, place.storagePath) : null
  const next = {}
  if (keep && childMap.value[keep]) next[keep] = childMap.value[keep]
  childMap.value = next
  if (place) _loadChildren(place.libraryId, place.storagePath)
  const libs = Object.keys(folderMap.value)
  folderMap.value = {}
  if (searchWords.value.length) libs.forEach(function (id) { _loadFolders(id) })
}
