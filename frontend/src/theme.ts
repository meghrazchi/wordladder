import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#ff7a45',
    },
    secondary: {
      main: '#11c5c6',
    },
    background: {
      default: '#050b14',
      paper: '#0c1424',
    },
  },
  shape: {
    borderRadius: 16,
  },
  typography: {
    fontFamily: '"Space Grotesk", "Manrope", "system-ui", "sans-serif"',
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          border: '1px solid #12233f',
          background:
            'linear-gradient(140deg, rgba(12, 20, 36, 0.96), rgba(8, 15, 28, 0.96))',
          boxShadow: '0 18px 60px rgba(0,0,0,0.38)',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          background: 'rgba(7, 12, 22, 0.9)',
          backdropFilter: 'blur(10px)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
        },
      },
    },
  },
})
