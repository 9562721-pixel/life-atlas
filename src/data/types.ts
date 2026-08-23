export type Memory = {
  id: string;
  city: string;
  province: string;
  country: string;
  lat: number;
  lng: number;
  date: string;
  dateLabel: string;
  title: string;
  chapter: string;
  story: string;
  reflection: string;
  tags: string[];
  people: string[];
  emotion: string[];
  cover: string;
  coverOriginal?: string;
  isExample: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MemoryDraft = Partial<Memory> & {
  city: string;
  title: string;
};
