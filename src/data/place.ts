export function shortProvinceName(name: string) {
  return name
    .replace(/维吾尔自治区$/u, "")
    .replace(/壮族自治区$/u, "")
    .replace(/回族自治区$/u, "")
    .replace(/特别行政区$/u, "")
    .replace(/自治区$/u, "")
    .replace(/(省|市)$/u, "");
}

export type ProvincePlace = {
  province: string;
  shortName: string;
  lat: number;
  lng: number;
};

const CENTERS: Record<string, [number, number]> = {
  北京: [39.9, 116.4],
  天津: [39.12, 117.2],
  河北: [38.04, 114.51],
  山西: [37.87, 112.55],
  内蒙古: [40.82, 111.77],
  辽宁: [41.81, 123.43],
  吉林: [43.82, 125.32],
  黑龙江: [45.76, 126.64],
  上海: [31.23, 121.47],
  江苏: [32.06, 118.8],
  浙江: [30.27, 120.15],
  安徽: [31.86, 117.28],
  福建: [26.08, 119.3],
  江西: [28.68, 115.86],
  山东: [36.67, 117.0],
  河南: [34.76, 113.65],
  湖北: [30.59, 114.3],
  湖南: [28.23, 112.94],
  广东: [23.13, 113.26],
  广西: [22.82, 108.37],
  海南: [20.02, 110.35],
  重庆: [29.56, 106.55],
  四川: [30.67, 104.07],
  贵州: [26.6, 106.71],
  云南: [25.04, 102.71],
  西藏: [29.65, 91.12],
  陕西: [34.34, 108.94],
  甘肃: [36.06, 103.83],
  青海: [36.62, 101.78],
  宁夏: [38.47, 106.27],
  新疆: [43.83, 87.62],
  香港: [22.32, 114.17],
  澳门: [22.2, 113.55],
  台湾: [25.03, 121.57],
};

export function provincePlace(shortName: string): ProvincePlace {
  const [lat, lng] = CENTERS[shortName] || [35.2, 104.2];
  return { province: shortName, shortName, lat, lng };
}
