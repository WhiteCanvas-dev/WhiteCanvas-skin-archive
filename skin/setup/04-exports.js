// ── テンプレートへのエクスポート ────────────────────────────────

return {
  // ユーティリティ
  thumbVersion, formatDate, bookTilt,
  // 名前の表示・省いた名前の全文（T233）
  fileExt, fileBase, displayName, nameTip, onTitleEnter, onTitleLeave,
  // 仮想スクロール
  vs_cols, vs_colW, vs_rowH, vs_startIdx, vs_endIdx, arcSlotH,
  vsItemLeft, vsItemTop, vsTotalH,
  mountShelfGrid,
  // お気に入り
  favoriteItems, favoritesLoading, isFavorite,
  // ★の色・色の絞り込み・並び替え（T233）
  STAR_COLORS, starColor, favoriteColorKey, favoriteStarStyle, starPicker, openStarPicker, closeStarPicker, pickStar,
  favoriteFilter, filterPicker, toggleFilterPicker, setFavoriteFilter,
  SORT_OPTIONS, sortKey, sortDir, setSortKey, toggleSortDir,
  // 閲覧履歴
  historyItems, historyLoading,
  // タブ・検索・表示アイテム
  activeTab, searchOpen, searchQuery, toggleSearch,
  currentTotalCount, currentDisplayItems, onCardOpen,
  // フォルダの閲覧（T233）
  breadcrumbs, onBreadcrumb, enterFolder, openFolderCard, isSearching, currentPlace,
  // 右パネル選択
  selectedItem, selectItem, clearSelection,
  // 右クリックメニュー（T158）
  onItemContextMenu,
}
