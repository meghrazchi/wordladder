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
  verifications: { sent7d: number; verified7d: number; pending: number };
  sets: { total: number; topByItems: { setId: string; name: string; items: number }[] };
  generatedAt: string;
};
