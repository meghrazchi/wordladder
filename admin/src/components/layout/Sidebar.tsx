import {
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import PeopleIcon from '@mui/icons-material/People';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import SettingsIcon from '@mui/icons-material/Settings';
import QuizIcon from '@mui/icons-material/Quiz';
import type { ViewKey } from '../../app/routes';
import React from 'react';

const items: { label: string; value: ViewKey; icon: React.ReactElement }[] = [
  { label: 'Overview', value: 'stats', icon: <DashboardIcon /> },
  { label: 'Users', value: 'users', icon: <PeopleIcon /> },
  { label: 'Moderation', value: 'moderation', icon: <FactCheckIcon /> },
  { label: 'Vocabulary', value: 'vocab', icon: <LibraryBooksIcon /> },
  { label: 'Quiz', value: 'quizStats', icon: <QuizIcon /> },
  { label: 'Settings', value: 'settings', icon: <SettingsIcon /> },
];

type Props = { view: ViewKey; setView: (v: ViewKey) => void; close?: () => void };

export function Sidebar({ view, setView, close }: Props) {
  return (
    <Box
      sx={{
        width: 240,
        bgcolor: (theme) => theme.palette.primary.main,
        color: (theme) => theme.palette.primary.contrastText,
        height: '100%',
        overflowY: 'auto',
      }}
    >
      <List>
        {items.map((item) => (
          <ListItemButton
            key={item.value}
            selected={view === item.value}
            onClick={() => {
              setView(item.value);
              close?.();
            }}
            sx={{
              color: 'inherit',
              '&.Mui-selected': {
                bgcolor: (theme) => theme.palette.primary.dark,
                color: (theme) => theme.palette.primary.contrastText,
              },
              '&:hover': { bgcolor: (theme) => theme.palette.primary.dark },
            }}
          >
            <ListItemIcon
              sx={{
                color: (theme) => theme.palette.primary.contrastText,
                minWidth: 36,
              }}
            >
              {item.icon}
            </ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
}
