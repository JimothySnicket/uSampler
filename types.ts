export type StemTag = 'vocals' | 'instrumental';

export interface Sample {
  id: string;
  name: string;
  duration: string;
  size: string;
  waveform: number[];
  tags: string[];

  // Real Audio Props
  url?: string;
  buffer?: AudioBuffer;
  blob?: Blob;
  trimStart?: number;
  trimEnd?: number;

  // v2 metadata
  stemTag?: StemTag;
  normalized?: boolean;
}

export interface Region {
  start: number; // 0-1 percentage
  end: number;   // 0-1 percentage
}
