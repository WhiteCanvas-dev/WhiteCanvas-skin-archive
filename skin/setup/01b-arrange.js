// ── お気に入りの並び替え・手動の並び・まとめ（T235） ─────────────────
// お気に入りタブに並べるものを決める（色の絞り込み → まとめ → 並び替え）。ドラッグ & ドロップで手動の並びを変え、
// 重ねるとまとめ（iOS のフォルダのようなもの。1 段だけ）を作る。まとめを押すと半透明のモーダルで中身を出す。
//
// 保存（api.storage。プロファイルの DB に残る）:
// - 'favorite_sort': { key: 'manual' | 'added' | 'name', dir: 'asc' | 'desc' }
// - 'favorite_layout': { order: [キー…], groups: { <id>: { name, items: [キー…], created } } }
//   キーは 'm:<media_id>'（書庫・画像）/ 'f:<フォルダのカードの key>'（フォルダ）/ 'g:<まとめの id>'。
//   まとめに入っているものは order に入れない。記録に無いお気に入り（新しく入れたものなど）は末尾に足して見せる
//   （記録は、並びを変えたときに書き直す）
// 手動以外の並びでは、まとめはフォルダと同じ扱い（フォルダとまとめを先頭に、その後ろに書庫と画像。それぞれをその並びで）

const FAV_SORT_OPTIONS = [
  { value: 'manual', labelKey: 'archive.favSort.manual' },
  { value: 'added',  labelKey: 'archive.favSort.added' },
  { value: 'name',   labelKey: 'archive.favSort.name' },
]
const favSortKey = ref('added')
const favSortDir = ref('desc')   // 追加順の降順 = 新しいお気に入りが先頭（以前の並び）
api.storage.get('favorite_sort').then(function (raw) {
  if (!raw) return
  try {
    const s = JSON.parse(raw)
    if (FAV_SORT_OPTIONS.some(function (o) { return o.value === s.key })) favSortKey.value = s.key
    if (s.dir === 'asc' || s.dir === 'desc') favSortDir.value = s.dir
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})
function _persistFavSort() {
  api.storage.set('favorite_sort', JSON.stringify({ key: favSortKey.value, dir: favSortDir.value })).catch(function () {})
}
function setFavSortKey(value) {
  if (!FAV_SORT_OPTIONS.some(function (o) { return o.value === value })) return
  // 選び直したときの向き: 名前は昇順（あ→ん）、追加順は降順（新しいものが先頭）から
  if (value !== favSortKey.value) favSortDir.value = value === 'name' ? 'asc' : 'desc'
  favSortKey.value = value
  _persistFavSort()
  vsScrollToTop()
  vsRecalcNow()
}
function toggleFavSortDir() {
  favSortDir.value = favSortDir.value === 'asc' ? 'desc' : 'asc'
  _persistFavSort()
  vsRecalcNow()
}

// お気に入りのキー（並びとまとめの記録に使う）
function favoriteKey(item) {
  if (!item) return ''
  if (item.kind === 'group') return 'g:' + item.gid
  if (item.kind === 'folder') return 'f:' + item.key
  return 'm:' + item.media_id
}

// ── 記録（手動の並びとまとめ） ─────────────────────────────────────
const favLayout = ref({ order: [], groups: {} })
api.storage.get('favorite_layout').then(function (raw) {
  if (!raw) return
  try {
    const v = JSON.parse(raw)
    const order = Array.isArray(v && v.order) ? v.order.filter(function (k) { return typeof k === 'string' }) : []
    const groups = {}
    if (v && v.groups && typeof v.groups === 'object') {
      Object.keys(v.groups).forEach(function (gid) {
        const g = v.groups[gid]
        if (!g || !Array.isArray(g.items)) return
        groups[gid] = { name: typeof g.name === 'string' ? g.name : '', items: g.items.filter(function (k) { return typeof k === 'string' }), created: Number(g.created) || 0 }
      })
    }
    favLayout.value = { order: order, groups: groups }
  } catch (e) { /* 破損データは無視 */ }
}).catch(function () {})
function _cloneLayout(L) { return JSON.parse(JSON.stringify(L)) }
function _saveLayout(L) {
  favLayout.value = L
  api.storage.set('favorite_layout', JSON.stringify(L)).catch(function () {})
}

// 記録を今のお気に入りに合わせた形（外したものを除き、記録に無いものを末尾に足す。空のまとめは消す）
const normFavLayout = computed(function () {
  const valid = new Set()
  favoriteFolders.value.forEach(function (f) { valid.add('f:' + f.key) })
  favoriteIds.forEach(function (id) { valid.add('m:' + id) })
  const L = favLayout.value
  const used = new Set()
  const groups = {}
  Object.keys(L.groups).forEach(function (gid) {
    const g = L.groups[gid]
    const items = g.items.filter(function (k) { return valid.has(k) && !used.has(k) })
    items.forEach(function (k) { used.add(k) })
    if (items.length) groups[gid] = { name: g.name, items: items, created: g.created }
  })
  const order = []
  const inOrder = new Set()
  L.order.forEach(function (k) {
    if (inOrder.has(k)) return
    if (k.startsWith('g:')) {
      if (groups[k.slice(2)]) { order.push(k); inOrder.add(k) }
      return
    }
    if (valid.has(k) && !used.has(k)) { order.push(k); inOrder.add(k); used.add(k) }
  })
  Object.keys(groups).forEach(function (gid) {
    if (!inOrder.has('g:' + gid)) { order.push('g:' + gid); inOrder.add('g:' + gid) }
  })
  // 記録に無いお気に入りは末尾に（入れた順）
  favoriteFolders.value.forEach(function (f) {
    const k = 'f:' + f.key
    if (!used.has(k)) { order.push(k); used.add(k) }
  })
  favoriteIds.forEach(function (id) {
    const k = 'm:' + id
    if (!used.has(k)) { order.push(k); used.add(k) }
  })
  return { order: order, groups: groups }
})

// お気に入りを外したとき（01-storage.js の setFavorite）、記録からも消す
function removeFromFavoriteLayout(key) {
  const L = _cloneLayout(favLayout.value)
  L.order = L.order.filter(function (k) { return k !== key })
  Object.keys(L.groups).forEach(function (gid) {
    L.groups[gid].items = L.groups[gid].items.filter(function (k) { return k !== key })
    if (!L.groups[gid].items.length) {
      delete L.groups[gid]
      L.order = L.order.filter(function (k) { return k !== 'g:' + gid })
    }
  })
  _saveLayout(L)
}

// ── 並べるもの ─────────────────────────────────────────────────
// キー → 読み込んだお気に入り（フォルダ・書庫・画像）
const favItemMap = computed(function () {
  const map = new Map()
  favoriteItems.value.forEach(function (it) { map.set(favoriteKey(it), it) })
  return map
})
// 書庫・画像をお気に入りに入れた順（favoriteIds は入れた順の Set）
const _favMediaRank = computed(function () {
  const rank = new Map()
  let i = 0
  favoriteIds.forEach(function (id) { rank.set(id, i++) })
  return rank
})
function _favName(item) {
  if (item.kind === 'group' || item.kind === 'folder') return item.name || ''
  return item.filename || ''
}
function _favAdded(item) {
  if (item.kind === 'group') return item.created || 0
  if (item.kind === 'folder') return item.added || 0
  return _favMediaRank.value.get(item.media_id) || 0
}
function _isContainer(item) { return item.kind === 'group' || item.kind === 'folder' }
// 手動ならそのまま。ほかはフォルダとまとめを先頭に、その後ろに書庫と画像（それぞれをその並びで）
function _sortFav(list) {
  if (favSortKey.value === 'manual') return list
  const sign = favSortDir.value === 'asc' ? 1 : -1
  const byName = function (a, b) { return _nameCollator.compare(_favName(a), _favName(b)) }
  const cmp = favSortKey.value === 'name'
    ? function (a, b) { return sign * byName(a, b) }
    : function (a, b) { return sign * (_favAdded(a) - _favAdded(b)) || byName(a, b) }
  return list.filter(_isContainer).sort(cmp).concat(list.filter(function (x) { return !_isContainer(x) }).sort(cmp))
}
// まとめのカード（members は色の絞り込みと並び替えのあと）
function _groupItem(gid, g, filter) {
  const map = favItemMap.value
  let members = g.items.map(function (k) { return map.get(k) }).filter(Boolean)
  if (filter) members = members.filter(function (m) { return favoriteColorKey(m) === filter })
  return { kind: 'group', key: 'g:' + gid, gid: gid, name: g.name, created: g.created || 0, members: _sortFav(members) }
}

// お気に入りタブに並べるもの。色で絞り込むと、当てはまるものが入っているまとめだけを出す（中も当てはまるものだけ）
const filteredFavoriteItems = computed(function () {
  const L = normFavLayout.value
  const map = favItemMap.value
  const filter = favoriteFilter.value
  const out = []
  L.order.forEach(function (k) {
    if (k.startsWith('g:')) {
      const g = _groupItem(k.slice(2), L.groups[k.slice(2)], filter)
      if (g.members.length) out.push(g)
      return
    }
    const it = map.get(k)
    if (!it) return
    if (filter && favoriteColorKey(it) !== filter) return
    out.push(it)
  })
  return _sortFav(out)
})

// ── まとめのモーダル ─────────────────────────────────────────────
const openGroupId = ref(null)
const groupRenaming = ref(false)
const groupNameDraft = ref('')
const openGroup = computed(function () {
  const gid = openGroupId.value
  if (!gid) return null
  const g = normFavLayout.value.groups[gid]
  return g ? _groupItem(gid, g, favoriteFilter.value) : null
})
// まとめが無くなった（最後の 1 つを外した・取り出した）ら閉じる
watch(openGroup, function (g) {
  if (openGroupId.value && !g) closeGroupModal()
})
function openGroupModal(item) {
  if (!item || item.kind !== 'group') return
  groupRenaming.value = false
  openGroupId.value = item.gid
}
function closeGroupModal() {
  commitGroupRename()
  openGroupId.value = null
}
function startGroupRename() {
  if (!openGroup.value) return
  groupNameDraft.value = openGroup.value.name
  groupRenaming.value = true
}
function commitGroupRename() {
  if (!groupRenaming.value) return
  groupRenaming.value = false
  const gid = openGroupId.value
  const name = groupNameDraft.value.trim()
  const L = _cloneLayout(normFavLayout.value)
  if (!gid || !L.groups[gid] || !name || name === L.groups[gid].name) return
  L.groups[gid].name = name
  _saveLayout(L)
}
// Esc: 名前の入力中なら入力をやめる。そうでなければモーダルを閉じる（★の色のポップアップが出ていれば、そちらが先に閉じる）
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || !openGroupId.value) return
  if (groupRenaming.value) groupRenaming.value = false
  else closeGroupModal()
  e.stopPropagation()
}, true)
// まとめの中のもの: クリックで選ぶ（フォルダは中へ入る）・ダブルクリックで開く
function onGroupMemberClick(item) {
  if (item.kind === 'folder') { closeGroupModal(); openFolderCard(item); return }
  selectItem(item)
}
function onGroupMemberOpen(item) {
  if (item.kind === 'folder') return
  const members = openGroup.value ? openGroup.value.members : []
  openArchive(item.media_id, members.filter(function (x) { return x.media_type === item.media_type }))
}

// 新しいまとめの名前（「まとめ」「まとめ 2」…）
function _newGroupName(L) {
  const base = api.i18n.t('archive.group.defaultName')
  const names = new Set(Object.keys(L.groups).map(function (gid) { return L.groups[gid].name }))
  if (!names.has(base)) return base
  for (let n = 2; ; n++) if (!names.has(base + ' ' + n)) return base + ' ' + n
}
function _newGroupId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

// ── ドラッグ & ドロップ ─────────────────────────────────────────
// 押して 6px 動かしたら始める（それまではふつうのクリック）。棚の上では:
// - カードの真ん中に重ねる → まとめる（まとめに重ねたら、そのまとめに入れる。まとめはまとめに入れない）
// - カードの左右の端・すき間 → その位置に入れる（手動の並びのときだけ）
// まとめのモーダルの中では、モーダルの外へ出すとまとめから取り出し（まとめの後ろに置く）、中では位置を変える（手動のときだけ）
const favDrag = ref(null)   // { key, item, fromGroup, startX, startY, x, y, active, target }
let _suppressClickUntil = 0
let _scrollVel = 0
let _autoScrollRaf = null

function onFavPointerDown(item, e, fromGroup) {
  if (activeTab.value !== 'favorites' || e.button !== 0 || !item || favDrag.value) return
  favDrag.value = { key: favoriteKey(item), item: item, fromGroup: fromGroup || null, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false, target: null }
  document.addEventListener('pointermove', _onDragMove, true)
  document.addEventListener('pointerup', _onDragUp, true)
  document.addEventListener('pointercancel', _onDragCancel, true)
}
function _endDragListeners() {
  document.removeEventListener('pointermove', _onDragMove, true)
  document.removeEventListener('pointerup', _onDragUp, true)
  document.removeEventListener('pointercancel', _onDragCancel, true)
  _scrollVel = 0
}
function _onDragMove(e) {
  const d = favDrag.value
  if (!d) return
  if (!d.active) {
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return
    d.active = true
    starPicker.value = null
    nameTip.value = null
  }
  d.x = e.clientX
  d.y = e.clientY
  d.target = d.fromGroup ? _groupTarget(d, e) : _gridTarget(d, e)
  if (!d.fromGroup) _autoScroll(e.clientY)
  e.preventDefault()
}
function _onDragCancel() {
  _endDragListeners()
  favDrag.value = null
}
function _onDragUp() {
  _endDragListeners()
  const d = favDrag.value
  favDrag.value = null
  if (!d || !d.active) return
  // 離したところで起きるクリック（カードを開く・選ぶ）を止める
  _suppressClickUntil = Date.now() + 400
  _applyDrop(d)
}
document.addEventListener('click', function (e) {
  if (Date.now() < _suppressClickUntil) {
    _suppressClickUntil = 0
    e.stopPropagation()
    e.preventDefault()
  }
}, true)

// 棚の上の行き先（並びの計算は 00-utils.js の仮想スクロールと同じ）
function _gridTarget(d, e) {
  const grid = document.querySelector('.arc-shelf-grid')
  if (!grid) return null
  const items = filteredFavoriteItems.value
  const n = items.length
  const r = grid.getBoundingClientRect()
  const cols = vs_cols.value
  const colW = vs_colW.value
  const step = colW + vs_colGap.value
  const slot = vs_rowH.value + _VS_ROW_GAP
  const x = e.clientX - r.left - _VS_SIDE_PAD
  const y = e.clientY - r.top
  const manual = favSortKey.value === 'manual'
  if (y < 0) return manual ? { kind: 'insert', index: 0, after: false } : null
  const row = Math.floor(y / slot)
  const col = Math.max(0, Math.min(cols - 1, Math.floor(x / step)))
  const cx = x - col * step
  const cy = y - row * slot
  const idx = row * cols + col
  if (idx < n && cy <= vs_rowH.value && cx >= colW * 0.25 && cx <= colW * 0.75 && d.item.kind !== 'group') {
    const tk = favoriteKey(items[idx])
    if (tk !== d.key) return { kind: 'merge', index: idx, key: tk }
  }
  if (!manual) return null
  if (idx >= n) return { kind: 'insert', index: n, after: true }
  const after = cx >= colW / 2
  return { kind: 'insert', index: after ? idx + 1 : idx, after: after }
}
// モーダルの中の行き先
function _groupTarget(d, e) {
  const panel = document.querySelector('.arc-group-modal__panel')
  if (!panel) return null
  const r = panel.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return { kind: 'out' }
  if (favSortKey.value !== 'manual') return null
  const el = document.elementFromPoint(e.clientX, e.clientY)
  const cell = el && el.closest ? el.closest('[data-member-index]') : null
  if (!cell) return null
  const i = Number(cell.getAttribute('data-member-index'))
  const cr = cell.getBoundingClientRect()
  const after = e.clientX >= cr.left + cr.width / 2
  return { kind: 'insert', index: after ? i + 1 : i, after: after }
}
// 棚の上端・下端の近くでは、ゆっくりスクロールする
function _autoScroll(clientY) {
  const sc = document.querySelector('.arc-shelf-scroll')
  if (!sc) return
  const r = sc.getBoundingClientRect()
  _scrollVel = clientY < r.top + 50 ? -12 : clientY > r.bottom - 50 ? 12 : 0
  if (!_scrollVel || _autoScrollRaf) return
  const stepScroll = function () {
    if (!_scrollVel || !favDrag.value) { _autoScrollRaf = null; return }
    sc.scrollTop += _scrollVel
    _autoScrollRaf = requestAnimationFrame(stepScroll)
  }
  _autoScrollRaf = requestAnimationFrame(stepScroll)
}

// 並んでいるもの（keys）の index の位置に、key を入れ直す（keys は自分を含む・表示している並び）。
// 記録の列 list のどこに入れるかを返す: 表示で直後に来るものの前、無ければ表示で直前に来るものの後ろ
function _insertAt(list, keys, key, index) {
  const from = keys.indexOf(key)
  const rest = keys.filter(function (k) { return k !== key })
  const pos = from >= 0 && from < index ? index - 1 : index
  const out = list.filter(function (k) { return k !== key })
  if (pos < rest.length) {
    out.splice(out.indexOf(rest[pos]), 0, key)
  } else if (rest.length) {
    out.splice(out.indexOf(rest[rest.length - 1]) + 1, 0, key)
  } else {
    out.push(key)
  }
  return out
}

function _applyDrop(d) {
  const t = d.target
  if (!t) return
  const L = _cloneLayout(normFavLayout.value)
  if (d.fromGroup) {
    const g = L.groups[d.fromGroup]
    if (!g) return
    if (t.kind === 'out') {
      // まとめから取り出して、まとめの後ろに置く。モーダルは閉じる（iOS と同じ）
      g.items = g.items.filter(function (k) { return k !== d.key })
      const gi = L.order.indexOf('g:' + d.fromGroup)
      L.order.splice(gi + 1, 0, d.key)
      if (!g.items.length) {
        delete L.groups[d.fromGroup]
        L.order = L.order.filter(function (k) { return k !== 'g:' + d.fromGroup })
      }
      _saveLayout(L)
      closeGroupModal()
    } else if (t.kind === 'insert' && openGroup.value) {
      const keys = openGroup.value.members.map(favoriteKey)
      g.items = _insertAt(g.items, keys, d.key, t.index)
      _saveLayout(L)
    }
    return
  }
  const keys = filteredFavoriteItems.value.map(favoriteKey)
  if (t.kind === 'merge') {
    L.order = L.order.filter(function (k) { return k !== d.key })
    if (t.key.startsWith('g:')) {
      const g = L.groups[t.key.slice(2)]
      if (!g) return
      g.items.push(d.key)
    } else {
      const gid = _newGroupId()
      L.groups[gid] = { name: _newGroupName(L), items: [t.key, d.key], created: Date.now() }
      L.order[L.order.indexOf(t.key)] = 'g:' + gid
    }
  } else if (t.kind === 'insert') {
    L.order = _insertAt(L.order, keys, d.key, t.index)
  }
  _saveLayout(L)
  vsRecalcNow()
}

// 見た目: ドラッグ中のカード・重ねる先・入れる位置
function favCardClass(item) {
  const d = favDrag.value
  if (!d || !d.active || !item) return {}
  const k = favoriteKey(item)
  return {
    'arc-book--dragging': k === d.key,
    'arc-book--merge-target': !!d.target && d.target.kind === 'merge' && d.target.key === k,
  }
}
// 棚の上の入れる位置の縦線（左の端か、右の端）
const favInsertStyle = computed(function () {
  const d = favDrag.value
  if (!d || !d.active || d.fromGroup || !d.target || d.target.kind !== 'insert') return null
  const i = d.target.index
  const gap = vs_colGap.value
  let left, top
  if (d.target.after && i > 0) {
    left = vsItemLeft(i - 1) + vs_colW.value + gap / 2
    top = vsItemTop(i - 1)
  } else {
    left = vsItemLeft(i) - gap / 2
    top = vsItemTop(i)
  }
  return { left: (left - 2) + 'px', top: top + 'px', height: vs_rowH.value + 'px' }
})
// モーダルの中の入れる位置（そのカードの左か右に線を出す）
function memberInsertClass(i) {
  const d = favDrag.value
  if (!d || !d.active || !d.fromGroup || !openGroup.value) return {}
  const t = d.target && d.target.kind === 'insert' ? d.target : null
  return {
    'arc-book--dragging': favoriteKey(openGroup.value.members[i]) === d.key,
    'arc-group-member--insert-before': !!t && !t.after && t.index === i,
    'arc-group-member--insert-after': !!t && t.after && t.index === i + 1,
  }
}
// モーダルの外へ出している間（離すと取り出す）
const groupDragOut = computed(function () {
  const d = favDrag.value
  return !!(d && d.active && d.fromGroup && d.target && d.target.kind === 'out')
})
