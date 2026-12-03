// ── 画面の状態をタブに預ける・戻す（T335。T329 の api.tab） ──────────────
// 「全て / お気に入り / 履歴」のどれを開いているかと、お気に入りの★の色の絞り込みは、このスキンの変数にしか無い。
// 本体のタブに預けておくと、保存したビュー（Saved Views）で開き直したとき・アプリを起動し直したときに返してもらえる。
// 今いる場所（フォルダ）は本体のピル（folder: / library:）で持つので、何もしなくても戻る。
//
// 預ける値: { v: 1, tab: 'all' | 'favorites' | 'history', favoriteFilter: <★の色のキー> | null }
//   v は版の番号。読めない値・知らない版は捨てて、最初の画面（全て・絞り込みなし）を出す
// 預けないもの: 虫眼鏡の検索欄（開き直すと空）・スクロールの位置・並び替え（以前から api.storage に保存している）

const _VIEW_STATE_VERSION = 1
// この口が無い本体（T329 より前）でも、スキンそのものは動かす（預けないだけ）
const _tabApi = api.tab && typeof api.tab.getViewState === 'function' ? api.tab : null
const _VIEW_TABS = ['all', 'favorites', 'history']

function _isStarKey(v) { return STAR_COLORS.some(function (c) { return c.key === v }) }

// 今の画面を表す値。最初の画面（全て・絞り込みなし）なら null（預けた値を消す）
function _currentViewState() {
  if (activeTab.value === 'all' && !favoriteFilter.value) return null
  return { v: _VIEW_STATE_VERSION, tab: activeTab.value, favoriteFilter: favoriteFilter.value || null }
}

// 少し待ってまとめて預ける（預けるたびに本体はタブを保存する）
let _saveViewStateTimer = null
function _saveViewState() {
  if (!_tabApi) return
  if (_saveViewStateTimer) clearTimeout(_saveViewStateTimer)
  _saveViewStateTimer = setTimeout(function () {
    _saveViewStateTimer = null
    _tabApi.setViewState(_currentViewState()).catch(function (e) { console.warn('[skin-archive] 画面の状態を預けられませんでした:', e) })
  }, 300)
}

;(async function () {
  let saved = null
  if (_tabApi) {
    try { saved = await _tabApi.getViewState() } catch (_) { saved = null }
  }
  if (!saved || typeof saved !== 'object' || saved.v !== _VIEW_STATE_VERSION) saved = null

  // 絞り込みを先に戻してからタブを切り替える（お気に入りを 1 回で正しく並べる）。
  // 待っている間に利用者がタブを押していたら、そちらを残す
  if (saved && activeTab.value === 'all') {
    if (_isStarKey(saved.favoriteFilter)) favoriteFilter.value = saved.favoriteFilter
    if (_VIEW_TABS.indexOf(saved.tab) >= 0 && saved.tab !== 'all') activeTab.value = saved.tab
  }

  // 戻し終えてから見張る（戻している途中の値を預け直さない）。読めなかった値は、ここで今の画面に置き換える
  watch([activeTab, favoriteFilter], _saveViewState)
  if (saved && JSON.stringify(saved) !== JSON.stringify(_currentViewState())) _saveViewState()
})()
