import { CssBaseline, ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import App from './App'
import { theme } from './theme'

const queryClient = new QueryClient()

describe('App', () => {
  it('renders study controls and deck stats', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <App />
        </ThemeProvider>
      </QueryClientProvider>,
    )

    expect(screen.getByText(/Study settings/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Display name/i)).toBeInTheDocument()
    expect(screen.getByText(/Review queue/i)).toBeInTheDocument()
  })
})
