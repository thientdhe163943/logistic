import assert from "node:assert/strict";
import test from "node:test";
import prototypeEngine from "../../prototype/engine.js";
import { addressKey } from "../app/domain/destinations/address-key.mjs";

const cases = [
  ["愛知県 一宮市 丹陽町 五日市場 １２－３（倉庫）", "一宮市", "一宮市|丹陽五日市場12-3"],
  ["一宮市丹陽町五日市場十二番地の三号", "一宮市", "一宮市|丹陽五日市場12-3"],
  ["取込の住所：愛知県丹羽郡大口町大字余野1の2", "丹羽郡大口町", "大口町|余野1-2"],
  ["東京都千代田区丸の内一丁目２番３号", "千代田区", "千代田区|丸の内1-2"],
  ["一宮市テスト十丁目", "一宮市", "一宮市|テスト10"],
  ["愛知県一宮市123", "一宮市", ""],
  ["愛知県一宮市丹陽町", "名古屋市", ""],
  ["愛知県一宮市丹陽町", "", ""],
  ["位置：35.30, 136.80", "一宮市", ""],
  [null, null, ""],
];

for (const [address, municipality, expected] of cases) {
  test(`address lookup for ${JSON.stringify(address)} in ${JSON.stringify(municipality)}`, () => {
    assert.equal(addressKey(address, municipality), expected);
    assert.equal(addressKey(address, municipality), prototypeEngine.addrKey(address, municipality));
  });
}
