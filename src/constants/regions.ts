export interface ProvinceDef {
  code: string;
  name: string;
  short: string;
}

export const KR_PROVINCES: ProvinceDef[] = [
  { code: '11', name: '서울특별시', short: '서울' },
  { code: '21', name: '부산광역시', short: '부산' },
  { code: '22', name: '대구광역시', short: '대구' },
  { code: '23', name: '인천광역시', short: '인천' },
  { code: '24', name: '광주광역시', short: '광주' },
  { code: '25', name: '대전광역시', short: '대전' },
  { code: '26', name: '울산광역시', short: '울산' },
  { code: '29', name: '세종특별자치시', short: '세종' },
  { code: '31', name: '경기도', short: '경기' },
  { code: '32', name: '강원특별자치도', short: '강원' },
  { code: '33', name: '충청북도', short: '충북' },
  { code: '34', name: '충청남도', short: '충남' },
  { code: '35', name: '전북특별자치도', short: '전북' },
  { code: '36', name: '전라남도', short: '전남' },
  { code: '37', name: '경상북도', short: '경북' },
  { code: '38', name: '경상남도', short: '경남' },
  { code: '39', name: '제주특별자치도', short: '제주' },
];

const BY_CODE = new Map(KR_PROVINCES.map((p) => [p.code, p]));
export const provinceName = (code?: string) => (code ? BY_CODE.get(code)?.name ?? (code === '99' ? '기타' : code) : '전국');
export const provinceShort = (code?: string) => (code ? BY_CODE.get(code)?.short ?? (code === '99' ? '기타' : code) : '전국');
