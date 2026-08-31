export type Retrospection = {
  id: string;
  writtenAt: string;
  text: string;
};

export type Memory = {
  id: string;
  city: string;
  cityCode?: string;
  province: string;
  provinceCode?: string;
  country: string;
  lat: number;
  lng: number;
  date: string;
  dateLabel: string;
  title: string;
  oneLine: string;
  chapter: string;
  story: string;
  reflection: string;
  subjectiveEvaluation: string;
  evaluationReason: string;
  selfState: string;
  tags: string[];
  people: string[];
  emotion: string[];
  cover: string;
  coverOriginal?: string;
  retrospections: Retrospection[];
  isExample: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MemoryDraft = Partial<Memory> & {
  city: string;
  title: string;
};
