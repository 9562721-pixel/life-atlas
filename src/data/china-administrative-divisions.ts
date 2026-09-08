import catalogueJson from "./china-administrative-divisions.generated.json" with { type: "json" };

export type AdministrativePlace = {
  code: string;
  name: string;
  lat: number;
  lng: number;
};

export type AdministrativeProvince = AdministrativePlace & {
  cities: AdministrativePlace[];
};

type AdministrativeCatalogue = {
  schemaVersion: number;
  source: {
    repository: string;
    commit: string;
    purpose: string;
  };
  provinces: AdministrativeProvince[];
};

export type AdministrativeLocation = {
  provinceCode: string;
  province: string;
  cityCode: string;
  city: string;
  lat: number;
  lng: number;
};

export const CHINA_ADMINISTRATIVE_CATALOGUE = catalogueJson as AdministrativeCatalogue;
export const CHINA_PROVINCES = CHINA_ADMINISTRATIVE_CATALOGUE.provinces;

const provinceByCode = new Map(CHINA_PROVINCES.map((province) => [province.code, province]));

function normalizedName(value: string) {
  return value
    .trim()
    .replace(/特别行政区$/u, "")
    .replace(/[省市]$/u, "")
    .replace(/(?:壮族|回族|维吾尔|藏族|蒙古族)?自治区$/u, "")
    .replace(
      /(?:白族|藏族|彝族|苗族|侗族|傣族|景颇族|傈僳族|回族|羌族|蒙古族|朝鲜族|土家族|布依族|哈尼族|哈萨克|柯尔克孜|蒙古|黎族)?自治州$/u,
      "",
    )
    .replace(/地区$/u, "")
    .replace(/盟$/u, "");
}

function findUnique<T>(rows: T[], matches: (row: T) => boolean) {
  const found = rows.filter(matches);
  return found.length === 1 ? found[0] : undefined;
}

export function findProvince(value: string | undefined, code?: string) {
  if (code && provinceByCode.has(code)) return provinceByCode.get(code);
  const query = normalizedName(value || "");
  if (!query) return undefined;
  return findUnique(CHINA_PROVINCES, (province) => normalizedName(province.name) === query);
}

export function citiesForProvince(provinceCode: string) {
  return provinceByCode.get(provinceCode)?.cities || [];
}

export function findCity(provinceCode: string, value: string | undefined, code?: string) {
  const cities = citiesForProvince(provinceCode);
  if (code) {
    const coded = cities.find((city) => city.code === code);
    if (coded) return coded;
  }
  const query = normalizedName(value || "");
  if (!query) return undefined;
  return findUnique(cities, (city) => {
    const candidate = normalizedName(city.name);
    return candidate === query || (query.length >= 2 && candidate.startsWith(query));
  });
}

export function resolveAdministrativeLocation(input: {
  province?: string;
  provinceCode?: string;
  city?: string;
  cityCode?: string;
}): AdministrativeLocation | null {
  const province = findProvince(input.province, input.provinceCode);
  if (!province) return null;
  const city = findCity(province.code, input.city, input.cityCode);
  if (!city) return null;
  return {
    provinceCode: province.code,
    province: province.name,
    cityCode: city.code,
    city: city.name,
    lat: city.lat,
    lng: city.lng,
  };
}

export function resolvePlaceLocation(input: {
  province?: string;
  provinceCode?: string;
  city?: string;
  cityCode?: string;
}): AdministrativeLocation | null {
  const province = findProvince(input.province, input.provinceCode);
  if (!province) return null;
  const city = findCity(province.code, input.city, input.cityCode);
  if (city) {
    return {
      provinceCode: province.code,
      province: province.name,
      cityCode: city.code,
      city: city.name,
      lat: city.lat,
      lng: city.lng,
    };
  }
  return {
    provinceCode: province.code,
    province: province.name,
    cityCode: "",
    city: "",
    lat: province.lat,
    lng: province.lng,
  };
}

export function isValidAdministrativeLocation(input: {
  province?: string;
  provinceCode?: string;
  city?: string;
  cityCode?: string;
}) {
  return Boolean(resolveAdministrativeLocation(input));
}
