import { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

type QuizStatsResponse = {
  overview: {
    totalAttempts: number;
    completedAttempts: number;
    attempts24h: number;
    attempts7d: number;
    completionRate: number | null;
    averageScore: number | null;
    averageAccuracy: number | null;
    averageDurationSec: number | null;
  };
  byMode: { mode: string; count: number }[];
  byLevel: { level: string; count: number }[];
  topUsers: {
    userId: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    attempts: number;
    avgScore: number | null;
    avgAccuracy: number | null;
  }[];
};

type QuizResultsResponse = {
  total: number;
  items: {
    id: string;
    userId: string;
    userEmail: string;
    firstName?: string | null;
    lastName?: string | null;
    level: string;
    mode: string;
    questionCount: number;
    answeredCount: number;
    correctCount: number;
    score: number;
    accuracy: number;
    status: string;
    durationSec?: number | null;
    startedAt: string;
    finishedAt?: string | null;
  }[];
};

const PAGE_SIZE = 20;

export default function QuizStatsPage() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [mode, setMode] = useState('');

  const statsQuery = useQuery({
    queryKey: ['admin', 'quiz', 'stats'],
    queryFn: () => api<QuizStatsResponse>('/admin/quizzes/stats'),
  });

  const resultsQuery = useQuery({
    queryKey: ['admin', 'quiz', 'results', page, query, level, mode],
    queryFn: () => {
      const search = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (query.trim()) search.set('q', query.trim());
      if (level) search.set('level', level);
      if (mode) search.set('mode', mode);
      return api<QuizResultsResponse>(`/admin/quizzes/results?${search.toString()}`);
    },
  });

  if (statsQuery.isLoading || resultsQuery.isLoading) return <LoadingState />;
  if (statsQuery.isError) return <ErrorState message={(statsQuery.error as Error).message} />;
  if (resultsQuery.isError) return <ErrorState message={(resultsQuery.error as Error).message} />;

  const stats = statsQuery.data!;
  const results = resultsQuery.data!;
  const totalPages = Math.max(1, Math.ceil(results.total / PAGE_SIZE));

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Quiz Overview
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
            <Chip label={`Total attempts: ${stats.overview.totalAttempts}`} />
            <Chip label={`Completed: ${stats.overview.completedAttempts}`} color="success" />
            <Chip label={`Attempts (24h): ${stats.overview.attempts24h}`} color="primary" />
            <Chip label={`Attempts (7d): ${stats.overview.attempts7d}`} color="primary" />
            <Chip
              label={`Completion rate: ${
                stats.overview.completionRate == null
                  ? '—'
                  : `${Math.round(stats.overview.completionRate * 100)}%`
              }`}
            />
            <Chip
              label={`Average score: ${
                stats.overview.averageScore == null
                  ? '—'
                  : `${Math.round(stats.overview.averageScore)}%`
              }`}
            />
            <Chip
              label={`Average accuracy: ${
                stats.overview.averageAccuracy == null
                  ? '—'
                  : `${Math.round(stats.overview.averageAccuracy * 100)}%`
              }`}
            />
            <Chip
              label={`Avg duration: ${
                stats.overview.averageDurationSec == null
                  ? '—'
                  : `${Math.round(stats.overview.averageDurationSec)}s`
              }`}
            />
          </Stack>

          <Box mt={2}>
            <Typography variant="subtitle2" gutterBottom>
              By mode
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {stats.byMode.map((row) => (
                <Chip key={row.mode} label={`${row.mode}: ${row.count}`} variant="outlined" />
              ))}
            </Stack>
          </Box>

          <Box mt={2}>
            <Typography variant="subtitle2" gutterBottom>
              By level
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {stats.byLevel.map((row) => (
                <Chip key={row.level} label={`${row.level}: ${row.count}`} variant="outlined" />
              ))}
            </Stack>
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Top users
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>User</TableCell>
                <TableCell>Email</TableCell>
                <TableCell align="right">Attempts</TableCell>
                <TableCell align="right">Avg score</TableCell>
                <TableCell align="right">Avg accuracy</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {stats.topUsers.map((row) => (
                <TableRow key={row.userId}>
                  <TableCell>{[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}</TableCell>
                  <TableCell>{row.email}</TableCell>
                  <TableCell align="right">{row.attempts}</TableCell>
                  <TableCell align="right">
                    {row.avgScore == null ? '—' : `${Math.round(row.avgScore)}%`}
                  </TableCell>
                  <TableCell align="right">
                    {row.avgAccuracy == null ? '—' : `${Math.round(row.avgAccuracy * 100)}%`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            All quiz results
          </Typography>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} mb={2}>
            <TextField
              size="small"
              label="Search user"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
            <TextField
              size="small"
              label="Level"
              placeholder="A1, B2..."
              value={level}
              onChange={(event) => {
                setLevel(event.target.value.toUpperCase());
                setPage(1);
              }}
            />
            <TextField
              size="small"
              label="Mode"
              placeholder="TYPE_WORD..."
              value={mode}
              onChange={(event) => {
                setMode(event.target.value.toUpperCase());
                setPage(1);
              }}
            />
          </Stack>

          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>User</TableCell>
                <TableCell>Mode</TableCell>
                <TableCell>Level</TableCell>
                <TableCell align="right">Correct</TableCell>
                <TableCell align="right">Score</TableCell>
                <TableCell align="right">Accuracy</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Started</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {results.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Stack>
                      <Typography variant="body2">
                        {[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {row.userEmail}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{row.mode}</TableCell>
                  <TableCell>{row.level}</TableCell>
                  <TableCell align="right">
                    {row.correctCount}/{row.questionCount}
                  </TableCell>
                  <TableCell align="right">{row.score}%</TableCell>
                  <TableCell align="right">{Math.round(row.accuracy * 100)}%</TableCell>
                  <TableCell>{row.status}</TableCell>
                  <TableCell>{new Date(row.startedAt).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Stack direction="row" spacing={1} mt={2} alignItems="center" justifyContent="space-between">
            <Typography variant="caption" color="text.secondary">
              Page {page} of {totalPages} • {results.total} total attempts
            </Typography>
            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant="outlined"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Prev
              </Button>
              <Button
                size="small"
                variant="outlined"
                disabled={page >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              >
                Next
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
