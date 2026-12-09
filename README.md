# アバターが暮らす部屋（ドット絵版）

Meta Muse のアバターがドット絵になって暮らす、クォータービューの部屋を Muse のスペースとして作るための素材と仕様です。
家具を自由に置けて、住人はおなか・ねむけなどのゲージに合わせて自分で暮らします。

- 住人は1人だけ。ユーザーの Muse アバターに合わせて、Muse がドット絵を描きます（決まりは `assets/character_guide.png` と MUSE.md の「1. 住人」）
- 画面の見本では、住人の例としてマヌルネコを使っています
- 部屋ごとに部屋IDを持ち、住人の絵・名前・なつき度・家具の配置をそのIDで保存します。アバターが変わったら、絵だけ描きなおせます

![5つの画面](design/all_screens.png)

## Muse でスペースを作る

Muse にこのリポジトリを渡して、次のように頼みます。

```
GitHubの https://github.com/yk-mura/muse-room を読んで、MUSE.md に書いてあるとおりにスペースを作ってください。
部屋と家具の画像は assets/ フォルダのものをそのまま使い、住人は私のアバターに合わせて描いてください。
```

Muse がアバターの見た目を知らないときは、アバターの画像か見た目の説明をたずねてきます。

- 仕様はすべて [MUSE.md](MUSE.md) に書いてあります。直したいときは MUSE.md を書きかえて、もう一度 Muse に渡します
- Muse がリポジトリを読めないときは、MUSE.md の中身を貼りつけて、`design/screens/` の画像と `assets/` の画像を添付してください
- 画像をURLで読ませるときは、リポジトリを公開（Public）にしておく必要があります

## フォルダ

| 場所 | 中身 |
|---|---|
| `MUSE.md` | Muse への指示書（仕様のすべて） |
| `design/screens/` | 画面5枚（PNG と、元になった HTML） |
| `design/assets_sheet.png` | 素材の一覧 |
| `assets/` | ゲームで使う画像（PNG / SVG）と `manifest.json` |
| `data/` | 最初の家具の配置、住人キャラの設定の見本、保存データの見本 |
| `fonts/` | DotGothic16（SIL Open Font License、`fonts/OFL.txt`） |
| `LICENSE` | ライセンス |
| `tools/` | 素材と画面を作り直すスクリプト |

## 作り直す

素材の色や形は `tools/assets.js`、画面は `tools/screens.js` で決めています。書きかえたら次で全部作り直せます（Node.js と Playwright が必要）。MUSE.md の素材一覧の表も自動で作り直されます。

```
npm install
npx playwright install chromium
npm run build
```

SVG は Figma にドラッグすると、編集できる図形として取り込めます。

## ライセンス

- プログラム（`tools/`）：MIT License
- 素材と文書（`assets/`・`design/`・`data/`・`MUSE.md`）：CC BY 4.0。使うときは「muse-room by yk-mura（CC BY 4.0）」と表示してください
- フォント（DotGothic16）：SIL Open Font License 1.1

くわしくは [LICENSE](LICENSE) を見てください。
