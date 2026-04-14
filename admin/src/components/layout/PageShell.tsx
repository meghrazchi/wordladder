import { useState } from 'react';
import { Drawer, Box } from '@mui/material';
import type { ViewKey } from '../../app/routes';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

type Props = {
  view: ViewKey;
  setView: (v: ViewKey) => void;
  loggedIn: boolean;
  onLogout: () => void;
  children: React.ReactNode;
};

export function PageShell({ view, setView, loggedIn, onLogout, children }: Props) {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <>
      <TopBar loggedIn={loggedIn} onMenu={() => setNavOpen(true)} onLogout={onLogout} />

      {loggedIn && (
        <Drawer
          variant="temporary"
          open={navOpen}
          onClose={() => setNavOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ display: { xs: 'block', md: 'none' } }}
        >
          <Sidebar view={view} setView={setView} close={() => setNavOpen(false)} />
        </Drawer>
      )}

      <Box
        sx={{
          py: 0,
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'stretch', md: 'flex-start' },
          minHeight: 'calc(100vh - 64px)',
          height: { xs: 'auto', md: 'calc(100vh - 64px)' },
          width: '100%',
        }}
      >
        {loggedIn && (
          <Box
            sx={{
              width: 240,
              display: { xs: 'none', md: 'block' },
              flexShrink: 0,
              height: '100%',
              minHeight: '100%',
            }}
          >
            <Sidebar view={view} setView={setView} />
          </Box>
        )}
        <Box sx={{ flex: 1, p: { xs: 2, md: 3 }, width: '100%' }}>{children}</Box>
      </Box>
    </>
  );
}
