import React, { ReactElement } from 'react';
import StatsPage from '../features/stats/StatsPage';
import UsersPage from '../features/users/UsersPage';
import VocabPage from '../features/vocab/VocabPage';
import VocabEditPage from '../features/vocab/VocabEditPage';
import VocabAddPage from '../features/vocab/VocabAddPage';
import VocabSetsPage from '../features/vocab/VocabSetsPage';
import VocabSetEditPage from '../features/vocab/VocabSetEditPage';
import SettingsPage from '../features/settings/SettingsPage';

export type ViewKey = 'stats' | 'users' | 'vocab' | 'vocabEdit' | 'vocabAdd' | 'vocabSets' | 'vocabSetEdit' | 'settings';

export const routes: Record<ViewKey, { label: string; component: ReactElement }> = {
  stats: { label: 'Overview', component: <StatsPage /> },
  users: { label: 'Users', component: <UsersPage /> },
  vocab: { label: 'Vocabulary', component: <VocabPage /> },
  vocabEdit: { label: 'Edit Vocabulary', component: <VocabEditPage /> },
  vocabAdd: { label: 'Add Vocabulary', component: <VocabAddPage /> },
  vocabSets: { label: 'Manage Sets', component: <VocabSetsPage /> },
  vocabSetEdit: { label: 'Edit Set', component: <VocabSetEditPage /> },
  settings: { label: 'Settings', component: <SettingsPage /> },
};
