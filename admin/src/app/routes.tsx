import React, { ReactElement } from 'react';
import StatsPage from '../features/stats/StatsPage';
import UsersPage from '../features/users/UsersPage';
import ModerationPage from '../features/moderation/ModerationPage';
import VocabPage from '../features/vocab/VocabPage';
import VocabEditPage from '../features/vocab/VocabEditPage';
import VocabAddPage from '../features/vocab/VocabAddPage';
import VocabSetsPage from '../features/vocab/VocabSetsPage';
import VocabSetEditPage from '../features/vocab/VocabSetEditPage';
import SettingsPage from '../features/settings/SettingsPage';
import QuizStatsPage from '../features/quiz/QuizStatsPage';

export type ViewKey =
  | 'stats'
  | 'users'
  | 'moderation'
  | 'vocab'
  | 'vocabEdit'
  | 'vocabAdd'
  | 'vocabSets'
  | 'vocabSetEdit'
  | 'settings'
  | 'quizStats';

export const routes: Record<ViewKey, { label: string; component: ReactElement }> = {
  stats: { label: 'Overview', component: <StatsPage /> },
  users: { label: 'Users', component: <UsersPage /> },
  moderation: { label: 'Moderation', component: <ModerationPage /> },
  vocab: { label: 'Vocabulary', component: <VocabPage /> },
  vocabEdit: { label: 'Edit Vocabulary', component: <VocabEditPage /> },
  vocabAdd: { label: 'Add Vocabulary', component: <VocabAddPage /> },
  vocabSets: { label: 'Manage Sets', component: <VocabSetsPage /> },
  vocabSetEdit: { label: 'Edit Set', component: <VocabSetEditPage /> },
  settings: { label: 'Settings', component: <SettingsPage /> },
  quizStats: { label: 'Quiz', component: <QuizStatsPage /> },
};
