export type RootStackParamList = {
  Reader: undefined;
  Search: undefined;
  OriginalStudy: {
    bookIndex: number;
    chapter: number;
    section: number;
    initialStrong?: { testament: 0 | 1; sn: string };
  };
  EmphasisEditor: {
    bookIndex: number;
    chapter: number;
    section: number;
    flag: number;
    content: string;
    version: string;
  };
  Notes: {
    filterBookIndex?: number;
    filterChapter?: number;
    filterSection?: number;
    createFor?: {
      bookIndex: number;
      chapter: number;
      section: number;
      flag: number;
      verseText: string;
      version: string;
    };
  } | undefined;
  ReadingPlan: undefined;
  ReadingPlanDay: {
    roundId: number;
    day: number;
    planType: 0 | 1;
    ot: number;
  };
  BookInfo: {
    bookIndex: number;
    initialTab: 'intro' | 'outline';
  };
  Maps: undefined;
  MapViewer: {
    mapId: string;
  };
  More: undefined;
  Backup: undefined;
  Privacy: undefined;
};
