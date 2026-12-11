// ── 戻る / 進む（T361。本体の api.nav） ─────────────────────────────
// 「今いる場所（フォルダ・ソース・いちばん上）」と「タブ（全て / お気に入り / 履歴）」の組を 1 つのページとして履歴に積む。
// フォルダに入る・パンくず・左のフォルダツリーで場所が変わっても、ここで見張って積む。
// 値: { v: 1, tab, place: { libraryId, storagePath, name } | null }（最初のページは replace で今の場所にする）
// 戻る / 進むで描き直す間は積まない（積むと「進む」が消える）。場所はピルの置き換え（外す → 足す）で変わり、
// 途中の場所（外したあと・足す前の「いちばん上」）や、置き換えの知らせが後から届くことがあるので、変化が落ち着いて
// から（_NAV_SETTLE_MS）1 回だけ積む。戻る / 進むで描き直すときは、行き先（_navTarget）に着くまでは積まない
const _NAV_SETTLE_MS = 200
const _NAV_VERSION = 1
const _navApi = api.nav && typeof api.nav.push === 'function' ? api.nav : null
let _navKey = null
let _navTarget = null
let _navTargetTimer = null
let _navSettleTimer = null
// 場所（とタブ）ごとの最後のスクロールの位置（T371。キーは _navStateKey）。戻る / 進むで着いたら戻す。
// 履歴の 1 歩ごとではなく場所ごとに持つ（同じフォルダに 2 度いた歩は、あとで見ていた位置に戻る）。メモリの上だけ
const _navScroll = new Map()
const _NAV_SCROLL_MAX = 200

function _navState() {
  const place = currentPlace.value
  const name = place && place.storagePath ? (place.storagePath.split(/[\/\\]/).pop() || '') : ''
  return {
    v: _NAV_VERSION,
    tab: activeTab.value,
    place: place ? { libraryId: place.libraryId, storagePath: place.storagePath || '', name: name } : null,
  }
}
function _navStateKey(s) {
  const p = s.place
  return s.tab + '\u0000' + (p ? p.libraryId + '\u0000' + p.storagePath.toLowerCase() : '')
}

if (_navApi) {
  vsScrollListener = function (top) {
    // 戻る / 進むで描き直している途中（行き先に着く前）の位置は、どの場所のものか分からないので覚えない
    if (_navTarget !== null) return
    const key = _navStateKey(_navState())
    _navScroll.delete(key)
    _navScroll.set(key, top)
    if (_navScroll.size > _NAV_SCROLL_MAX) _navScroll.delete(_navScroll.keys().next().value)
  }

  let first = true
  const settle = function () {
    _navSettleTimer = null
    const s = _navState()
    const key = _navStateKey(s)
    if (_navTarget !== null) {
      if (key !== _navTarget) return
      _navTarget = null
      if (_navTargetTimer) { clearTimeout(_navTargetTimer); _navTargetTimer = null }
      _navKey = key
      return
    }
    if (key === _navKey) return
    _navKey = key
    // 押して来た場所は先頭から見せるので、前にいたときの位置は忘れる（あとで戻る / 進むで来たら、今度見た位置に戻す）
    _navScroll.delete(key)
    if (first) { first = false; _navApi.replace(s).catch(function () {}); return }
    _navApi.push(s).catch(function () {})
  }
  settle()
  watch([currentPlace, activeTab], function () {
    if (_navSettleTimer) clearTimeout(_navSettleTimer)
    _navSettleTimer = setTimeout(settle, _NAV_SETTLE_MS)
  })

  _navApi.onChange(async function (state) {
    if (!state || state.v !== _NAV_VERSION) return
    const tab = ['all', 'favorites', 'history'].indexOf(state.tab) >= 0 ? state.tab : 'all'
    const want = state.place && typeof state.place.libraryId === 'string' ? state.place : null
    const target = _navStateKey({ tab: tab, place: want })
    if (target === _navKey) return
    _navTarget = target
    // 着かなかった（ソースが消えた・置き換えに失敗した）ときに、見張りが止まったままにならないように
    if (_navTargetTimer) clearTimeout(_navTargetTimer)
    _navTargetTimer = setTimeout(function () { _navTarget = null; _navTargetTimer = null; _navKey = _navStateKey(_navState()) }, 3000)
    // 前にいたときの位置へ戻す（場所を変えたあとに走る「先頭へ戻す」の代わりに、この位置へ動かす）
    const top = _navScroll.get(target)
    if (typeof top === 'number' && top > 0) vsRestoreScroll(top, function () { return _navStateKey(_navState()) === target })
    activeTab.value = tab
    const cur = currentPlace.value
    const same = (!cur && !want) || (cur && want && cur.libraryId === want.libraryId && (cur.storagePath || '').toLowerCase() === want.storagePath.toLowerCase())
    if (!same) await goToPlace(want)
  }).catch(function () {})
}
