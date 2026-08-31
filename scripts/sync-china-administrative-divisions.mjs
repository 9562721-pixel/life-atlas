import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SOURCE_COMMIT = "7aa2c5fabc6a892015625898c3482874b233f9de";
const SOURCE_PATH = "info.json";
const SOURCE_URL = `https://raw.githubusercontent.com/zhChuXiao/ChinaGeoJson/${SOURCE_COMMIT}/${SOURCE_PATH}`;
const OUTPUT_URL = new URL(
  "../src/data/china-administrative-divisions.generated.json",
  import.meta.url,
);
const DIRECT_ADMIN_CODES = new Set([
  "110000",
  "120000",
  "310000",
  "500000",
  "710000",
  "810000",
  "820000",
]);

const response = await fetch(SOURCE_URL);
if (!response.ok) {
  throw new Error(`行政区目录下载失败：${response.status} ${response.statusText}`);
}

const source = await response.json();
const provinceRows = source["100000"]?.children;
if (!Array.isArray(provinceRows) || provinceRows.length !== 34) {
  throw new Error("行政区目录缺少完整的 34 个省级地区");
}

const asPlace = (row) => ({
  code: String(row.adcode),
  name: String(row.name),
  lat: Number(row.center?.[1]),
  lng: Number(row.center?.[0]),
});

const provinces = provinceRows.map((province) => {
  const code = String(province.adcode);
  const children = DIRECT_ADMIN_CODES.has(code) ? [province] : source[code]?.children || [];
  if (!children.length) {
    throw new Error(`${province.name} 缺少可选择的市级地区`);
  }
  return {
    ...asPlace(province),
    cities: children.map(asPlace),
  };
});

const catalogue = {
  schemaVersion: 1,
  generatedAt: "2026-08-27",
  source: {
    repository: "https://github.com/zhChuXiao/ChinaGeoJson",
    commit: SOURCE_COMMIT,
    path: SOURCE_PATH,
    license: "MIT",
    purpose: "档案表单的省市级联与存储校验；不用于地图渲染",
  },
  provinces,
};

await writeFile(fileURLToPath(OUTPUT_URL), `${JSON.stringify(catalogue, null, 2)}\n`);
console.log(
  `已生成 ${provinces.length} 个省级地区、${provinces.reduce((sum, row) => sum + row.cities.length, 0)} 个市级选项`,
);
