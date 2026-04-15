import { CssBaseline, ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { theme } from './theme'

const queryClient = new QueryClient()

describe('App', () => {
  it('renders study controls and deck stats', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <MemoryRouter>
            <App />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    expect(screen.getByText(/Wort Ladder|Word Ladder/i)).toBeInTheDocument()
    expect(screen.getByText(/Review queue/i)).toBeInTheDocument()
  })
})
