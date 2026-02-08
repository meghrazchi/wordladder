import { AppBar, Toolbar, Typography, IconButton, Button } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';

type Props = { loggedIn: boolean; onMenu: () => void; onLogout: () => void };

export function TopBar({ loggedIn, onMenu, onLogout }: Props) {
  return (
    <AppBar position="static" color="primary">
      <Toolbar sx={{ gap: 2 }}>
        {loggedIn && (
          <IconButton color="inherit" edge="start" onClick={onMenu} sx={{ display: { md: 'none' } }}>
            <MenuIcon />
          </IconButton>
        )}
        <Typography variant="h6" sx={{ flexGrow: 1 }}>
          Wort Ladder · Admin
        </Typography>
        {loggedIn && (
          <Button color="inherit" startIcon={<LogoutIcon />} onClick={onLogout}>
            Sign out
          </Button>
        )}
      </Toolbar>
    </AppBar>
  );
}
