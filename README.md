# アバターが暮らす部屋（ドット絵版）

Meta Muse のアバターがドット絵になって暮らす、クォータービューの部屋を Muse のスペースとして作るための素材と仕様です。
家具を自由に置けて、住人は まんぷく・げんき などの ゲージに合わせて自分で暮らします。

- 住人は1人だけ。ユーザーの Muse アバターに合わせて、Muse がドット絵を描きます（決まりは `assets/character_guide.png` と MUSE.md の「1. 住人」）
- 画面の見本では、住人の例としてマヌルネコを使っています
- 部屋ごとに部屋IDを持ち、住人の絵・名前・なつき度・家具の配置をそのIDで保存します。アバターが変わったら、絵だけ描きなおせます

![画面の一覧](design/all_screens.png)

## Muse でスペースを作る

Muse にこのリポジトリを渡して、次のように頼みます。

```
GitHubの https://github.com/yk-mura/muse-room を読んで、MUSE.md に書いてあるとおりにスペースを作ってください。
部屋と家具の画像は assets/ フォルダのものをそのまま使い、住人は私のアバターに合わせて描いてください。
```

Muse がアバターの見た目を知らないときは、アバターの画像か見た目の説明をたずねてきます。

新しい版が公開されると、スペースが自分で気づきます。画像やメニューだけの更新はそのまま取り込まれます。動きが変わる更新のときは「新しいバージョンがあります」と出るので、Muse に次のように頼みます。

```
スペースを最新にして
```

- 仕様はすべて [MUSE.md](MUSE.md) に書いてあります。直したいときは MUSE.md を書きかえて、もう一度 Muse に渡します
- Muse がリポジトリを読めないときは、MUSE.md の中身を貼りつけて、`design/screens/` の画像と `assets/` の画像を添付してください

## フォルダ

| 場所 | 中身 |
|---|---|
| `MUSE.md` | Muse への指示書（仕様のすべて） |
| `design/screens/` | 画面8まいの画像（01〜06・01b そと・02b へや タブ） |
| `design/assets_sheet.png` | 素材の一覧 |
| `assets/` | ゲームで使う画像（PNG / SVG）と `manifest.json` |
| `data/` | 最初の家具の配置、住人キャラの設定の見本、保存データの見本、コマンドとゲージ |
| `reference/` | MUSE.md どおりに作った、動く見本（Muse が動きを確かめるため。MUSE.md「0-1」） |
| `fonts/` | DotGothic16（SIL Open Font License、`fonts/OFL.txt`） |
| `LICENSE` | ライセンス |

SVG は Figma にドラッグすると、編集できる図形として取り込めます。

## ライセンス

- プログラム（`reference/`）：MIT License
- 素材と文書（`assets/`・`design/`・`data/`・`MUSE.md`）：CC BY 4.0。使うときは「muse-room by yk-mura（CC BY 4.0）」と表示してください
- フォント（DotGothic16）：SIL Open Font License 1.1

くわしくは [LICENSE](LICENSE) を見てください。
