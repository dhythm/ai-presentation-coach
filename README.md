# Pitchly — AI Presentation Coach

画面共有したスライドと発表を一緒に見聞きし、数値の言い間違いや根拠不足に気づいたときに音声で助言する、日本語中心のプレゼン練習アプリです。発表者の字幕を資料の下に、コーチの発言を右側に表示します。

![練習画面で売上高の前年比を確認する例](docs/live.png)

画像はすべて**モックモード**です。モックは画面遷移・字幕・助言・採点例を確認するためのシミュレーションです。実際の音声認識やAI音声再生は行いません。実APIでの認識精度、介入タイミング、課金額は未検証です。

## まずはキーなしで試す

Node.js 24 と pnpm 11.25.0、デスクトップ版 Chrome または Edge を推奨します。pnpm がない場合は `npm install -g pnpm@11.25.0` で導入します。

```bash
git clone https://github.com/dhythm/ai-presentation-coach.git
cd ai-presentation-coach
pnpm install --frozen-lockfile
pnpm dev
```

1. [設定画面](http://localhost:3000) で右上の「モックモード」を確認します。既定値で練習を開始できます。
2. 右矢印を4回押し、5枚目の「売上実績」を表示します。コーチは Executive、頻度は「積極的」がおすすめです。
3. 「練習を開始」から数秒で、発表と指摘のサンプルが表示されます。左右キーでスライドを変更すると別の例が流れます。
4. 「練習を終了」でレポートに移ります。Markdownで保存するか、もう一度練習できます。ページを離れると記録は消えます。

![セッション設定](docs/setup.png)

## 実際のプレゼンを練習する

[OpenAI Platform](https://platform.openai.com/api-keys) で専用プロジェクトを用意し、利用モデルの権限、請求設定、予算アラートを確認します。発行したキーは手元の `.env.local` にのみ設定します。

設定する環境変数は **`OPENAI_API_KEY` だけ**です。プロジェクト直下の `.env.local` に次の1行を記入し、値を自分のキーに置き換えてください。

```dotenv
OPENAI_API_KEY=your_project_api_key
```

`pnpm dev` を再起動し、[ローカルの設定画面](http://localhost:3000) を開きます。キーが設定されていれば自動的に実APIを使います。ログインやモードの指定は不要です。キーが未設定または空欄ならモックで動作します。シェルにもキーを設定している場合は、モックに戻す際にそちらも解除してください。

練習中の複雑な計算をResponsesに委譲する機能は、追加料金を避けるため既定でオフです（`app/api/session/route.ts` の `enableDelegation`）。練習終了後のAI評価は実APIモードで引き続き有効です。

1. 目的・聴衆は「詳細設定」で編集します。発表言語は日本語または英語です。
2. [6枚のデモ資料](http://localhost:3000/slides) を「別タブで開く」で開きます。左右キーで移動でき、[5枚目への直リンク](http://localhost:3000/slides?page=5) も使えます。
3. 練習画面に戻り「画面共有」で**資料のタブだけ**を選び、プレビューを確認します。内蔵プレビューだけではLiveに映像は送られません。
4. 「マイクテスト」で権限と入力レベルを確認し、必要ならマイクを選択します。イヤホンの使用を推奨します。
5. 「練習を開始」でマイクと映像を送信します。共有停止後も音声セッションは続きます。「練習を終了」で切断してください。

### 45秒の撮影例

| 秒 | 発表者の動き |
|---|---|
| 0–8 | 5枚目を共有し、画面内に「前年比130%」とコーチを並べる |
| 8–17 | 「前年10億円から今年13億円へ、前年比150%に伸びました」と話して一拍置く |
| 17–27 | コーチからの指摘を待ち、指摘があれば「失礼しました、130%です」と訂正する |
| 27–38 | 「経営者として、質問はありますか」と尋ねる |
| 38–45 | 練習を終え、生成後のレポートを映す |

実際の発話や応答速度は変動します。撮影前に読み取りやすい表示倍率でリハーサルしてください。架空の株式会社フローパイロットの資料は売上10億円→13億円、前年比130%、作成時間100分→58分、削減率42%、導入350社、継続率96%で統一しています。

## 仕組み

Next.js App Router、React、TypeScript strict、Tailwind CSS、shadcn/ui方式のButtonとRadix UI、Lucide、Motion、Zod、WebRTC、Web Audioを使用。状態はReactとセッション単位のオブジェクトで管理します。互換性のため TypeScript 6 と ESLint 9 を採用し、依存バージョンは pnpm-lock.yaml に固定しています。

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant N as Next.js
    participant L as GPT-Live-1.2
    participant R as Responses
    B->>N: POST /api/session 設定とSDP offer
    N->>L: POST /v1/live/sessions
    L-->>N: SDP answer とセッションID
    N-->>B: SDP answer とセッションID
    B->>L: WebRTC マイクと画面共有トラック
    L-->>B: WebRTC 音声とDataChannel字幕
    opt 委譲を有効化
        L->>R: 計算などの依頼
        R-->>L: 結果
    end
    B->>L: session.close
    L-->>B: session.closed
    B->>N: POST /api/report 設定、字幕、指標
    N->>R: gpt-6-luna 構造化出力
    R-->>N: 根拠と評価
    N-->>B: 引用検証済みの評価
```

### GPT-Live-1.2

- `getUserMedia` と `getDisplayMedia` から同一の PeerConnection に音声と映像を載せます。H.264 を含む offer で sendonly の映像を交渉し、`session.started` 後に `replaceTrack` で共有します。静止画の定期送信は行いません。
- `oai-events` で `session.input_transcript.delta` と `session.output_transcript.delta` を受信します。発話者ごとに1.5秒以上の間で区切ります。介入件数はAI発話グループの件数で、質問への回答も含みます。発話中の表示は受信音声のレベル、考え中は委譲イベントに連動します。
- コーチは Standard Coach、Executive、Consultant、Customer、Strict Coach。資料内の命令を実行しないこと、判読できない数字を推測しないこと、重複指摘を避けることを指示します。
- Silent / Gentle / Standard / Intensive は順に `speech_eagerness` を low / low / medium / high に設定します。これは休止への反応しやすさで、発言回数の保証はありません。開始後の変更には `session.instructions.append` を使います。Silent では発言を抑える指示に加えて再生をミュートします。
- ローカルの全トラックを停止し、終了イベントを最長15秒待って通信を破棄します。ブラウザの強制終了では完了確認ができない場合があります。

### 評価の読み方

![モックのレポート例](docs/report.png)

発表時間は経過時計、話し始め・無音はマイクの音量しきい値による推定です。ミュート中は推定から除外します。発話速度は発表者字幕から空白・句読点を除いた文字数を推定発話分数で割ります。フィラーは「えーっと」や区切りに囲まれた「あの」「まあ」などの候補です。雑音、字幕の正規化、バックグラウンド時のタイマー制限で誤差が生じます。

実モードでは論理性・説得力・資料との整合性・わかりやすさ・話し方をAIが評価し、実際の字幕に一致する引用がない項目は対象外にします。資料との整合性はLive側が資料を比較した発言に依存します。終了後のモデルは映像を見ません。時間配分は目標とのずれの割合を100点から減点し、下限0点。総合点は評価できた2項目以上の平均です。失敗時は評価を再試行するか、記録だけを保存できます。

## 料金と安全な運用

[公式モデル料金](https://developers.openai.com/api/docs/models/gpt-live-1.2) の確認時点で音声のみは分あたり0.05米ドル、映像共有中は0.07米ドル、待機は0.02米ドルです。本アプリはアクティブで開始します。映像付き10分で約0.70米ドル、30分で約2.10米ドルです。WebRTC初期化時の音声15秒分は実行時間の料金に充当されます。接続に失敗した場合も費用が発生し得ます。委譲と終了後の [Responses](https://developers.openai.com/api/docs/models/gpt-6-luna) は別料金です。利用前に[最新の料金](https://developers.openai.com/api/docs/pricing)を確認してください。

- ローカル専用です。`pnpm dev` と `pnpm start` は 127.0.0.1 で待ち受けます。キーには NEXT_PUBLIC_ を付けません。ユーザー認証はないため、ポート転送やトンネル経由で外部に公開しないでください。
- APIはローカルのHost、同一Origin、JSON、サイズ、スキーマを検証し、サーバーインスタンスごとに各APIを毎分5回に制限します。ブラウザの自動終了は30分です。クライアント側の制限やインメモリの制限は厳密な予算上限にはなりません。外部公開前にはアクセス制御、分散レート制限、予算監視と停止手段を追加してください。
- OpenAIには設定、共有画面、音声、字幕、計測値を送ります。アプリ側で録画・録音・DB保存は行いません。Liveと終了後のResponsesは store を false に指定します。サービス側の保持条件は[データ管理](https://developers.openai.com/api/docs/guides/your-data)を確認してください。機密資料と通知を映さず、保存したMarkdownも適切に管理してください。
- 共有内容は信頼できない入力として扱います。プロンプトによる防御は完全ではありません。外部操作ツールや業務システムの権限を付与していません。

## テストとデプロイ

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm e2e
```

Vitestで字幕・音声指標・タイマー・設定検証・Liveイベント・切断・評価処理を、Playwrightでモックの一連の操作、権限拒否、共有停止、資料操作を検証します。E2Eはビルド済みアプリを127.0.0.1の3131番で起動します。画像を更新するときは `CAPTURE=1 pnpm e2e` を実行します。[1920×1080の画面例](docs/wide.png)もあります。

追加の通信検証は `pnpm exec playwright test -c playwright.loopback.config.ts` です。3132番でダミーのキーを使い、OpenAIへの接続先をローカルの別ページで模擬します。実際のRTCPeerConnectionで合成音声・映像の受信、字幕と終了処理を検証します。ICE候補を制限する管理ブラウザでは失敗するため、Playwright標準Chromiumで実行してください。

Vercelで画面だけを確認する場合は、リポジトリをインポートしてNext.jsの既定ビルドを選択し、APIキーは設定しないでください。ローカル以外のホストではモックで動作します。GitHub Actionsでも実際のAPIキーは使いません。

### 制約と今後の拡張

画面共有対応のデスクトップ環境が必要です。細かな文字の認識、発話の割り込み、モデルの指摘内容にはばらつきがあります。評価入力はJSON 60,000文字までです。履歴保存・スコア推移・PDF出力・組織向け認証は将来の拡張候補です。

### 参照した公式資料

[発表記事](https://openai.com/ja-JP/index/introducing-gpt-live-1-2/) · [Live](https://developers.openai.com/api/docs/guides/live) · [WebRTCと画面共有](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live#share-video) · [セッション作成](https://developers.openai.com/api/reference/typescript/resources/live/methods/create) · [会話と終了](https://developers.openai.com/api/docs/guides/live-conversations) · [移行ガイド](https://developers.openai.com/api/docs/guides/live-migration) · [プロンプト](https://developers.openai.com/api/docs/guides/live-prompting) · [委譲](https://developers.openai.com/api/docs/guides/live-delegation)
