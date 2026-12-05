# ZERAPHIA STORY RPG（全章共通）

## フォルダ構成

```
rpg/
  index.html        起動ページ（?ch=章番号 で開く）… ふだんは触らない
  rpg.js            エンジン（全章共通）… ふだんは触らない
  style.css         見た目（全章共通）
  objects.js        マップ部品の定義（全章で共有）※ tools/build_objects.py で自動生成
  chapters/
    ch10.js         ← 章ごとのデータはここだけ
    _template.js    新しい章のひな形
  images/           画像（全章で共有）
```

**新しい章を作る時に編集するのは `chapters/chNN.js` だけです。**

## 新しい章の作り方

1. `chapters/_template.js` をコピーして `chapters/ch01.js` のような名前にする（番号は2桁）
2. `chapter`・`title`・`quests`・`maps` を書く
3. 確認：`rpg/index.html?ch=1&debug=1` で開く（Webサーバー推奨：`python -m http.server 8000`）
4. 本編で開けるようにする：`js/ch10_rpg_bridge.js` の `RPG_CHAPTERS` に番号を足す
   （例：`[1, 10]`）。STORYの章ボタンが自動でRPGを開くようになります
5. 公開するときは `js/ch10_rpg_bridge.js` の `RPG_BUILD` を上げる（RPG内のファイル全部のキャッシュ対策）

## 章データの項目

| 項目 | 必須 | 内容 |
|---|---|---|
| `chapter` | ○ | 章番号 |
| `title` | ○ | 章タイトル（ヘッダー・会話画面・編成画面に出る） |
| `startMap` |  | 最初のマップ名（省略時は maps の最初） |
| `respawn` |  | 全滅時に戻る場所 `{ map, from, message }`。from = どのマップへの門の前か |
| `scene` |  | 会話の背景（本編 images/ 内）。マップごとに `scene` で上書き可 |
| `player` |  | 歩く主人公の画像名（既定 `chara_01` → `images/chara_01_down_walk1.webp` など） |
| `theme` |  | 床・地平線・遠景の画像 `{ floor, horizon, castle }`。マップごとに `theme` で上書き可 |
| `portraits` |  | 単体起動で会話を確認する時の立ち絵 `{ 'エリ': 'images/chara_01_cut.webp' }` |
| `storyLabel` |  | イベントの章：ヘッダーを「EVENT／SPECIAL EVENT」に、会話の見出しを「SPECIAL EVENT ＋タイトル／場所」に（「CHAPTER 91」と出さない） |
| `headerTitle` |  | ヘッダーに出す短い名前（長い副題つきのタイトルが「戻る」に重なる時） |
| `eventStart` |  | イベントの1日目（日本時間の日付 `'2026-12-16'`）。条件 `day` で使う |
| `items` |  | 持ち物の名前と説明 `{ vial: { name:'硝子の小瓶', desc:'…', icon:'images/…' } }` |
| `saveKey` / `editKey` |  | セーブ名（省略時は `zeraphia_ch01_rpg_v1` のように自動）。CH10は旧セーブ引継ぎのため指定済み |
| `quests` | ○ | 目的（上から順に進む） |
| `maps` | ○ | マップ |

### quests（目的）

- `{ type:'talk', npc:'zig', map:'庭園', text:'ジグに話しかける' }` … そのキャラと話したら次へ
- `{ type:'gate', to:'回廊', map:'庭園', text:'光の門へ行く' }` … その門をくぐったら次へ（それまで門は閉じている）
- `{ type:'flag', flag:'met_dragon', text:'…' }` … そのフラグが立ったら次へ
- `{ type:'item', item:'vial', text:'…' }` … その持ち物を手に入れたら次へ
- `{ type:'event', event:'opening', text:'…' }` … そのイベントが終わったら次へ
- `{ type:'battle', stage:'shooting_ch01_01', text:'…' }` … イベントのその戦闘に勝ったら次へ
- `{ type:'end', text:'…' }` … 最後

`id:'q_vial'` を付けると、条件（`quest:'q_vial'`）で番号の代わりに使えます。
目的地の目印：`npc:'aura'`（そのキャラの頭上に★）／`at:[20,55]`（そのマスに★）／`event:'opening'`（そのイベントの場所に★）。
別のマップが目的地なら `map:'回廊'` を書くと、そのマップへの門を指します。

### maps（マップ1つ分）

- `place`：画面に出るエリア名
- `size`・`horizonY`・`walk`・`start`：広さ・地平線の高さ・歩ける範囲・開始位置
- `castle`：遠景 `{ x, w }`（`img` で画像も変えられる）
- `tint`：色味をかける（例：`'rgba(110,122,170,.13)'`）
- `encounter`：ランダム戦闘（`stage` は本編 shooting_stages.js の RPG_ENCOUNTER_DEFS）
- `npcs`：キャラ（立ち絵1枚 `sprite` だけでOK）と会話 `talk`（詳しくは下の「キャラ」）
- `events`：イベント（詳しくは下の「イベント」）
- `objects`：部品の配置（`gate:'行き先'` で門になる）
- `blocks` / `opens`：通れないマス・通れるマスの手直し

## キャラ（npcs）

```js
{ id:'aura', name:'アウラ', x:1325, y:2375, sprite:'images/chara_03_down_idle.webp',
  dir:'left',                 // 最初の向き（down / up / left / right）
  when:{ flag:'met_aura' },   // この条件の時だけマップに出てくる
  hidden:true,                // 最初は隠しておく（イベントの show で出す）
  turn:false,                 // 話しかけてもこちらを向かない
  talk:[ { speaker:'アウラ', text:'…' } ],
  do:[ { flag:'talked_aura' } ],            // 話し終わった後に実行するアクション
  talks:[                                   // 条件で会話を変える（上から順に、最初に合ったもの）
    { when:{ item:'vial' }, talk:[ … ], do:[ … ] },
    { talk:[ … ] },                         // どれにも合わない時
  ] }
```

**向き・歩きの画像**：`sprite` が `images/chara_03_down_idle.webp` なら、
`images/chara_03_<down|up|left|right>_<idle|walk1|walk2>.webp` を自動で探して使います。
足りない画像は代わりを使うので、正面1枚だけでも動きます（右向き→左向きを反転、歩き→立ち＋上下に揺れる、向き→正面）。

## イベント（events）

マップの `events` に書きます。位置はマス（1マス=50px。配置エディタでマス目が見えます）。

```js
events: [
  { id:'opening', trigger:'auto', do:[ … ] },                    // マップに入ったら自動で1回
  { id:'vial', at:[19,55], size:[3,1], when:{ flag:'woke' }, do:[ … ] },   // そこを踏んだら1回
  { id:'shine', trigger:'action', at:[20,58], do:[ … ] },         // 調べたら（何度でも。きらめきが出る）
]
```

- `trigger`：`step`（踏む・既定）／`auto`（マップに入った時・イベントが終わった時に条件を見て自動）／`action`（調べる）
- `when`：条件（下）。満たす時だけ起きる
- `once`：一度きりか。step と auto は最初から一度きり、action は何度でも。`once:false` / `once:true` で変更
- `mark:false`：調べる場所のきらめきを出さない
- 配置エディタ（`?debug=1`）では、イベントの範囲が色付きで表示されます（橙＝step、緑＝action、紫＝auto）

### アクション（do の中に上から順に書く）

| 書き方 | 内容 |
|---|---|
| `{ talk:[ {speaker:'ジグ', text:'…'} ] }` | 会話（本編のノベル画面） |
| `{ battle:'shooting_ch01_01', name:'レムナント' }` | 戦闘。勝つと続き、負け・逃げはそこで中断（イベントは終わっていない扱いなので、もう一度踏むとやり直し）。`lose:'respawn'` で全滅時に復活地点へ。`party:false` で編成画面を出さない |
| `{ give:'vial' }` / `{ take:'vial' }` | 持ち物を渡す・取る（`count:2` で個数） |
| `{ flag:'woke' }` / `{ unflag:'woke' }` | フラグを立てる・消す |
| `{ quest:'next' }` / `{ quest:'q_vial' }` | 目的を進める・その目的にする |
| `{ move:'aura', by:[2,0] }` | キャラを歩かせる（`to:[x,y]` で目的のマス、`path:[[2,0],[0,-3]]` で順に。`speed:1.5`、`wait:false` で待たずに次へ） |
| `{ movePlayer:{ by:[0,1] } }` | エリを歩かせる |
| `{ face:'aura', dir:'player' }` | 向きを変える（`dir` は down/up/left/right か、キャラの id・'player'。`face:'player'` でエリ） |
| `{ show:'aura', at:[18,53], dir:'right' }` / `{ hide:'aura' }` | キャラを出す・消す |
| `{ emote:'aura', mark:'!' }` | 頭の上に吹き出し（`!` `?` `…` `♪` など。'player' も可） |
| `{ fade:'out', ms:600 }` / `{ fade:'in' }` | 暗転・明転（`color:'#fff'` で白。イベントが終わると自動で明ける。`hold:true` で暗いまま） |
| `{ shake:600, power:8 }` | 画面を揺らす |
| `{ popup:'…' }` | 画面の上に一言 |
| `{ wait:500 }` | 待つ（ミリ秒） |
| `{ warp:{ map:'回廊', at:[20,40], dir:'up' } }` | 別のマップへ（`from:'庭園'` でその門の前） |
| `{ if:{ item:'vial' }, then:[ … ], else:[ … ] }` | 条件で分ける |
| `{ choose:'どっちへ行く？', options:[ {text:'右', do:[…]}, {text:'左', do:[…], when:{…}} ] }` | 選択肢（build2273）。選んだものの do を実行。「やめる」でイベントを中断（`cancel:false` で出さない） |
| `{ ask:'雪だるまはいくつ？', answer:['3','三','さん'], ok:[…], ng:[…] }` | 答えを入力（build2273）。全角半角・カタカナ/ひらがな・空白の違いは無視。まちがえると ng を実行して中断（もう一度調べると出題し直し。`retry:true` でその場で答え直し）。`note`・`placeholder`・`speaker` も書ける |
| `{ seq:'lamps', push:'red', answer:['red','blue','gold'], ok:[…], ng:[…], step:[…] }` | 順番当て（build2273）。調べるたびに push を記録し、answer の並びと照らす。途中で合えば step、全部そろえば ok、まちがえると最初からで ng |
| `{ abort:true }` | ここでイベントを中断（終わっていない扱い。もう一度調べるとやり直し） |
| `{ gift:'d1_tree' }` | 贈り物（build2273）。本編の `claimZeraphiaRpgGift(章番号, ID)` で報酬を受け取り、パネルで見せる。受け取りに失敗したら中断（やり直せる）。章ごとの受け取り処理はイベントのJS（例 js/xmas_event.js）が `ZERAPHIA_RPG_GIFT_HANDLERS[章番号]` に登録 |

### 条件（when / if）

`{ flag:'a' }`（立っている）／`{ notFlag:'a' }`／`{ item:'vial' }`（持っている）／`{ notItem:'vial' }`／
`{ done:'opening' }`（そのイベントが終わっている）／`{ notDone:'opening' }`／
`{ quest:'q_vial' }`（その目的まで進んでいる）／`{ questBefore:'q_vial' }`（その目的より前）／`{ questIs:'q_vial' }`（ちょうどその目的）。
`{ day:3 }`（イベント3日目から）／`{ dayBefore:3 }`（3日目より前）。日数は章データの `eventStart` が1日目、確認用に `?day=N`。
いくつか並べると「全部満たす時」。`flag:['a','b']` のように配列も可。

イベントで動かしたキャラの位置・向き・表示、フラグ、持ち物、終わったイベントはセーブされます（「最初からやり直す」で消えます）。

## マップの配置エディタ

`?debug=1` を付けて開く（または G キー）。
部品をドラッグで移動 / 1〜4キーで追加 / F で反転 / Delete で削除 / 空きマスをタップで通行切替 / N ですり抜け。
「配置をコピー」→ その章のファイルの該当マップに貼り付け。

## 画像を足す

- 新しい地域の床・遠景：`images/` に置き、章かマップの `theme` で指定
- 新しい部品：背景透過の画像を用意して `tools/build_objects.py` の SPECS に1行足して実行
- NPC：512×512・足元 y=480 の立ち絵1枚（`images/chara_XX_down_idle.webp`）。歩かせるなら同じ名前で向き・歩きを足す（tools の sprite_tool.py sheet で歩行シートから作れる）
- ヘッダー：`images/ui2_header_base.webp`（文字なし）。章番号・タイトルは自動で書かれる

## 本編とのつなぎ（js/ch10_rpg_bridge.js）

RPG側から呼ぶ関数：`playZeraphiaRPGNovel`（会話）・`startZeraphiaRPGEncounter`（戦闘）・
`openZeraphiaRPGParty`（編成）・`closeZeraphiaRPG`（戻る）。旧名 `…Ch10…` も残してあります。
