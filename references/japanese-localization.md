# Japanese localization

Read this when you write UI text, format dates, numbers, names or addresses, or size a layout for Japanese labels.

Citations name the source repository and file (`CC:web/src/lib.ts:87`). Three forms are shortened: `OL:res:N` is `OL:src/shared/i18n/resources.ts:N`, `WP:ja/common.json:N` is `WP:src/messages/ja/common.json:N`, and `shots/CC:N` is line N of that repository's rendered-screenshot index (`screenshots/<repo>/INDEX.md`).

Contents: [1 Setup checklist](#1-setup-checklist) · [2 UI terminology](#2-ui-terminology) · [3 Domain vocabularies](#3-domain-vocabularies) · [4 Tone and messages](#4-tone-and-messages) · [5 Machine-translation tells](#5-machine-translation-tells) · [6 Formats](#6-formats) · [7 Character width and input](#7-character-width-and-input) · [8 Wrapping and overflow](#8-wrapping-and-overflow) · [9 Multi-locale products](#9-multi-locale-products)

## 1. Setup checklist

Three of the four source products treated Japanese as a later locale. Each row prevents a defect that shipped.

| Step | Do | Why (evidence) |
| --- | --- | --- |
| Document language | `<html lang="ja">` in the server-rendered HTML; update it when the locale changes | It selects Japanese glyph variants, line breaking and the screen-reader voice. HK renders `lang="vi"` until hydration (`HK:src/app/layout.tsx:64`). Audit: `a11y/html-lang`, `render/lang` |
| Source locale | Write the Japanese string first; default and fallback locale are `ja` | OL falls back to Japanese (`OL:src/shared/i18n/i18n.ts:8`). WP's source is Vietnamese and 124 `ja` values are still English (WP analysis §6); HK's back office defaults to `vi` (`HK:src/lib/use-admin-locale.ts:10`) |
| Catalogue | Keys in per-module files, and a test that every key exists in every locale | OL tests parity (`OL:src/shared/i18n/resources.test.ts:16-22`). Strings keyed by a sentence lose their translations when the sentence is edited (`CC:web/src/i18n.tsx:40-46`, `HK:src/lib/admin-i18n.ts:14-55`) |
| Formatters | One module creates every formatter with `'ja-JP'` and `timeZone: 'Asia/Tokyo'` (section 6) | Server and browser can disagree, and staff abroad must see the same cut-off times (`OL:src/shared/utils/business-timezone.ts:1`, `CC:web/src/time.ts:7`). WP pins `Asia/Ho_Chi_Minh` (`WP:src/i18n/request.ts:16`). Audit: `l10n/implicit-locale`, `l10n/us-date-format` |
| Library locale | Set the component and date libraries to Japanese (antd `ja_JP`, dayjs `ja`, date-fns `ja`) and replace their default button text | CC sets both (`CC:web/src/i18n.tsx:23,86`) but leaves 18 `Popconfirm`s on the library's キャンセル / OK (`CC:web/src/components/ReservationDrawer.tsx:275`) |
| Fonts | `--jw-font-sans`, with Noto Sans JP actually loaded (`typography.md`) | WP and HK ship no Japanese font. Audit: `type/no-japanese-font`, `render/font-jp` |
| Hidden strings | Translate `aria-label`, `alt`, `title`, page `<title>`, meta description and the web manifest | WP reads "Close" and "Menu" to Japanese screen-reader users (`WP:src/components/ui/dialog.tsx:79`, `WP:src/components/app/header.tsx:21`); HK's titles and manifest are Vietnamese (`HK:src/app/layout.tsx:32`) |

## 2. UI terminology

One meaning, one word, on every screen. Three rules decide the form of a label:

- **Buttons in forms, toolbars and tables are nouns** (保存, 編集, 削除), which is what all four products mostly do (OL analysis §6.4, CC analysis §6). Keep one form inside a group: OL puts 承認する beside 却下 (`OL:res:3209`, `OL:res:3211`).
- **The button that commits a dialog is a verb with する** (削除する, 破棄する, 確定する), so it reads as the answer to the question in the title (`CC:web/src/components/NewReservationModal.tsx:174`).
- **A native word before katakana** when both exist (絞り込み, not フィルター).

| Meaning | Label | Do not use | Used by |
| --- | --- | --- | --- |
| Save | 保存 | セーブ; 保存 and 保存する mixed (`HK:src/components/admin/admin-branding-settings.tsx:91`) | OL `OL:res:5470`, CC `CC:web/src/pages/TasksPage.tsx:220`, WP `WP:ja/common.json:61`, HK |
| Cancel (dismiss) | キャンセル | 取消, 中止, やめる | OL `OL:res:4135`, CC `CC:web/src/components/NewReservationModal.tsx:175`, WP `WP:ja/common.json:62`, HK |
| Close | 閉じる | クローズ | OL `OL:res:4137`, CC, WP `WP:ja/common.json:63`, HK |
| Delete | 削除 (dialog: 削除する) | 消去, 取り消し | OL `OL:res:3196`, CC `CC:web/src/components/ReservationDrawer.tsx:281`, WP `WP:ja/common.json:64`, HK |
| Edit a record | 編集 | 変更 for a record; 変更 is for changing a choice or a date (日時を変更) | OL `OL:res:3195`, CC, WP `WP:ja/common.json:65`, HK |
| Add to a list | 追加 | 新規 alone | OL `OL:res:3190`, CC `CC:web/src/pages/LoanersPage.tsx:304`, WP `WP:ja/common.json:67` |
| Create a record | 新規登録, or {対象}を登録 | 新規作成 for records (`WP:ja/common.json:66`); 登録 and 作成 for one action (OL button 出荷を登録 `OL:res:5415`, toast 出荷を作成しました `OL:res:5418`) | CC `CC:web/src/pages/LoanersPage.tsx:280`, `CC:web/src/components/NewReservationModal.tsx:375`; OL |
| Update a record | 更新 | 更新 for reloading data | OL `OL:res:5491` |
| Reload | 再読み込み | 更新 (`WP:ja/common.json:81`, `HK:src/components/admin/admin-expenses-panel.tsx:225`), リロード | OL `OL:res:4166`, CC `CC:web/src/pages/SchedulePage.tsx:322` |
| Search | 検索; the placeholder names what is searched (名前・電話番号で検索) | 検索... as the placeholder (`WP:ja/common.json:138`) | OL `OL:res:4168`, CC `CC:web/src/pages/CustomersPage.tsx:154`, WP `WP:ja/common.json:68` |
| Filter | 絞り込み | フィルター (`WP:ja/common.json:69`) | OL `OL:res:5371`, CC `CC:web/src/pages/SchedulePage.tsx:319`, HK `HK:src/components/admin/admin-customers-panel.tsx:224` |
| Clear filters | 条件をクリア | フィルター解除 (`WP:ja/common.json:70`), リセット (`OL:res:3866`), 絞り込みを解除 (`CC:web/src/pages/PhoneCalendar.tsx:304`) | OL `OL:res:5374`, CC `CC:web/src/pages/SchedulePage.tsx:294` |
| Review before committing | 確認 (確認へ進む) | 確認 on the button that commits | CC `CC:web/src/pages/PublicBookingPage.tsx:267`, WP `WP:ja/common.json:77` |
| Commit a decision | 確定 (dialog: 確定する) | はい (`CC:web/src/components/SmartCheckModal.tsx:52`), OK | OL `OL:res:3899`, CC `CC:web/src/components/ReservationDrawer.tsx:151`, HK `HK:src/components/salon/booking-view.tsx:557` |
| Back / Next | 戻る / 次へ | 次へ進む (`HK:src/components/salon/booking-view.tsx:562`); 前へ means "previous page", not "back" | CC `CC:web/src/components/ui.tsx:54`, WP `WP:ja/common.json:78-79`, OL `OL:res:4679`, `OL:res:4152` |
| Send | 送信 | 送る | WP `WP:ja/common.json:84`, HK `HK:src/components/salon/booking-view.tsx:557` |
| Apply for approval | 申請 ({対象}を申請) | リクエスト inside a company workflow | WP 延長を申請 (`WP:ja/tasks-detail.json`, `extensions.request`) |
| Approve / Reject | 承認 / 却下; states 承認待ち / 承認済み | 承認する beside 却下; 保留中, 確認待ち and 審査待ち for one pending state (`OL:res:3267-3269`) | WP `WP:ja/common.json:85-86`, OL `OL:res:3211`, HK `HK:src/components/admin/admin-staff-manager.tsx:522` |
| Send back for correction | 差し戻し (dialog commit button: 差し戻す) | 修正依頼 on the button while the notice says 差し戻し (`WP:ja/common.json:87`, `WP:ja/notifications.json:34`) | WP |
| Login / Logout | ログイン / ログアウト | サインイン (`OL:res:3391`, `OL:res:3906`) | OL `OL:res:3476`, `OL:res:5829`; CC `CC:web/src/pages/LoginPage.tsx:83`; WP `WP:ja/auth.json:3`; HK `HK:src/components/salon/customer-auth.tsx:170` |
| Settings | 設定 | システム設定, except for an administrator-only system page (`OL:res:5814`) | CC `CC:web/src/Layout.tsx:47`, WP `WP:ja/attendance.json:6`, HK `HK:src/components/admin/admin-dashboard.tsx:160` |
| Required / optional | 必須 / 任意 | a lone `*` | OL `OL:res:3558-3559`, CC `CC:web/src/pages/PublicBookingPage.tsx:272`, WP `WP:ja/common.json:135-136`, HK `HK:src/components/salon/booking-view.tsx:493` |
| Loading; busy button | 読み込み中…; 保存中… / 処理中… (one `…`, U+2026) | three periods (`WP:ja/common.json:134`, `OL:res:5056`); the bare 送信中 (`OL:res:3400`) | OL `OL:res:4145`, CC `CC:web/src/lazyPage.tsx:18`, HK `HK:src/components/salon/booking-view.tsx:555` |
| No data | データがありません | ノーデータ | OL `OL:res:4149`, CC `CC:web/src/platform/ui.tsx:101`, WP `WP:ja/common.json:157` |
| Missing value | 未設定 (a setting), 未入力 (a field), 未登録 (a record); `—` in an empty table cell | N/A, a blank cell | CC `CC:web/src/pages/CustomersPage.tsx:22`, OL `OL:res:4148`, HK `HK:src/components/admin/admin-booking-platforms-settings.tsx:166` |

Punctuation, decided because a product mixed both forms: sentences end with 。 and labels, buttons, headings and one-phrase toasts (保存しました) do not (`CC:web/src/pages/LoginPage.tsx:107` against `CC:web/src/pages/PublicBookingPage.tsx:251`); examples start with 例： (`OL:res:3552` against `OL:res:5414`); the separator dot is ・, not · (WP analysis §6); a counter attaches to its number with no space (128件; `OL:res:5381` against `OL:res:3368`).

## 3. Domain vocabularies

Use these terms as written. Where a product used two words for one thing, the standard is the first one listed.

**Logistics (`logistics`, from OL)**

| Group | Terms | Source |
| --- | --- | --- |
| Record | 出荷 for the shipment record, 貨物 for the cargo. Not 案件 or ジョブ for the same record | `OL:res:5477`, `OL:res:4627`; variants `OL:res:5347`, `OL:res:5677` |
| Service and status | 海上輸送, 通関業務, 海上輸送 ＋ 通関業務（一括依頼）. Ocean: ブッキング → 書類受付 → 船積み → 完了 (OL writes 書類受け once). Customs: 通関書類受付 → 通関申告 → 税関許可 → 受け渡し完了 | `OL:res:5488-5490`, `OL:res:5099-5102`, `OL:res:5059-5062` |
| Flags | 遅延; 緊急度（低 / 通常 / 高 / 緊急） | `OL:res:5372`, `OL:res:5691-5694` |
| Kept in Latin | ETA, ETD, B/L No., Master B/L, House B/L; paired as 積地 (POL), 揚地 (POD); HSコード | `OL:res:5355-5362`, `OL:res:5314-5315`, `OL:res:5607-5608` |
| Parties | 荷送人, 荷受人, 通知先, 請求先, 船会社, 通関業者, フォワーダー, 輸入者, 輸出者 | `OL:res:5681-5682`, `OL:res:5609`, `OL:res:3510-3519` |
| Documents and numbers | B/L, インボイス, パッキングリスト, 原産地証明書, without 商業送り状 or 梱包明細書 beside them; ブッキング番号, not Booking番号 or 予約番号 | `OL:res:5554-5560`, `OL:res:4667`; variants `OL:res:5549`, `OL:res:5551`, `OL:res:5684`, `OL:res:5259` |
| Tracking | 実績 / 予測 / 計画 / 未確認; 最終確認日時 | `OL:res:5329`, `OL:res:5262` |
| Gap | 配車 and 納品 (domestic trucking and delivery): not in the source repos | — |

**Automotive (`automotive`, from CC)**

| Group | Terms | Source |
| --- | --- | --- |
| Work-order status | 仮予約 → 入庫予定 → 作業中 → 完了 → 納車済; exits キャンセル and お断り. Actions: 作業開始, 作業完了, 納車済にする, 入庫予定に戻す, 日時変更 | `CC:shared/src/domain.ts:15`, `CC:web/src/components/ReservationDrawer.tsx:152-153,245-266` |
| Service types | 車検, 点検, 3ヶ月点検, 整備, オイル交換, タイヤ交換, その他 | `CC:shared/src/domain.ts:12` |
| Vehicle | 車両, ナンバー, メーカー, 車種, 用途（自家用 / 事業用）, 車検満了日, 任意保険満期日, 走行距離, 車台番号, 型式, 初度登録 (not 初年度登録 beside it) | `CC:web/src/components/NewReservationModal.tsx:556-586`, `CC:web/src/pages/CustomerDetailPage.tsx:415`; variant `CC:web/src/pages/QrPage.tsx:229` |
| Intake and return | 入庫 (to customers: ご入庫日時), 納車, 代車（空き / 貸出中 / 整備中 / 使用停止）, 車検証 | `CC:web/src/pages/PublicBookingPage.tsx:243`, `CC:web/src/pages/LoanersPage.tsx:147`, `CC:web/src/pages/QrPage.tsx:221-230` |
| Customer | 顧客, 区分（個人 / 法人）, フリガナ, 連絡優先手段, 担当 (not 担当スタッフ and 担当者 for one field), 未割当, 備考 (not メモ for the same field) | `CC:web/src/components/NewReservationModal.tsx:496,506-547`, `CC:web/src/pages/DispatchBoard.tsx:91` |
| Reminders | 未連絡 → 連絡済 → 予約確定; あとN日 / 本日 / N日超過 | `CC:shared/src/domain.ts:25`, `CC:web/src/lib.ts:87-92` |
| Gap | 部品 (parts) and リフト or bay scheduling: not in the source repos; CC schedules staff, not bays | CC analysis §12 |

**HR and workforce (`hr`, from WP; lines are in `WP:ja/attendance.json` unless a file is named)**

| Group | Terms | Source |
| --- | --- | --- |
| Clock and day state | 出勤 / 退勤 (nouns), 出勤打刻 / 退勤打刻 (actions); 勤務中, 未打刻, 勤務終了, 退勤打刻なし | `:9-15`, `:281` |
| Deviation | {n}分遅刻, 定時, {n}分早退 | `:40-42` |
| Break | 昼休み, 昼休み中. 休憩 is not a label in WP; it appears once, as 休憩時間 inside a hint | `:283-286`, `:195` |
| Leave and calendar | 年次有給休暇, 病欠, 無給休暇, その他の休暇; 休暇中; 打刻免除; 祝日・休業日, 毎週の休日; 始業時刻 / 終業時刻 | `:348-351`, `:163`, `:209`, `:313`, `:288`, `:181-182` |
| Month summary | 欠勤日数, 控除, 算入時間; 追加 and 修正済 badges on manually entered records | `:247`, `:257-258`, `:276-277` |
| Approval | 申請 → 承認待ち → 承認済み / 却下 / 差し戻し | `WP:ja/tasks-detail.json` (`extensions.*`), `WP:ja/notifications.json:34` |
| People and shifts | 社員 (WP also writes ユーザー, メンバー, 従業員 and スタッフ); 在職中 / 退職済み. シフト, 勤務表, 実働 and 未出勤 come from HK's staff back office, not WP | WP analysis §6, `WP:ja/common.json:57-58`, `HK:src/components/admin/admin-attendance-panel.tsx:537-720` |
| Gap | 残業, 休日出勤, 有給残日数, 36協定, employee-initiated correction requests: not in the source repos | WP analysis §12 |

**Beauty and booking (`beauty`, from HK; paths are under `HK:src/components/`)**

| Group | Terms | Source |
| --- | --- | --- |
| Booking and menu | 予約, 予約する; 予約リクエスト while the salon still has to confirm; メニュー, 施術, 日時, 店舗 | `salon/booking-view.tsx:135,313,342,386,557` |
| Staff | 担当スタッフ. 指名 as a booking step: not in the source repos. HK assigns staff itself and says so (サロンが担当スタッフを決定します); 指名 exists only as a payroll item (指名料) | `salon/booking-view.tsx:311`, `HK:AGENTS.md:39`, `admin/admin-payroll-panel.tsx:440` |
| Slot state | 予約可能, 満席, 定休日, 営業時間外, 受付終了; CC adds 空きあり / 残りわずか / 残りN枠 | `salon/booking-view.tsx:85-90,428`, `CC:web/src/pages/PublicBookingPage.tsx:312-314` |
| Booking status | 確認待ち → 予約確定 → 来店済み → 施術中 → 会計済み; 無断キャンセル. HK has three label sets for these states; this is the calendar's | `admin/admin-calendar.tsx:128-137`; variants `admin/admin-dashboard.tsx:163-172,455-464` |
| Visit and membership | ご来店, 来店履歴, お客様; 会員証, 会員番号, 有効期限, 残りN回, 自動更新なし | `salon/home-view.tsx:179`, `salon/mypage-view.tsx:338`, `salon/membership-view.tsx:45,55,119-121` |
| Price and checkout | 予定料金（目安）, 通常 (regular price), 会員価格; 会計, 支払方法, 領収書, 小計, 値引, 消費税 | `salon/booking-view.tsx:80,315,391`, `admin/admin-checkout-modal.tsx:58`, `admin/admin-receipt-view.tsx:47-63` |
| Walk-in | 当日客. Not 持ち帰り (take-away) or ゲスト, and no restaurant terms (テーブル, 席, 伝票) | `admin/admin-sales-panel.tsx:1366`; rejected `admin/pos/admin-pos-workspace.tsx:212,986` |
| Gap | カルテ (treatment record): not in the source repos | — |

## 4. Tone and messages

| Audience | Register | Markers | Practice |
| --- | --- | --- | --- |
| Staff and administrators | Plain polite です・ます | 〜してください, 〜しますか？, 〜しました; ご only in set phrases (ご確認ください) | CC analysis §6; WP uses ます 329 times and ございます / いたします never (WP analysis §6) |
| End customers, on screen | Polite with honorific お / ご | お客様, ご予約, ご来店, お選びください, {氏名} 様 | CC public booking (`CC:web/src/pages/PublicBookingPage.tsx:251-264`); HK (HK analysis §6.5) |
| Messages sent to customers (LINE, SMS, mail) | One level more formal | 承りました, お待ちしております, 申し訳ございませんが | `HK:src/lib/server/notification-worker.ts:141-197`, `CC:web/src/pages/AlertsPage.tsx:21-27` |

Keep ございます and いたします out of on-screen text, use no exclamation marks, and never blame the user. Text that a customer will read stays Japanese even when staff use another UI language (`CC:web/src/i18n.tsx:48-54`).

| Message | Pattern | Shipped examples |
| --- | --- | --- |
| Empty, nothing yet | まだ{対象}はありません, plus the next step | まだ出荷は登録されていません (`OL:res:5384`); この日の予約はありません (`CC:web/src/pages/PhoneCalendar.tsx:371`) |
| Empty, filtered | 該当する{対象}はありません, plus how to widen the search | 該当する出荷はありません / 検索条件を変更するか、条件をクリアしてください。 (`OL:res:5382-5383`) |
| Error | {対象}を{動詞}できませんでした。 then the cause or the next action, and what was kept | 出荷一覧を読み込めませんでした。時間をおいて再度お試しください。 (`OL:res:5385`); …入力内容は保持されています。 (`OL:res:3577`); 予約情報を読み込めませんでした。通信環境を確認して、もう一度お試しください。 (`HK:src/components/salon/salon-app.tsx:17`) |
| Validation | {項目}を入力してください。 or {項目}は{条件}で入力してください。 under the field | メールアドレスを入力してください。 (`OL:res:3597`); 担当者名は100文字以内で入力してください。 (`OL:res:3594`); フリガナはカタカナで入力してください。 (`CC:web/src/pages/PublicBookingPage.tsx:57`) |
| Confirmation | {対象}を{動詞}しますか？ then the consequence | 出荷を削除しますか？ / …この操作は元に戻せません。 (`OL:res:5447`, `OL:res:5445`); 予約をキャンセルしますか？ (`HK:src/components/salon/mypage-view.tsx:380`) |
| Completion | {対象}を{動詞}しました。 | 保存しました。 (`OL:res:3200`); 予約を登録しました (`CC:web/src/components/NewReservationModal.tsx:283`); {time} に出勤を記録しました (`WP:ja/attendance.json:91`) |

**Destructive confirmation.** The title names the object, the body states the consequence, and both buttons are verbs. はい / いいえ and OK send the reader back to the title, and a native `window.confirm` cannot name the action at all (11 in OL, 24 in HK, 5 in WP; analyses §11).

```text
出荷「SAMPLE-2026-001」を削除しますか？                ← title: object + verb
関連するチャットも削除されます。この操作は元に戻せません。  ← consequence
[ キャンセル ]  [ 削除する ]                            ← jw-btn, jw-btn--danger-solid
```

When the action itself is "cancel", キャンセル cannot also mean "dismiss": CC asks キャンセルにしますか？ and the library answers キャンセル / OK (`CC:web/src/components/ReservationDrawer.tsx:275-276`). Write キャンセルを確定 and 予約を残す, as CC's public page and HK do (`CC:web/src/pages/PublicBookingPage.tsx:395`, `HK:src/components/salon/mypage-view.tsx:395-396`).

## 5. Machine-translation tells

Each string below shipped in a source product. When a draft contains the pattern, rewrite it.

| Tell | Shipped string | Natural form |
| --- | --- | --- |
| Literal あなた | あなたの端末IP: {ip} (`WP:ja/attendance.json:171`); アカウント情報とあなたの職歴 (`WP:ja/organization.json:204`) | この端末のIPアドレス：{ip}; アカウント情報と職歴 |
| Question copied from English | なぜこのユーザーとチャットしたいですか？ (`OL:res:3691`) | チャットを希望する理由を入力してください。 |
| Vague 〜してください | 続行するには情報を入力してください (`WP:ja/auth.json:4`) | メールアドレスとパスワードを入力してください。 |
| English word order | 週 {value} / 月 {value} (`WP:ja/dashboard.json:29-30`); calendar heading 4月 2026 (`OL:src/pages/ShipmentsPage.tsx:1255-1257`); 行 / ページ (`OL:res:5394`) | 第{value}週 / {value}月; 2026年4月; 表示件数 |
| Passive calque | OneKanriチームによって開発 (`WP:ja/nav.json:52`) | 開発：OneKanriチーム |
| Literal noun phrase | インターネットがありません (`WP:ja/common.json:162`) | インターネットに接続されていません。 |
| Prepositions as labels | から / まで as field labels (`WP:ja/common.json:131-132`) | 開始日 / 終了日 |
| Katakana for a plain word | オンスケジュール (`OL:res:5631`); サインイン領域 (`OL:res:5832`) | 予定どおり; 業務メニュー |
| Untranslated remnant | Auto, Chat, Booking (`OL:res:5237`, `OL:res:6272`, `OL:res:5316`); Noteを追加 (`WP:ja/calendar.json:125`); Quý for "quarter" (`HK:src/components/admin/admin-dashboard.tsx:1355`) | 自動, チャット, ブッキング; メモを追加; 四半期 |
| Developer text shown to users | APIエラー (`OL:res:5625`); a LIFF endpoint diagnostic (`HK:src/lib/line-liff-login.ts:101`) | 情報を取得できませんでした。; LINEログインを完了できませんでした。もう一度お試しください。 |
| Word from another trade | 持ち帰り for a walk-in customer (`HK:src/components/admin/pos/admin-pos-workspace.tsx:212`) | 当日客 |
| Greeting that ignores context | おはようございます、{name}さん at any hour (`HK:src/components/admin/admin-dashboard.tsx:2088`) | {name}さん、お疲れさまです。 |
| Foreign date order | 17/08 – 23/08/2026 in the Japanese UI (`HK:src/components/admin/admin-calendar.tsx:85-89`) | 2026/08/17〜08/23 |

## 6. Formats

| What | Output | Where and why |
| --- | --- | --- |
| Date in tables and lists | `2026/11/24` | OL and CC tables (`OL:src/features/shipments/utils/shipment-table-columns.ts:378-401`, `CC:web/src/pages/TasksPage.tsx:128`) |
| Date with weekday | `2026/11/24(火)`, `2026年11月24日(火)` | Schedules and confirmations (`CC:web/src/components/NewReservationModal.tsx:458`) |
| Short date, same year | `11/24(火)` | Dense lists and calendar heads (`CC:web/src/lib.ts:81`) |
| Time, date-time | `09:05`, `2026/11/24 09:05`, always 24-hour | `OL:src/features/shipments/components/shipment-progress-timeline.tsx:25-38` |
| Range | `09:00〜10:30`, `2026/11/24〜11/30` | 〜 with no spaces; CC mixes `–`, ` – `, `〜` and ` 〜 ` (CC analysis §6) |
| Due labels | 本日, 明日, あと3日, 3日超過 | CC's set (`CC:web/src/lib.ts:87-92`) plus 明日 |
| Japanese era | `令和8年11月24日` | Only on output that an official form requires. CC displays the Western calendar and accepts 令和 / 平成 / 昭和 on input (`CC:shared/src/customerVehicleValidation.ts:36-61`) |
| Amount | `¥1,280,000` in figures, tables and totals; `1,280,000円` inside a sentence | Half-width ¥, no decimals (`CC:web/src/lib.ts:147`) |
| Count | `128件`, `5名`, `3台`, `90分`, `1時間30分` | 件 records, 名 people, 台 vehicles (`CC:web/src/pages/CustomersPage.tsx:76`, `WP:ja/attendance.json:53-55`) |

```ts
// format.ts: the only module that creates formatters. Outputs verified in Node 22.
const LOCALE = 'ja-JP', TZ = 'Asia/Tokyo';
const dtf = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, ...o });
const ymd = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
const hm = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
export const fmt = {
  date: dtf(ymd),                                                                       // 2026/11/24
  dateDow: dtf({ ...ymd, weekday: 'short' }),                                           // 2026/11/24(火)
  dateLong: dtf({ year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }),  // 2026年11月24日(火)
  dateShort: dtf({ month: 'numeric', day: 'numeric', weekday: 'short' }),               // 11/24(火)
  time: dtf(hm),                                                                        // 09:05
  dateTime: dtf({ ...ymd, ...hm }),                                                     // 2026/11/24 09:05
  month: dtf({ year: 'numeric', month: 'long' }),                                       // 2026年11月
  era: new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { timeZone: TZ, era: 'long', year: 'numeric', month: 'long', day: 'numeric' }), // 令和8年11月24日
  int: new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }),                     // 1,280,000
};
export const range = (a: string, b: string) => `${a}〜${b}`;                            // 09:00〜10:30
export const yen = (n: number) => `¥${fmt.int.format(Math.round(n))}`;                  // ¥1,280,000
export const yenText = (n: number) => `${fmt.int.format(Math.round(n))}円`;             // 1,280,000円
export const count = (n: number, unit: string) => `${fmt.int.format(n)}${unit}`;        // 128件
export const due = (days: number) => (days < 0 ? `${-days}日超過` : days === 0 ? '本日' : days === 1 ? '明日' : `あと${days}日`);
```

The helpers are hand-built because the `Intl` shortcuts print forms this standard does not use: `style: 'currency'` gives a full-width `￥` (what HK ships, `HK:src/lib/format.ts:19-25`), `Intl.RelativeTimeFormat` gives `3 日後` with a space, `formatRange` gives `9時00分～10時30分`, and `style: 'unit'` gives `90 分`.

With a date library the same strings are `dayjs(v).tz('Asia/Tokyo').format('YYYY/MM/DD')`, `'YYYY年M月D日(dd)'`, `'M/D(dd)'` and `'HH:mm'` after `dayjs.locale('ja')` (CC wraps dayjs this way, `CC:web/src/time.ts:7-27`), or `format(new TZDate(v, 'Asia/Tokyo'), 'yyyy/MM/dd(E)', { locale: ja })` with date-fns 4 and `@date-fns/tz`.

| Topic | Rule | Evidence |
| --- | --- | --- |
| Week start | Sunday, the CLDR value for `ja-JP` and the default of the dayjs and date-fns `ja` locales. One start in every view of a product | CC starts its desktop week on Monday and its month grid and phone week on Sunday (`CC:web/src/pages/SchedulePage.tsx:86,89`); WP hard-codes Monday (WP analysis §6) |
| Weekends and holidays | Sunday and public holidays red, Saturday blue: classes `is-sun`, `is-holiday`, `is-sat` on `jw-cal__head` and `jw-day`. This is the one use of `--jw-color-danger` that is not an error. Print the holiday name as well, including 振替休日 and 国民の休日, so the day is not marked by color alone. Take the weekday in Tokyo, not from `Date#getDay()`: at 00:30 on a Tuesday in Tokyo a UTC server still reads Monday | `CC:web/src/pages/DispatchBoard.tsx:333-338`, `CC:web/src/holidays.ts:5-24,103-111`, `CC:web/src/time.ts:7-27`; WP colors no weekend (WP analysis §6) |
| Money and tax | Yen has no decimals; round first. A starting price is `¥50,000〜`. Every price shown to consumers says 税込; B2B documents label 税抜 and 税込 and give 消費税 its own line. Right-align amounts in tabular figures (`td.is-num`, `jw-num`) | `CC:web/src/pages/PublicBookingPage.tsx:23-24`; CC adds 税込・法定費用別 to its plans (`CC:server/src/domain/publicBookingCatalog.ts:63`); HK shows no tax marker (HK analysis §11); `HK:src/components/admin/admin-receipt-view.tsx:47-63` |
| Names | 姓 then 名 with a half-width space (山田 太郎), in one 氏名 field or as 姓 / 名; a separate フリガナ field in full-width katakana. An avatar shows the first character of the family name | `OL:res:3552`, `CC:web/src/components/NewReservationModal.tsx:506-547`, `CC:web/src/components/StaffAvatar.tsx:6`; not Latin initials (`WP:src/lib/format.ts:114-118`) |
| Honorifics | Customers take 様: 山田 太郎 様 in lists and cards, 山田様 inside a sentence. Staff take さん. Not さま | CC appends 様 in Japanese only (`CC:web/src/pages/DispatchBoard.tsx:113`) but spaces it three ways (CC analysis §6); `CC:web/src/holidays.ts:132`, `WP:ja/attendance.json:159`; さま in `HK:src/components/salon/home-view.tsx:173` |
| Postal code and address | Display `〒123-4567`, then the address from large to small. Input order 郵便番号 → 都道府県 → 市区町村 → 番地 → 建物名・部屋番号 (任意); one 7-digit field (`jw-input--zip`), hyphen optional; fill 都道府県 and 市区町村 from the code, and never block the form when the lookup fails | Display order: `HK:src/lib/salon-data.ts:8`. Evidence gap: no source repo has a postal-code input or an address lookup; the input rule is Japanese form convention |
| Phone | Display half-width with hyphens (`03-0000-0000`) and link with `tel:`. One field, not three boxes; say hyphens are optional. Normalize with NFKC, drop spaces and brackets, treat `ー ‐ − – — ― ｰ` as a hyphen. Keep the hyphens the user typed and store a digits-only copy for search | `CC:web/src/components/NewReservationModal.tsx:530`, `OL:res:3547-3548`, `CC:shared/src/customerVehicleValidation.ts:2-9`; CC shows the number as stored and never re-hyphenates (`CC:web/src/pages/CustomersPage.tsx:75`) |
| Vehicle plate (automotive) | One string in the order 地名 分類番号 かな 一連番号, for example 品川 300 あ 12-34, with `jw-nowrap jw-num`, never split across lines; ナンバー未登録 when missing. Do not ask customers for it online | `CC:web/src/components/NewReservationModal.tsx:557`, `CC:web/src/pages/HomePage.tsx:117-121`; CC has no plate component (CC analysis §6, §12) |

## 7. Character width and input

| Width | Characters |
| --- | --- |
| Half-width | Digits, Latin letters, `- / : . , % ¥ @`, the space between 姓 and 名, and the brackets around a weekday: `(火)` |
| Full-width | Katakana, and Japanese punctuation 、。・「」（）：？！〜. Brackets after a Japanese label are full-width: 走行距離（km）, （任意） |
| Never | Half-width katakana (ﾊﾝｶｸ) and full-width digits or Latin letters (１２３, ＡＢＣ). Audit: `l10n/halfwidth-kana`, `l10n/fullwidth-alnum` |

Write no space between Japanese and adjacent digits or Latin letters (Excel出力, 3日超過), and stop the component library from inserting one (`autoInsertSpace: false`, `CC:web/src/main.tsx:39`).

**Accept, then normalize.** With the IME on, people type full-width digits, so rejecting them with 半角で入力してください punishes ordinary typing. Run `value.normalize('NFKC')` on phone numbers, postal codes, amounts, dates, emails, codes and names (`CC:web/src/pages/PublicBookingPage.tsx:46-48`): `０９０－１２３４` becomes `090-1234`, `ﾔﾏﾀﾞ` becomes `ヤマダ`, and a full-width space becomes a space. Do not run it on free-text notes, because it also rewrites `～` to `~` and `㈱` to `(株)`.

- Convert hiragana to katakana in a フリガナ field instead of rejecting it (`CC:web/src/pages/PublicBookingPage.tsx:47`); a web page cannot switch the IME mode.
- For a typed date use a text field with the placeholder `例：2026/11/24` that accepts `/`, `.`, `-` or 8 digits (`OL:src/shared/utils/date-input.ts:1-69`).
- Not in the source repos, but true of every IME: ignore Enter while `event.isComposing` is true, or the form submits when the user confirms a kanji conversion.

| Field | Attributes |
| --- | --- |
| 氏名 | `autocomplete="name"` (`CC:web/src/pages/PublicBookingPage.tsx:255`); no token exists for フリガナ |
| 電話番号 | `type="tel" inputmode="tel" autocomplete="tel"` (`CC:web/src/pages/PublicBookingPage.tsx:257`, `HK:src/components/salon/booking-view.tsx:499-501`) |
| メールアドレス | `type="email" inputmode="email" autocomplete="email"` (`HK:src/components/salon/customer-auth.tsx:191`) |
| 郵便番号 and address | `inputmode="numeric" autocomplete="postal-code"`; then `address-level1`, `address-level2`, `address-line1`, `address-line2` |
| 金額, 数量, typed dates | `inputmode="numeric"` (`CC:web/src/pages/PublicBookingPage.tsx:261`); yen needs no decimal key |
| 認証コード | `inputmode="numeric" autocomplete="one-time-code"` (`OL:src/features/auth/components/OtpCodeInput.tsx:73-84`) |
| ログイン | `autocomplete="username"`, `current-password`, `new-password` (`CC:web/src/pages/LoginPage.tsx:108,119`) |

## 8. Wrapping and overflow

Japanese has no spaces, so a browser may break a line between any two characters. That is right for sentences and wrong for labels. The standard sets the defaults once and gives four utilities for the exceptions.

| Text | CSS | Where |
| --- | --- | --- |
| All text | `line-break: strict; overflow-wrap: anywhere` | On `body` in `assets/components.css`: no line starts with 。、） or a small kana, and long codes wrap instead of widening the page |
| Headings | `text-wrap: balance` | The `h1`–`h3` base rule, as in `CC:web/src/workshop.css:42` |
| Dates, times, amounts, codes, phone numbers, a number with its counter, a name with 様 | `white-space: nowrap` | `jw-nowrap`; already set on `td.is-num` and `td.is-code` |
| Short labels: tabs, buttons, badges, table headers, stepper steps | `word-break: keep-all; overflow-wrap: normal` | `jw-keep` |
| One-line cells that hold long names | Ellipsis | `jw-truncate`, with the full text in a tooltip or in the detail view |
| Numbers compared down a column | `font-variant-numeric: tabular-nums` | `jw-num` |

What the source products shipped without these utilities:

- Labels split inside a word: プラン・オプ / ション on every booking step, 勤労感 / 謝の日, 車検サー / ビス, バックアッ / プ, and 様 alone on a line (`shots/CC:91`); the tab 基本情報 wraps to 基本情 / 報 beside four one-line tabs (`shots/OL:84`); table headers break one character per line (`shots/WP:115`); 1回 stacks as 1 over 回 (`shots/HK:117`). Use `jw-keep` or `jw-nowrap`.
- A tab bar clipped to 設定の変 (`shots/CC:92`) and filter triggers cut to すべて — 権限ロ (`shots/WP:117`). A tab bar that does not fit scrolls sideways (`WP:src/components/organization/org-page-tabs.tsx:20-84`); it never wraps or clips one tab.
- Truncation that removes the identifying part: a job card that keeps the service and loses the plate (`CC:web/src/workshop.css:534-537`). Truncate secondary text, never the name, amount, date or status.

Design for growth in both directions. A Japanese label is short in characters but each character is 1em wide, and the English or Vietnamese text that shares its slot is longer in characters: HK's filter selects cut their Vietnamese labels on phones (HK analysis §11), while CC lets row buttons grow with `height: auto; min-height: 44px; white-space: normal` (`CC:web/src/workshop.css:347`).

- Never give a label, button or tab a fixed width. Use padding, `min-width` and a flexible grid track such as `jw-dl`'s `minmax(7em, 10em)`. Audit: `overflow/fixed-width`, `overflow/nowrap`, `render/clipped-text`.
- Keep `jw-keep` for labels that fit or can scroll. On a sentence it overflows a narrow screen, which is why OL hand-places `\n` in its strings (`OL:src/pages/LoginPage.tsx:212,253`). In a long label, mark the phrase boundary with `<wbr>`.
- Never use `word-break: break-all` (`HK:src/app/salon-ui.css:450`; audit `l10n/break-all`): it splits numbers and Latin words.
- Test at 320px with long real-world data: a company name that begins 株式会社, a long katakana product name.

## 9. Multi-locale products

The source products ship ja + en + vi (CC, `CC:web/src/languageConfig.ts:3-24`), ja + en (OL, `OL:src/shared/i18n/config.ts:1`), vi + en + ko + zh + ja (WP, `WP:src/i18n/config.ts:1-3`) and ja + vi with zh and ko in the back office (HK analysis §6.1).

- **Japanese first.** Design, write and review in Japanese, then translate. The HK repository screenshots reviewed were all Vietnamese captures and OL's visual baselines are all English (HK analysis §10, OL analysis §11), so their Japanese defects went unseen.
- **Test every locale on every screen** at phone, tablet and desktop width. In CI, fail on `ja` values identical to the English ones; that check alone finds WP's 124 untranslated strings.
- **Locale differences live in the formatter module.** CC switches day and month order by language in one place (`CC:web/src/lib.ts:79-81`). The business time zone stays `Asia/Tokyo` in every locale, and the switcher names each language in its own script: 日本語, English, Tiếng Việt (`WP:src/i18n/config.ts:14`).
- **Fonts per script.** Put the Latin face first so it draws Latin, digits and Vietnamese diacritics, and Noto Sans JP second for Japanese (`CC:web/src/typography.css:7-8`). HK found that a Japanese gothic font splits Vietnamese accents and answered by removing the Japanese families from the effective stack (`HK:src/app/globals.css:24`, `HK:src/app/readability.css:4-22`); the fix is the order, not the removal. A Chinese or Korean locale needs its own Noto Sans ahead of the Japanese one under `:lang()`, because shared kanji code points otherwise take Japanese shapes; the tokens define no such stack yet.
