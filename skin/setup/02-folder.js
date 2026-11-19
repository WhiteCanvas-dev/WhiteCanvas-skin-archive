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
// libraryId → フォルダの一覧（中間のフォルダを補ったもの）
const folderMap = ref({})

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

// 今いる場所のソースのフォルダを読む（まだ読んでいなければ）
watch(currentPlace, function (place) {
  if (place && !folderMap.value[place.libraryId]) _loadFolders(place.libraryId)
}, { immediate: true })
_loadSources()

function _parentRel(relPath) {
  const idx = Math.max(relPath.lastIndexOf('/'), relPath.lastIndexOf('\\'))
  return idx > 0 ? relPath.slice(0, idx) : ''
}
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
  const list = folderMap.value[place.libraryId] || []
  const here = place.storagePath.toLowerCase()
  return list
    .filter(function (f) {
      if (!here) return _parentRel(f.relPath) === ''
      // 親のストレージのパス（ソースの接頭辞 + 親の relPath）が今いる場所と同じもの
      const prefix = f.storagePath.slice(0, f.storagePath.length - f.relPath.length)
      const parentRel = _parentRel(f.relPath)
      return parentRel !== '' && (prefix + parentRel).toLowerCase() === here
    })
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
  const list = folderMap.value[place.libraryId] || []
  const here = place.storagePath.toLowerCase()
  const cur = list.find(function (f) { return f.storagePath.toLowerCase() === here })
  if (!cur) {
    // 一覧をまだ読んでいない・見つからない。パスの最後の名前だけ出す
    const idx = Math.max(place.storagePath.lastIndexOf('/'), place.storagePath.lastIndexOf('\\'))
    crumbs.push({ key: 'cur', label: place.storagePath.slice(idx + 1), target: place })
    return crumbs
  }
  const prefix = cur.storagePath.slice(0, cur.storagePath.length - cur.relPath.length)
  const parts = cur.relPath.split(/[\/\\]/)
  let rel = ''
  parts.forEach(function (name, i) {
    rel = i === 0 ? name : rel + cur.relPath.charAt(rel.length) + name
    crumbs.push({ key: 'f' + i, label: name, target: { libraryId: place.libraryId, storagePath: prefix + rel, name: name } })
  })
  return crumbs
})
function onBreadcrumb(crumb, isLast) {
  if (isLast) return
  goToPlace(crumb.target)
}

// ライブラリが変わったら（フォルダが増えた・消えた）、ソースとフォルダを読み直す
function reloadPlaces() {
  _loadSources()
  const libs = Object.keys(folderMap.value)
  folderMap.value = {}
  libs.forEach(function (id) { _loadFolders(id) })
}
