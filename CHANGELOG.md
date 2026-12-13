# 更新履歴 / Changelog

[日本語](#日本語) · [English](#english)

---

## 日本語

### v1.2.1（2026-12-13）

- Zenodo と連携し、このリリースから GitHub のリリースごとに Zenodo に保存して DOI を付与するように（全版共通の DOI：10.5281/zenodo.25141695、v1.2.1 の DOI：10.5281/zenodo.25141696。README と CITATION.cff に記載）。引用情報に著者の ORCID を追加。シミュレータの画面・計算・教材の内容は v1.2.0 と同じです。

### v1.2.0（2026-12-08）

画面（UI）の改善です。計算と教材の内容は変えていません。

#### ちらつき・画面の揺れ
- スライダーを動かしても、画像・グラフ・見積もりが動いたり点滅したりしない（画面を作り直さず数値だけ更新、ドラッグ中は描き直しを間引く）。
- シーケンス・課題の切り替え、メニューの開閉、警告の出入りで、画像の位置と大きさが変わらない。読み込み中のレイアウトのずれ（CLS）は PC・ノートPC・スマホで 0。
- 計算に 1 秒以上かかるときだけ画像を少し薄くする（ドラッグ中は薄くしない、戻るときも滑らかに）。

#### PC の作業画面
- 幅 2000px 未満では最初はメニューを隠し、パラメータ・画像・グラフを 1 画面に大きく表示（1920×1080 で画像 約 700px）。☰ または「メニューを出す」でいつでも出せる。
- 作業画面のいちばん上に帯を置き、シーケンス・部位・静磁場をその場で切り替え。課題中は帯を課題のバナーにして、課題名を太字・囲みで表示（課題文は 2 行まで全文）。
- 課題の条件とヒントは画像の下の欄に表示。欄の中でスクロールさせず、入りきらないときは「＋n ▾」、押すと全文を重ねて表示。
- 勉強用で余白があるときは、パラメータ欄の下に「学習のポイント」を表示。
- 見積もりカードのラベルを短くし（正式名はマウスを乗せると表示）、注意がないときは「注意事項なし」。「課題クリア！」の通知は右上に表示。

#### グラフ
- 画像の計算と並行して準備し、画像とほぼ同時（約 0.03 秒後）に表示。届くまでは「グラフを計算中…」。
- 線の右端に組織名（ずらしたときは引き出し線、背景色の縁取り）。広い画面では文字 13px。狭い列では設定を折りたたみ、描画部分を広く。

#### スマホ
- 画像と見積もりの固定欄の高さを一定に（警告やシーケンスで伸び縮みしない）。
- 注意の欄は押すと全文を重ねて表示（欄の外・スクロール・タブ切替で閉じる、キーボード・読み上げにも対応）。

#### アクセシビリティ
- 初回の案内画面のフォーカス管理、パラメータの「?」はクリックで説明、注意の欄の読み上げ（本文すべて）、注意がないときはフォーカスを止めない。

#### リポジトリ
- README のスクリーンショット（日・英・中）を新しい画面に更新。

### v1.1.0（2026-11-27）

最初の公開（v1.0.0）からの主な変更です。

#### 学ぶ・教える
- **課題モード（自動判定）**：学生・基礎・応用・エキスパートの 4 レベル × 7 題＝28 題。条件を満たすと自動でクリア判定。
  - 最初のヒントで「動かすパラメータ」を名前で示し、パラメータ欄に印をつける。
  - 「課題」ボタンは、まだクリアしていない課題から始まる。課題カードでレベルを切り替え、レベルごとのクリア数を表示。
  - 記録（所要時間・ヒント回数・変更回数・原因の解答回数・レベル）を CSV で書き出し。授業や教育研究の評価に使える。
- **アーチファクト対策の課題（⚠、8 題）**：わざと雑音・呼吸のゴースト・並列画像の雑音・折り返し・化学シフト・金属・EPI の歪み・重なったアーチファクトを入れた画像から始め、①原因を選択式で答え、②条件を変えて減らす（画像の背景信号で判定）。
- **目的を優先して最適化**：「撮像時間を短く」「SNRを高く」「分解能を細かく」「コントラスト（CNR）を高く」「SARを下げる」。制約（時間・SNR・SAR・分解能）を守って自動調整し、前後比較を見てから適用・元に戻すができる。
- **リンクで共有**：部位・シーケンス・パラメータ・グラフの設定を URL に入れて共有。

#### 計算
- **精密計算（EPG）**：FSE の刺激エコー（再収束角 <180°、B1 込み）、IR・FSE の定常状態、RF スポイリング、FISP／PSIF、3D FSE の可変再収束角。isochromat 720 個の Bloch 計算との最大誤差 1.53%。
- **Bloch準拠モード**：画素ごとの磁化から k 空間を直接計算。SE・FSE・IR・GRE・bSSFP（複素位相）・EPI（DWI・DTI・BOLD・DSC）・3D・面に垂直な流れ（拍動のゴースト）に対応。WebGPU があれば GPU で計算。
- **修正**：通常の計算で、EPI の磁場ずれによる位置ずれが部分フーリエで小さく出ていた（3.21 → 4.35 画素、理論値 4.50）。

#### 理解を助ける
- **パルスシーケンス図**：60 シーケンスすべて、いまのパラメータに連動。
- **2条件の比較**：「比較用に固定」した画像と、並べる／スライダー／差分で比較。違うパラメータと時間・SNR・SAR の表。
- **メーカー名称**：6 社の名称のうち 118 件を各社の公開資料で確認（シーケンス名 60 種のうち公開資料で確認：Siemens 55・Canon 46・GE 50・Philips 40・Fujifilm 43・United Imaging 40）。Canon の FSE Dixon を WFS DIXON、3D FSE を 3D mVox、Philips の 3D TSE を BrainVIEW などに訂正。

#### 画面
- **PC**：パラメータ・画像・グラフが 1 画面に収まる作業画面（列ごとにスクロール）。課題は作業画面のすぐ上に高さ固定の横長の帯。グラフの組織は選んだものだけ表示。
- **スマホ**：画像は固定サイズで左、要点は右、パラメータは 2 列。「グラフを横に」で画像の右に小さなグラフを出し、見ながら調整。
- サイドバー上部に「勉強用／課題／エキスパート」の切り替え。
- **アクセシビリティ**：グラフの線種、矢印キーでグラフの値を読み上げ、画像・グラフの説明文、フォーカス表示。

#### リポジトリ
- README（日・英・中）を全面的に書き直し、各言語の画面のスクリーンショットを掲載。引用の APA・BibTeX を README に掲載。
- GitHub Actions による試験（3 言語のビルド、全ファントム×全シーケンス、EPG・Bloch準拠モード、最適化、課題、パルスシーケンス図）。
- CITATION.cff・.zenodo.json・CONTRIBUTING.md・Issue／PR のテンプレート・JOSS 投稿用の原稿（草稿）。
- 画面のフッタと README に利益相反の開示。

### v1.0.0（2026-11-05）

最初の公開。
- 仮想ファントム 12 種・シーケンス 58 種（＋拡張例 2）・ほぼ全パラメータ、アーチファクト、コントラストのグラフ、k空間の充填、勉強用（15 シーケンス）。
- Siemens・Canon・GE・Philips・Fujifilm・United Imaging のシーケンス名の対応（確認度つき）。
- 日本語・英語・中国語（簡体字）、配色テーマ 4 種、スマートフォン用の画面、拡張 API。

---

## English

### v1.2.1 (2026-12-13)

- Connected to Zenodo: from this release on, each GitHub release is archived on Zenodo with a DOI (concept DOI for all versions: 10.5281/zenodo.25141695; v1.2.1: 10.5281/zenodo.25141696; listed in the README and CITATION.cff). Added the author's ORCID to the citation metadata. The simulator's interface, calculations and teaching content are the same as in v1.2.0.

### v1.2.0 (2026-12-08)

User-interface improvements. The calculations and teaching content are unchanged.

#### Flicker and layout stability
- Dragging a slider no longer makes the image, chart or estimates jump or flash (values are updated in place, and redraws are throttled while dragging).
- Switching sequences or tasks, opening or closing the menu, and warnings appearing or disappearing no longer change the image position or size. Layout shift while loading (CLS) is 0 on desktop, laptop and phone.
- The image is dimmed slightly only when a calculation takes more than 1 s (never while dragging, and it fades back smoothly).

#### Desktop workspace
- Below 2000 px wide, the menu starts hidden so parameters, image and chart fit on one screen at a larger size (image about 700 px at 1920×1080). Show it any time with ☰ or *Show menu*.
- A bar at the top of the workspace switches sequence, anatomy and field strength in place. During a task the bar becomes a task banner with the task name in bold inside a frame (the task text wraps to two lines and is shown in full).
- Task criteria and hints are shown below the image without an inner scrollbar; if they do not fit, a “+n ▾” button opens the full list as an overlay.
- In Learning mode, the learning points are shown under the parameters when there is room.
- Shorter labels on the estimate cards (full names on hover); “No warnings” when there are none; the “Task solved!” message appears at the top right.

#### Chart
- Prepared in parallel with the image and shown almost at the same time (about 0.03 s later); “Computing graph…” until then.
- Tissue names at the right end of each curve, with leader lines when moved and a background-coloured halo; 13 px text on wide screens; settings fold away in narrow columns to enlarge the plot.

#### Phones
- The fixed panel with the image and estimates keeps a constant height (no growing or shrinking with warnings or sequences).
- Tapping the warnings shows the full text as an overlay (closes on tapping outside, scrolling or switching tabs; works with keyboard and screen readers).

#### Accessibility
- Focus handling in the first-visit chooser, click-to-show help for the “?” icons, full warning text for screen readers, and no focus stop on the warnings when there are none.

#### Repository
- README screenshots (Japanese, English, Chinese) updated to the new interface.

### v1.1.0 (2026-11-27)

Main changes since the first public release (v1.0.0).

#### Learning and teaching
- **Tasks with auto-grading:** 28 tasks in four levels (Student, Basic, Advanced, Expert; seven each), graded automatically.
  - The first hint names the parameters to change and marks them in the parameter panel.
  - The *Task* button starts with the first unsolved task; the task card switches levels and shows progress per level.
  - Records (time, hints, changes, answer attempts, level) can be exported as CSV for teaching or education research.
- **Artifact tasks (⚠, 8):** start from an image with deliberately introduced noise, respiratory ghosts, parallel-imaging noise, aliasing, chemical shift, metal, EPI distortion or several overlapping artifacts; first identify the cause (multiple choice), then change the settings to reduce it (graded from the image background).
- **Optimize for a goal:** shorter scan, higher SNR, finer resolution, higher CNR or lower SAR, respecting time, SNR, SAR and resolution constraints; review before/after, then apply or undo.
- **Share by link:** anatomy, sequence, parameters and chart settings encoded in the URL.

#### Calculation
- **Precise mode (EPG):** FSE stimulated echoes (refocusing < 180°, B1), IR/FSE steady state, RF spoiling, FISP/PSIF, variable-flip 3D FSE. Max. error 1.53% against a 720-isochromat Bloch simulation.
- **Bloch-equivalent mode:** k-space computed directly from per-pixel magnetization for SE, FSE, IR, GRE, bSSFP (complex phase), EPI (DWI, DTI, BOLD, DSC), 3D and through-plane flow (pulsation ghosts); uses WebGPU when available.
- **Fix:** in standard mode the EPI off-resonance shift was wrongly reduced by partial Fourier (3.21 → 4.35 px; theory 4.50).

#### Understanding
- **Pulse sequence diagrams** for all 60 sequences, linked to the current parameters.
- **Compare two conditions:** side by side, slider or difference image, with a table of differences.
- **Vendor names:** 118 names confirmed in vendors' public documents. Corrections include Canon WFS DIXON (FSE Dixon), 3D mVox (3D FSE) and Philips BrainVIEW (3D TSE).

#### Layout
- **Desktop:** parameters, image and chart fit one screen (each column scrolls); tasks appear as a fixed-height bar above the workspace; the chart shows only selected tissues.
- **Phone:** fixed-size image with key figures beside it, two-column parameters, and *Chart beside* to watch a small chart while adjusting.
- Learning / Task / Expert switch at the top of the sidebar.
- **Accessibility:** dashed chart lines, keyboard reading of chart values, text descriptions, visible focus.

#### Repository
- READMEs rewritten in three languages with per-language screenshots; APA and BibTeX citation in the README.
- GitHub Actions tests (three-language builds, all phantoms × sequences, EPG and Bloch-equivalent modes, optimizer, tasks, pulse sequence diagrams).
- CITATION.cff, .zenodo.json, CONTRIBUTING.md, issue/PR templates, JOSS paper draft.
- Conflict-of-interest disclosure in the app footer and README.

### v1.0.0 (2026-11-05)

First public release: 12 virtual phantoms, 58 sequences (+2 extension examples), nearly every parameter, artifacts, contrast charts, k-space filling, learning mode (15 sequences), vendor name mapping for six vendors with confidence levels, Japanese/English/Simplified Chinese, four colour themes, phone layout and an extension API.
