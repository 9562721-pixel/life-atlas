import assert from "node:assert/strict";
import test from "node:test";
import {
  CHINA_PROVINCES,
  citiesForProvince,
  resolveAdministrativeLocation,
  resolvePlaceLocation,
} from "./china-administrative-divisions.ts";

test("provides all province-level choices and dependent city choices", () => {
  assert.equal(CHINA_PROVINCES.length, 34);
  assert.equal(citiesForProvince("510000").length, 21);
  assert.equal(citiesForProvince("110000")[0]?.name, "北京市");
});

test("accepts a canonical province-city pair", () => {
  const location = resolveAdministrativeLocation({ province: "四川", city: "成都" });
  assert.deepEqual(
    location && {
      provinceCode: location.provinceCode,
      province: location.province,
      cityCode: location.cityCode,
      city: location.city,
    },
    {
      provinceCode: "510000",
      province: "四川省",
      cityCode: "510100",
      city: "成都市",
    },
  );
});

test("rejects arbitrary text and mismatched province-city pairs", () => {
  assert.equal(resolveAdministrativeLocation({ province: "123456", city: "成都" }), null);
  assert.equal(resolveAdministrativeLocation({ province: "四川省", city: "广州市" }), null);
});

test("keeps municipality selection controlled", () => {
  const location = resolveAdministrativeLocation({ province: "北京市", city: "北京" });
  assert.equal(location?.provinceCode, "110000");
  assert.equal(location?.cityCode, "110000");
});

test("allows a first record to stop at the province", () => {
  const location = resolvePlaceLocation({ province: "广东省" });
  assert.equal(location?.provinceCode, "440000");
  assert.equal(location?.city, "");
  assert.equal(location?.cityCode, "");
  assert.ok(location?.lat);
  assert.ok(location?.lng);
});

test("still resolves a city when the first record already knows it", () => {
  const location = resolvePlaceLocation({ province: "浙江", city: "杭州" });
  assert.equal(location?.city, "杭州市");
});
