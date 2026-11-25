# Forms and input groups

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's forms, label above the field, two columns decided by a container query and the submit button first and full width on phones (`CC:web/src/components/newReservationModal.css:28`, `CC:web/src/workshop.css:315,330-334`); the phone field of Hikari's booking, with input type, autocomplete, example, reason for asking and a wired error (`HK:src/components/salon/booking-view.tsx:490-515`); Ocean Links' field wrapper (`OL:src/shared/components/ui/FormField.tsx:29-80`). Changed: field borders use `--jw-color-border-control` (3.4:1 on white; the repos' `#c7d5e4` is 1.5:1), required fields carry a `必須` text badge instead of OL's red asterisk, and every error is linked with `aria-describedby`.

- **Anatomy.** `jw-form` → `jw-fieldset` with `<legend>` per group → `jw-form-grid` → `jw-field`: `jw-label` (+ `jw-required` 必須 or `jw-optional` 任意) → control (`jw-input`, `jw-select`, `jw-textarea` or a `jw-input-group`) → `jw-help` or `jw-error` → `jw-form-actions` (cancel, then submit). A radio or checkbox group is one field: `<fieldset class="jw-field">` with a `<legend class="jw-label">` and a `jw-check-group` (`jw-check-group--grid` for many options). Input group: controls joined by `jw-input-group__sep` (`-`, `〜`) or followed by `jw-input-group__unit` (`円`, `分`), for postal codes, phone numbers, ranges and amounts.
- **Spacing and size.** Form max width `--jw-size-form-max` (720px); `--jw-space-5` (20px) between groups; `--jw-space-4` (16px) between fields; label to field `--jw-space-1-5` (6px); control height `--jw-size-control` (36px), side padding `--jw-space-3`, radius `--jw-radius-md`; textarea at least 96px; width modifiers `jw-input--zip` (9em), `--tel` (12em), `--date` (11em), `--amount` (10em, right-aligned) so a field's width hints at its content, and `jw-input--mono` for codes; grid items align to the start, so a field with an error does not stretch its neighbour; actions sit above a 1px rule with `--jw-space-4` padding.
- **Typography.** Label 14px medium `--jw-color-text-secondary`; legend 16px semibold; input 14px (16px on touch); help and error 13px; placeholder `--jw-color-text-subtle` and always an example (`例：03-0000-0000`).
- **States.** Hover: border `--jw-color-text-muted`. Focus: 2px `--jw-color-focus` outline with no offset. Invalid: `aria-invalid="true"` → danger border on `--jw-color-danger-soft`, with the message in `jw-error`. Disabled: muted fill and `--jw-color-text-disabled`. Read-only: muted fill, normal text. Submitting: the button gets `aria-busy` and the entered values stay. A failed submit shows a `jw-alert--danger` above the actions and keeps the input (`OL:src/pages/LoginPage.tsx:185-199`).
- **Responsive.** Two columns once the form itself is 640px wide (container query, so a form in a dialog or beside a rail decides for itself); `is-full` spans both. Under 768px the actions stack, full width and 44px tall, submit first. Touch: 16px input text so iOS does not zoom.
- **Accessibility.** `<label for>` on every control; `aria-describedby` pointing at help and error (OL gives the message an id but never references it, `OL:src/shared/components/ui/FormField.tsx:70`); `autocomplete`, `inputmode` and `type` set per field; related controls in `<fieldset>` with `<legend>`; move focus to the first invalid field after a failed submit; accept full-width digits and any hyphen, then normalise (`CC:shared/src/customerVehicleValidation.ts:2-9`).
- **Implementation.** Classes `jw-form`, `jw-form-grid`, `jw-fieldset`, `jw-field`, `jw-label`, `jw-required`, `jw-optional`, `jw-input` (`--zip --tel --date --amount --mono`), `jw-textarea`, `jw-help`, `jw-error`, `jw-input-group`, `jw-check-group`, `jw-form-actions`.
  ```html
  <form class="jw-form">
    <fieldset class="jw-fieldset"><legend>お客様情報</legend>
      <div class="jw-form-grid"><div class="jw-field">
        <label class="jw-label" for="tel">電話番号<span class="jw-required">必須</span></label>
        <input class="jw-input jw-input--tel" id="tel" type="tel" inputmode="tel" autocomplete="tel"
               placeholder="例：03-0000-0000" aria-invalid="true" aria-describedby="tel-err">
        <p class="jw-error" id="tel-err">電話番号を入力してください</p>
      </div></div>
    </fieldset>
    <div class="jw-form-actions"><button type="button" class="jw-btn">キャンセル</button><button class="jw-btn jw-btn--primary">登録する</button></div>
  </form>
  ```
  - shadcn/ui + Tailwind: `Form`, `FormItem`, `FormLabel`, `FormControl`, `FormMessage` (they wire `aria-describedby`); `Input className="h-control rounded-md text-label"`, whose border comes from `--input`; grid `@container` + `@[640px]:grid-cols-2`; wrapper `max-w-form`.
  - Ant Design: `Form layout="vertical"` with `Row`/`Col`; heights, radius and border colour come from `antdTheme`; render 必須 / 任意 in the label and set `requiredMark={false}`.
- **Common mistakes.**
  - Text under the floor inside controls: an 11.5px note field (`HK:src/app/globals.css:395-397`).
  - Several field recipes in one product: 42, 48, 52, 52 and 46px inputs in HK; four text-field variants in OL (`OL:src/features/profile/components/profile-fields.tsx:10-56`). One `jw-input`, sized by density.
  - Every field the same full width (anti-AI: arbitrary component dimensions). A postal code is 9em wide, an amount 10em and right-aligned.
  - Clearing the form when the request fails.
