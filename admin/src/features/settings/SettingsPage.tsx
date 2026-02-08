import { Paper, Typography } from '@mui/material';

export default function SettingsPage() {
  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        Settings
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Settings panel coming soon.
      </Typography>
    </Paper>
  );
}
