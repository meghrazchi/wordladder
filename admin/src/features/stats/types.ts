export type StatsResponse = {
  users: {
    total: number;
    active: number;
    pendingVerification: number;
    disabled: number;
    admins: number;
    signups7dCount?: number;
    signups30dCount?: number;
    signups7d: { date: string; count: number }[];
    signups30d?: { date: string; count: number }[];
    signupsMonthly?: { month: string; count: number }[];
    verified7d?: { date: string; count: number }[];
    incompleteRegistrations?: number;
  };
  vocabulary: {
    total: number;
    new7d: number;
    byLanguage: { languageCode: string; count: number }[];
  };
  reviews: {
    last24h: number;
    last7d: number;
    successRate7d: number | null;
    activeReviewers24h: number;
  };
  studyAnalytics: {
    overview: {
      activeLearners24h: number;
      activeLearners7d: number;
      activeLearners30d: number;
      completionRate7d: number | null;
      passRate7d: number | null;
    };
    activity30d: {
      date: string;
      reviews: number;
      activeLearners: number;
      completedLearners: number;
    }[];
    hardestWords: {
      vocabularyId: string;
      word: string;
      level: string;
      languageCode: string;
      reviews: number;
      retries: number;
      retryRate: number;
    }[];
    mostFailedCards: {
      vocabularyId: string;
      word: string;
      level: string;
      languageCode: string;
      reviews: number;
      retries: number;
      retryRate: number;
    }[];
    retentionByLevel: {
      level: string;
      cohortUsers: number;
      retainedUsers: number;
      retentionRate: number | null;
    }[];
    languagePairs: {
      uiLanguageCode: string;
      learningLanguageCode: string;
      reviews: number;
      learners: number;
    }[];
  };
  verifications: { sent7d: number; verified7d: number; pending: number };
  sets: { total: number; topByItems: { setId: string; name: string; items: number }[] };
  generatedAt: string;
};
