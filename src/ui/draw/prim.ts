export interface Prim {
  k: 'f' | 's';
  d: string;
  w?: number;
  cut?: boolean;
  top?: boolean;
  fine?: boolean;
  bold?: boolean;
  tr?: string;
  op?: number;
  evenodd?: boolean;
  dash?: string;
  cap?: string;
  ink?: 'gold' | 'green' | 'blue' | 'storm' | 'rubric';
}
