# macOS対応 実装計画（甲ブラウザ）

対象: koubrowser を macOS で動作・配布可能にする。
前提: electron-builder.yml に mac 設定の骨格（icon.icns / entitlements.mac.plist / extendInfo / build:mac スクリプト）は既に存在。コア依存（NeDB等）は pure JS でネイティブモジュール障害なし。パス処理は path.join で統一済み。

事前調査サマリ（2026-07-09 実施、read-only横断調査による実測）:
- P0: アプリケーションメニュー欠落 / タイトルバー衝突 / 録画権限
- P1: アクセラレータCtrl固定 / 自動更新のmacターゲット・署名 / entitlements不足
- P2: 公証・カテゴリ / 開発スクリプト / フォント / CI

---

## Phase 0: 現状ビルドの実測（実施済み 2026-07-09、Apple Silicon / macOS, `npm run dev`）

まず「今どこまで動くか」を実測してから直す。推測で直さない。

- [x] `npm install` — arm64 native rebuild 成功（NeDB含め問題なし）
- [x] `npm run dev` 起動確認（`build:mac --dir` のパッケージ起動確認は未実施 — Phase 3-1着手前に要実施）
- [x] 実機確認した症状（computer-use でスクリーンショット・DevTools Console 実測、evidence は下記各Phaseに反映）:

**実測で確定した事実（想定と異なった点を含む）:**

1. **起動直後クラッシュ（新規発見・修正済み）**: `openAssistWindow`/option window の `BrowserWindow` コンストラクタで `icon: resources/app.ico` を渡しており、mac の `nativeImage` が `.ico` をデコードできず `TypeError: conversion failure` で `UnhandledPromiseRejectionWarning` が発生 — assist/option ウィンドウが生成不能だった。**`resources/app.png`（build/icon.pngを複製）を追加し、`kcbrowser.ts` の該当2箇所（旧590行/678行付近）を `.ico`→`.png` に変更して修正済み。** win/linux は同じPNGを使う分岐なしの変更（BrowserWindow.iconはPNGでも問題なく動作するため実害なし）。
2. **アプリケーションメニュー**: 事前調査の想定（P0・完全欠落）は**部分的に誤り**。`Menu.setApplicationMenu()` は未使用だが、**Electronが自動生成するデフォルトメニュー**（About/Hide/Quit=Cmd+Q、Edit=Cmd+X/C/V/Z等）が有効に機能することを実機確認。Cut/Copy/Paste/Undo/Redoは動く。欠けているのはアプリ独自コマンド（リロード等）のメニュー化のみ → **重大度をP0からP1に格下げ**。ただしメニュータイトルが "Electron"/"koubrowser"（英字・小文字）のままで「甲ブラウザ」になっていない点は別途P2。
3. **カスタムタイトルバー**: 信号機ボタン（左上）とカスタムタイトルバーの緑背景・テキストが直接重なっており、余白が無く窮屈な見た目を実機スクリーンショットで確認（zoom画像で確認済み）。右側には独自の最小化/閉じるボタンも並存（機能上の問題はないが見た目が二重）。→ P1で対応方針を決定。
4. **スクリーンショット機能**: `webview.capturePage()` は権限ダイアログなしで正常動作し、`~/Library/Application Support/koubrowser/koubrowser/capture/*.png` に保存されることを実機確認 — 想定通り問題なし。
5. **ミュート機能**: アイコントグルで正常動作を確認 — 問題なし。
6. **録画機能**: `recorder.ts` の `getUserMedia` が **`NotAllowedError: Permission denied by system`** で即失敗することをDevTools Consoleで実機確認（`recorder.ts:108`）。かつ システム設定 → プライバシーとセキュリティ → 画面収録とシステムオーディオ録音 の一覧に **Electron自体が登録されていない**（権限要求すら発火していない）。dev実行（未署名・未パッケージのElectronバイナリ直接起動）特有の制限か、パッケージ版でも同様かは未確認。→ **Phase 2-1で最優先確認（P0のまま維持、実測により確信度が上がった）**。
7. **フォント**: DevTools ElementsパネルでComputed styleを確認 — `font-family: "ＭＳ Ｐゴシック", "Avenir", Helvetica, Arial, sans-serif` のフォールバックは機能しており、致命的崩れはなし（Avenirへフォールバック）→ P2のまま、日本語がAvenirにはフォールバックしないため和文フォント欠落の見た目は別途確認要。

**完了条件**: 達成。症状一覧が実測ベースで揃った（「動くはず」表現なし、全項目実機確認済みまたは次フェーズの確認項目として明記）。

## Phase 1: P0/P1 — 起動と基本UI（メニュー・タイトルバー）

### 0. アイコン .ico クラッシュ（P0・修正済み）
- [x] `resources/app.png` を追加し、`src/main/kcbrowser.ts` の assist_window/option_window の `icon:` パスを `.ico`→`.png` に変更（実機で `UnhandledPromiseRejectionWarning` 解消を確認済み）

### 1-1. アプリケーションメニュー（P1に格下げ、実測で基本動作は確認済み）
- 現状 `src/main/kcbrowser.ts:932-933` の `window.setMenu()` は mac では no-op。`Menu.setApplicationMenu()` は未使用だが、**実機確認の結果Electronの自動デフォルトメニューでQuit/Hide/Edit系(Cut/Copy/Paste/Undo/Redo)は機能済み**。残作業はアプリ独自コマンドの統合と名称修正のみ。
- [ ] darwin 時は `Menu.setApplicationMenu()` で自前メニューを構築（デフォルトメニューを置き換えて独自コマンドを追加）
- [ ] mac 標準構成を維持: アプリメニュー（About/Quit=Cmd+Q）、Edit（`role: 'editMenu'`）、Window（`role: 'windowMenu'`）
- [ ] 既存 `buildCustomMenu()`（kcbrowser.ts:851-926）の項目（リロード・戻る/進む等）を mac メニューに統合
- [ ] メニュータイトルが "Electron"/"koubrowser" のままなので、`app.setName('甲ブラウザ')` 等でパッケージ名を反映（未パッケージ状態だとElectronデフォルト名になる点も確認要 — パッケージ版で再確認）
- [ ] win/linux の既存挙動を変えないこと（`process.platform` 分岐、既存パスは無変更）

### 1-2. カスタムタイトルバーと信号機ボタン（実機確認済み: 重なりあり）
- 現状 `kcbrowser.ts:409-433` は `titleBarStyle: 'hidden'` + `frame: false` + 自前 TitleBar.vue。**実機スクリーンショットで信号機ボタンとカスタムタイトルバー背景（緑帯）が余白なく密着していることを確認。右側の独自最小化/閉じるボタンとの二重表示も確認。**
- [ ] `trafficLightPosition` を設定し信号機に適切な余白を確保（TitleBar.vue 側でmac用に左側パディングを追加）
- [ ] mac では右側の独自最小化/閉じるボタン（TitleBar.vue）を非表示にするか検討（信号機と重複する機能のため）
- [ ] assist_window / option_window（kcbrowser.ts:591-611, 688-710）も同様に確認
- [ ] mac でウィンドウ移動（ドラッグ領域 `-webkit-app-region: drag`）が機能するか確認

### 1-3. アクセラレータ
- [ ] `kcbrowser.ts:874-918` の `Ctrl+...` を `CmdOrCtrl+...` に置換（`Alt+Left/Right` は mac では `Cmd+[/]` 相当も検討）
- [ ] renderer 側のキーハンドリング（keydown で ctrlKey 前提の箇所）の有無を確認し、あれば metaKey 対応

**完了条件**: mac 実機で、メニューバーから終了・コピペ・リロードが操作でき、タイトルバーの見た目崩れがないことをスクリーンショットで確認。win ビルドの挙動が無変更であること（diff レビュー）。

### Phase 1 実施結果（2026-07-09、実機確認済み）

- [x] `Menu.setApplicationMenu()` を darwin 時のみ適用（`buildMacApplicationMenu()` を追加、`goBackForward` を共通化）。win/linux の `buildCustomMenu`/`setCustomMenu` は無変更。実機でメニューバーが日本語表示（編集/表示/ウインドウ）になり、Cut/Copy/Paste/Undo/Redo/リロード/戻る・進む/開発者ツールが動作することを確認。
- [x] `trafficLightPosition: {x:12, y:10}` 追加、`.titlebar.is-mac { padding-left: 76px }` で信号機ボタンとの重なりを解消。mac では独自の最小化/閉じるボタンを `v-if="!isMac"` で非表示化（`Env.isMac` を追加）。実機で信号機・アプリ独自ボタン列とも正常に動作することを確認。

**Phase 1 実装中に発見・修正した追加バグ（2件、いずれも実機起動でのみ顕在化）**:

1. **assist window 生成クラッシュ（Y座標が非整数）** — `openAssistWindow` 内の表示位置計算 `bounds.y + (bounds.height - X) / 2` が割り切れない場合に非整数（例: `63.5`）になり、macOS の `BrowserWindow` 生成で `TypeError: conversion failure`（Windowsでは黙って丸められ顕在化しなかった）。`src/main/kcbrowser.ts` の3箇所（389, 540, 556付近）に `Math.floor()` を追加して解消。
2. **mac dock再アクティベート時の二重初期化クラッシュ** — 全ウインドウを閉じてもmacではアプリが常駐する仕様のところ、`app.on('activate')` が `BrowserWindow.getAllWindows().length === 0` のみで判定し `createWindow()`（`new KcApp()`）を再実行していたため、`ipcMain.handle()` の二重登録で `Error: Attempted to register a second handler for 'renderer_ready'` がクラッシュ。さらにその副作用で `before-quit` 時の `saveAppState` も未初期化の `main_window` を参照してクラッシュ。`src/main/index.ts` の `activate` ハンドラに `getKcApp() === undefined` 条件を追加して二重生成を防止（**既知の制限**: 全ウインドウを閉じた後にDockアイコンをクリックしても現状は何も起きない — 既存状態からウインドウを再生成する仕組みは未実装。フルの「閉じた後にDockクリックで再オープン」対応は別タスクとして今後検討）。

### 統合レイアウト（assistInGame）の実機検証（2026-07-09）

ユーザーから「ゲーム画面とアシストパネルが1ウインドウに統合された見た目にしたい」という目標が示されたため検証。`gameSetting.assistInGame` は `screen.getAllDisplays()` の論理解像度が `Const.InGameAssistDisplayRequirementWidth/Height`（1800×960）を満たすかで自動判定される。検証機のデフォルトスケールは論理 1728×1117 で**わずかに幅要件を下回り**、常に別ウインドウ（assistRestricted）モードになっていた。

- [x] ディスプレイのスケール設定を一時的に「スペースを拡大」（論理 2056×1329）に変更し要件を満たすことを確認、dev再起動で `assistInGame=true` に切り替わることを実機確認
- [x] ゲーム画面とアシストパネル（艦隊編成/マップ/ドロップ履歴等）が1つのウインドウ内に横並び表示されることを確認 — ユーザー提示の目標画像と同等のレイアウトを実現
- [x] 検証後、ディスプレイ設定は「デフォルト」に戻した

**追加要望: デフォルト解像度（論理1728×1117、要件よりわずかに小さい）でも統合レイアウトを画面いっぱいに表示したい**

- [x] `AppStuff.calcAssistInGameZoomFactor(workAreaWidth, workAreaHeight)` を追加。1800×960ベースサイズを維持したまま作業領域に収まる最大倍率（1.0未満の縮小も許可）を算出。
- [x] `isAssistRestricted()` の判定を「1800×960以上か」から「`Const.InGameAssistMinScale`(0.75)以上の倍率で表示できるか」に変更。デフォルト解像度(1728×1117, 倍率0.96)でも統合レイアウトが有効になることを確認。
- [x] `calcMainWindowSize(isAssistInGame)` を `gameSetting.zoom_factor` で乗算するよう変更。起動時（KcApp コンストラクタ）とモード切替時（`onChannelShowAssist`）の両方で倍率を都度再計算。
- [x] ウインドウ全体（アシストパネル含む）を `mainWindow.webContents.setZoomFactor()` でスケール。ゲームwebview側は既存の `gameSetting.zoom_factor` 同期の仕組みでそのまま追従。
- [x] **実装中に発見・修正したバグ**: `onResize()` ハンドラが `gameSetting.isAssistInGame` を判定せず、統合レイアウト起動直後にもゲームのみモード用の計算で `zoom_factor` を上書きしていた（見た目上ウインドウが小さく見える不具合の原因の一つ）。`isAssistInGame` 時は早期returnするよう修正。
- [x] デフォルト解像度(1728×1117)・拡大解像度(2056×1329)の両方で実機確認済み。画面幅いっぱいに統合レイアウトが表示される。
- [ ] **重要: この変更はプラットフォーム分岐なし（共通コード）のため、Windows版にも同じ挙動（1800×960未満でも0.75倍率以上なら統合レイアウト＋縮小表示）が適用される。** mac対応のつもりで着手したが、実質的にWindows側の挙動も変更している。意図しない場合は `Env.isMac` 等でガードする必要あり — 要ユーザー判断。
- [ ] 録画時のキャプチャ解像度（`capture_assist_width/height` = 1800×960固定）はこの拡大縮小に追従させていない（意図的、要件通りの固定解像度で録画する設計を維持）。ズーム後の見た目と録画解像度が一致しない点は注意。

## Phase 2: P1 — 主要機能（録画・自動更新・権限）

### 2-1. 録画（画面収録権限）— 実機確認で `NotAllowedError` を確認済み、最優先
- `src/renderer/src/stuff/recorder.ts:14-30,101` の `chromeMediaSource: 'desktop'` を実機（dev起動）で操作し、**`getUserMedia` が `NotAllowedError: Permission denied by system` で即失敗**することをDevTools Consoleで確認済み（`recorder.ts:108`）。システム設定のプライバシー一覧にElectron自体が登録されておらず、権限要求すら発火していない。
- [ ] **まず `npm run build:mac -- --dir` で署名なしパッケージ版を作り、同じ操作で症状が変わるか確認**（dev実行特有の制限の可能性があるため、パッケージ版での再現確認が先決）
- [ ] `systemPreferences.getMediaAccessStatus('screen')` で状態確認し、未許可時にユーザーへ案内（システム設定 > プライバシーとセキュリティ > 画面収録 への誘導UI）を表示
- [ ] パッケージ版でも権限が取得できない場合、コード署名の有無が影響しているか検証（未署名バイナリはmacOSがTCC登録自体を拒否するケースがある）
- [ ] 録画→保存→再生まで実機で1回通す

### 2-1a. パッケージ版（`--dir`）が起動直後にクラッシュする問題（**2026-07-10 解決済み**）

> **解決（2026-07-10 実測確認済み）**: 根本原因は **`productName: 甲ブラウザ` のUnicode正規化（NFC/NFD）不一致**。electron-builderはymlのNFC文字列をそのまま `CFBundleName` に書くが、ディスク上のヘルパーアプリ名（`甲ブラウザ Helper.app` 等）はNFDになり、macOS 26.xのElectron起動パスでの厳密パス比較が失敗してログ初期化前にCHECK失敗（brk 0 / SIGTRAP）していた。
> **修正**: 当初は `productName` をNFDバイト列で記述して回避したが、エディタの再正規化で再発するリスクがあるため、最終的に **`productName: KouBrowser`（ASCII化）＋ `mac.extendInfo.CFBundleDisplayName: 甲ブラウザ`（表示名維持）** に変更（同日）。`.app` 名は `KouBrowser.app` になる。Windows側は `nsis.shortcutName`/`uninstallDisplayName` を「甲ブラウザ」リテラルに固定して既存挙動を保全。userDataパスは `app.name`（package.jsonの `name: koubrowser`）由来で `productName` 非依存のため影響なし（実測確認済み）。修正後のパッケージ版は起動・15秒生存・JS実行到達を実測確認。
> **副次修正**: `mac.extendInfo` が従来リスト形式で記述されており、**Info.plistの `"0"` キーに入って一切反映されていなかった**（存在していたカメラ等の使用目的文はelectron-builderのデフォルト値）ことが判明。マッピング形式に修正し、カスタム文言が反映されることを実測確認。
> **切り分け根拠**: 最小構成hello-worldアプリ（同一Electron 39.8.10 + electron-builder 26系）は正常→環境要因ではなくプロジェクト固有。`productName: 甲ブラウザ` 追加のみでクラッシュ再現。`CFBundleName` をNFDに書き換えると解消（全実測マトリクスは当時のbisect-results.md参照）。上流issue #51351/#49522は「macOS 26+非ASCII名」の同根の可能性が高い。
> **再発防止**: エディタ/フォーマッタがymlをNFCに再正規化すると再発する。`sed -n '5p' electron-builder.yml | xxd` で `e38395 e38299`（濁点分解形）を確認できる。より堅牢な代替は `productName` をASCII化（.app名が変わるためユーザー判断事項、CFBundleDisplayNameのみ日本語は無害と実証済み）。

以下は解決前の記録（経緯として保持）:

`npm run build:mac -- --dir` でビルドした `.app`（`dist/mac-arm64/甲ブラウザ.app`）が **起動直後に `EXC_BREAKPOINT (SIGTRAP)` でクラッシュし、JS実行前のV8/Electron初期化中に落ちる**ことを実機確認（2026-07-09）。`npm run dev` は問題なく動作する — パッケージ版のみで再現。

**実施した切り分け（すべて実施済み、いずれも症状変わらず）:**
- [x] 実際の Apple Development 証明書での署名（自動検出） → クラッシュ
- [x] ad-hoc署名（`CSC_IDENTITY_AUTO_DISCOVERY=false`） → クラッシュ（dyld Team ID不一致で別エラーになった回もあったが、`dist`を完全クリーンして解消後も同じV8クラッシュに帰着）
- [x] `com.apple.security.cs.disable-library-validation` / `get-task-allow` 追加（ローカル検証用の一時entitlements、リポジトリの`build/entitlements.mac.plist`は無変更） → クラッシュ
- [x] `hardenedRuntime: false`（Hardened Runtime完全無効化） → クラッシュ
- [x] `identity: null`（署名スキップ、OSによる自動ad-hoc linker-signed、hardened runtimeフラグなし） → クラッシュ
- [x] `lldb` でスタックトレース取得 → `CrBrowserMain`スレッドが`brk #0`（V8のCHECK/FATALトラップ）で停止。dyld起動直後に近い、JS実行前の極めて早い段階
- [x] `node_modules/electron`のバイナリを直接 `electron .` で起動（`app.isPackaged=false`扱い） → **正常起動**。実行ファイル名が"Electron"のままか"甲ブラウザ"にリネームされているかで再現性が変わる

**Web調査で判明した既知の上流バグ（2026-07-09時点で未解決）**:
- [electron/electron#51351](https://github.com/electron/electron/issues/51351)、[#49522](https://github.com/electron/electron/issues/49522) — **macOS 26.x + Electron（32〜41系で報告あり）で、パッケージ版アプリが起動直後にV8内部（`v8::CpuProfileNode::GetNodeId`等）で`EXC_BREAKPOINT brk 0`を起こす**という複数開発者からの報告と一致（本機は macOS 26.5.1）。Electron側は「electron-builderではなくElectron Forgeで再現するか」を確認中で、明確な修正はまだ出ていない。
- 一部の報告では `mac.identity: null`（ad-hoc署名）で解消したとあるが、**本プロジェクトでは試行済みかつ効果なし** — 本件はMAS(App Sandbox)ビルドではなく通常のdmg/dir配布なので、報告されている「MAS+App Sandbox限定」パターンとも完全には一致しない。プロジェクト固有の別要因（native module、asar化、Info.plistの差異等）が絡んでいる可能性も残る。

**次の一手候補（優先度未確定、ユーザー判断を仰ぐ）**:
- [ ] Electron バージョンを下げて再現するか確認（38未満、または直近の37.x LTS等）
- [ ] Electron Forge で最小構成のビルドを試し、electron-builder固有の問題か切り分ける
- [ ] `@electron/symbolicate-mac` で正式にシンボリケートしたクラッシュログを取得し、Electron issueへの追加情報として使えるか検討
- [ ] macOS の別バージョン（26未満）実機・VMがあれば再現するか確認
- [ ] 当面は `npm run dev` での検証を正とし、パッケージ版クラッシュはブロッカーとして保留（録画権限の実機検証はパッケージ版必須のため、Phase 2-1本体はこの問題が解決するまで着手不可）

**完了条件**: 未達成。原因はmacOS 26.x環境でのElectron本体側の既知不具合の可能性が高いと判明したが、確定的な回避策は見つかっていない。

### 2-2. 自動更新
- electron-updater の mac 自動更新は **zip ターゲットと署名が必須**（未署名アプリでは Squirrel.Mac が動かず更新不可）。
- [ ] `electron-builder.yml` の `mac.target` に `dmg` + `zip` を明示
- [ ] ビルドして `latest-mac.yml` が生成されることを確認
- [ ] `scripts/run-http-server-for-update-check.bat` 相当のローカル更新テストを mac で実施（更新確認→ダウンロード→適用）
- [ ] 署名なし運用の間は「mac では自動更新無効・手動DL案内」のフォールバック分岐を検討（方針はユーザー判断）

### 2-3. entitlements
- 現状 `build/entitlements.mac.plist` は JIT 系のみ。
- [ ] Phase 0/2-1 の実測に基づき、必要なら `com.apple.security.device.audio-input` / `com.apple.security.device.camera` 等を追加（不要なら追加しない — 実測なしで盛らない）

**完了条件**: 録画・スクショ・自動更新（またはその代替導線）が mac 実機で動作確認済み。

## Phase 3: P2 — 配布・開発体験

### 3-1. 署名・公証（要ユーザー判断: Apple Developer Program 加入の有無）
- [ ] 方針決定: (a) Developer ID 署名＋notarize で正式配布 / (b) 未署名配布（利用者に「右クリック→開く」等の回避手順を案内）
- [ ] (a) の場合: `notarize: false` を外し、CSC_LINK/APPLE_ID 等の環境変数運用を整備
- [ ] `mac.category`（例: `public.app-category.games` or `utilities`）を追加

### 3-2. 開発スクリプト
- [ ] `run-dev-kb.bat` の mac 版 `run-dev-kb.sh`（または README に `npm run dev` 直接実行を記載）
- [ ] `scripts/run-http-server-for-update-check.bat` の sh 版

### 3-3. 見た目の調整
- [ ] Windows フォント指定の調整: `main.scss:345`（'Meiryo UI'）、`assist.scss:281,282,1989`（'ＭＳ Ｐゴシック'）に `'Hiragino Kaku Gothic ProN'` / `'Hiragino Sans'` をフォールバック追加
- [ ] mac 実機で主要画面の見た目を一巡確認（GUI崩れ対応ループ: スクショ→原因特定→修正→再スクショ）

### 3-4. CI / リリース
- [ ] GitHub Actions に macos ランナーでのビルド検証ワークフロー追加（少なくとも build:mac が通ることの継続確認）
- [ ] リリース成果物の命名確認（`KouBrowser-${version}.dmg` / zip）と `download.koubrowser.app/releases` への配置手順確認

**完了条件**: dmg を新規 mac 環境（または別ユーザーアカウント）で開いてインストール→起動→ゲーム表示まで通ること。

---

## 対応しない（スコープ外として報告のみ）
- NeDB の置き換え（README 記載の既知課題、mac 対応とは独立）
- webview タグの非推奨対応（クロスプラットフォーム共通の技術的負債）
- `iconv-lite` が dependencies 未記載で import されている件（kcbrowser.ts:55、依存健全性の別課題）

## リスク・未確認事項
- `titleBarStyle:'hidden'` 時の実際の見た目は実機確認まで不明（Phase 0 で確定）
- 署名なしでは mac 自動更新は成立しない — 配布方針（3-1）が Phase 2-2 の設計に影響するため、早めにユーザー判断を仰ぐ
- ゲーム側（DMM/艦これ本体）の動作は Chromium 依存のため大きな問題は想定しないが、Widevine 等が絡む場合は別途調査
