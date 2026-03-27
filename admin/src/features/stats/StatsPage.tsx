import { useState } from 'react';
import {
  Avatar,
  Box,
  Card,
  CardContent,
  LinearProgress,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Cell,
  Legend as RLegend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import BlockIcon from '@mui/icons-material/Block';
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import ShieldIcon from '@mui/icons-material/Shield';
import TimelineIcon from '@mui/icons-material/Timeline';
import RepeatIcon from '@mui/icons-material/Repeat';
import InsightsIcon from '@mui/icons-material/Insights';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import type { StatsResponse } from './types';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

export default function StatsPage() {
  const [signupRange, setSignupRange] = useState<'7d' | '30d'>('7d');
  const [activityRange, setActivityRange] = useState<'7d' | '30d'>('30d');
  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<StatsResponse>('/admin/stats'),
  });

  if (statsQuery.isLoading) return <LoadingState />;
  if (statsQuery.isError) return <ErrorState message={(statsQuery.error as Error).message} />;

  const data = statsQuery.data!;
  const selectedSignups =
    signupRange === '30d' ? data.users.signups30d ?? data.users.signups7d : data.users.signups7d;
  const selectedDays = signupRange === '30d' ? 30 : 7;
  const selectedTitle = selectedDays === 30 ? 'Signups (last 30d)' : 'Signups (last 7d)';
  const selectedActivity =
    activityRange === '7d' ? data.studyAnalytics.activity30d.slice(-7) : data.studyAnalytics.activity30d;
  const totalReviewsInRange = selectedActivity.reduce((sum, row) => sum + row.reviews, 0);
  const totalReviews30d = data.studyAnalytics.activity30d.reduce((sum, row) => sum + row.reviews, 0);

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Users
          </Typography>
          <Stack spacing={1.5}>
            <Box
              sx={{
                display: 'grid',
                gap: 1,
                gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' },
              }}
            >
              {[
                { title: 'Total verified users', value: data.users.total, icon: <PeopleAltIcon />, color: 'primary.main', description: 'Active, non-admin accounts' },
                { title: 'Registrations (last 7d)', value: data.users.signups7dCount ?? data.users.signups7d.reduce((sum, s) => sum + s.count, 0), icon: <PersonAddIcon />, color: 'success.main', description: 'New signups over the last 7 days' },
                {
                  title: 'Registrations (last 30d)',
                  value: data.users.signups30dCount ?? data.users.signupsMonthly?.[data.users.signupsMonthly.length - 1]?.count ?? 0,
                  icon: <PersonAddIcon />,
                  color: 'success.light',
                  description: 'New signups over the last 30 days',
                },
                { title: 'Active', value: data.users.active, icon: <CheckCircleIcon />, color: 'success.dark', description: 'Activated and allowed to sign in' },
                { title: 'Pending verification', value: data.users.pendingVerification, icon: <HourglassTopIcon />, color: 'warning.main', description: 'Awaiting email confirmation' },
                { title: 'Disabled', value: data.users.disabled, icon: <BlockIcon />, color: 'error.main', description: 'Explicitly disabled by admin' },
                { title: 'Incomplete registrations', value: data.users.incompleteRegistrations ?? 0, icon: <ReportProblemIcon />, color: 'warning.dark', description: 'Started signup but didn’t finish' },
                { title: 'Admins', value: data.users.admins, icon: <ShieldIcon />, color: 'info.main', description: 'Accounts with admin privileges' },
              ].map((metric) => (
                <MetricCard
                  key={metric.title}
                  title={metric.title}
                  value={metric.value}
                  icon={metric.icon}
                  color={metric.color}
                  description={metric.description}
                />
              ))}
            </Box>

            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              alignItems={{ xs: 'stretch', md: 'flex-start' }}
              sx={{ width: '100%' }}
            >
              <Box sx={{ flex: 1, minWidth: 260 }}>
                <SignupChart
                  signups={selectedSignups}
                  verified={selectedDays === 7 ? data.users.verified7d : undefined}
                  title={selectedTitle}
                  days={selectedDays}
                  control={
                    <ToggleButtonGroup
                      size="small"
                      value={signupRange}
                      exclusive
                      onChange={(_, value) => value && setSignupRange(value)}
                      sx={{ mb: 1, flexWrap: 'wrap' }}
                    >
                      <ToggleButton value="7d">7d</ToggleButton>
                      <ToggleButton value="30d">30d</ToggleButton>
                    </ToggleButtonGroup>
                  }
                />
              </Box>
              <Box sx={{ flex: 1, minWidth: 260 }}>
                <UserPie
                  title="Status breakdown"
                  active={data.users.active}
                  pending={data.users.pendingVerification}
                  disabled={data.users.disabled}
                />
              </Box>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Study Analytics
          </Typography>
          <Stack spacing={2}>
            <Box
              sx={{
                display: 'grid',
                gap: 1,
                gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' },
              }}
            >
              <MetricCard
                title="Active learners (24h)"
                value={data.studyAnalytics.overview.activeLearners24h}
                icon={<PeopleAltIcon />}
                color="primary.dark"
                description="Distinct authenticated and guest learners"
              />
              <MetricCard
                title="Active learners (7d)"
                value={data.studyAnalytics.overview.activeLearners7d}
                icon={<TimelineIcon />}
                color="primary.main"
                description="Distinct learners active in the last week"
              />
              <MetricCard
                title="Active learners (30d)"
                value={data.studyAnalytics.overview.activeLearners30d}
                icon={<TimelineIcon />}
                color="primary.light"
                description="Distinct learners active in the last 30 days"
              />
              <MetricCard
                title="Completion rate (7d)"
                value={formatPercent(data.studyAnalytics.overview.completionRate7d)}
                icon={<CheckCircleIcon />}
                color="success.main"
                description="Learners with at least one successful review"
              />
              <MetricCard
                title="Pass rate (7d)"
                value={formatPercent(data.studyAnalytics.overview.passRate7d)}
                icon={<InsightsIcon />}
                color="success.dark"
                description="PASS outcomes divided by all review outcomes"
              />
              <MetricCard
                title="Review events (30d)"
                value={totalReviews30d}
                icon={<RepeatIcon />}
                color="secondary.main"
                description="Captured review actions for analytics"
              />
            </Box>

            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
              <Box sx={{ flex: 1, minWidth: 300 }}>
                <StudyActivityChart
                  title={`Study activity (${activityRange})`}
                  rows={selectedActivity}
                  totalReviews={totalReviewsInRange}
                  control={
                    <ToggleButtonGroup
                      size="small"
                      value={activityRange}
                      exclusive
                      onChange={(_, value) => value && setActivityRange(value)}
                      sx={{ mb: 1, flexWrap: 'wrap' }}
                    >
                      <ToggleButton value="7d">7d</ToggleButton>
                      <ToggleButton value="30d">30d</ToggleButton>
                    </ToggleButtonGroup>
                  }
                />
              </Box>
              <Box sx={{ flex: 1, minWidth: 300 }}>
                <RetentionChart rows={data.studyAnalytics.retentionByLevel} />
              </Box>
            </Stack>

            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
              <Box sx={{ flex: 1, minWidth: 300 }}>
                <RankingList
                  title="Hardest words"
                  emptyText="Hardest-word analytics will appear after a few review events are collected."
                  items={data.studyAnalytics.hardestWords.map((item) => ({
                    label: `${item.word} (${item.level}, ${item.languageCode})`,
                    value: formatPercent(item.retryRate),
                    sublabel: `${item.retries} retries across ${item.reviews} reviews`,
                  }))}
                />
              </Box>
              <Box sx={{ flex: 1, minWidth: 300 }}>
                <RankingList
                  title="Most failed cards"
                  emptyText="Most-failed cards will appear after review retries have been recorded."
                  items={data.studyAnalytics.mostFailedCards.map((item) => ({
                    label: `${item.word} (${item.level}, ${item.languageCode})`,
                    value: `${item.retries.toLocaleString()} retries`,
                    sublabel: `${formatPercent(item.retryRate)} retry rate across ${item.reviews} reviews`,
                  }))}
                />
              </Box>
            </Stack>

            <Box sx={{ width: '100%' }}>
              <MiniBars
                title="Language pair usage (last 30d)"
                items={data.studyAnalytics.languagePairs.map((pair) => ({
                  label: `${pair.uiLanguageCode} -> ${pair.learningLanguageCode}`,
                  value: pair.reviews,
                  caption: `${pair.learners.toLocaleString()} learners`,
                }))}
                emptyText="Language-pair analytics will populate after new review events are recorded."
              />
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Vocabulary
          </Typography>
          <Stack spacing={1.5}>
            <MiniBars
              title="By language"
              items={data.vocabulary.byLanguage.map((row) => ({
                label: row.languageCode,
                value: row.count,
              }))}
            />
            <MiniBars
              title="Top sets"
              items={data.sets.topByItems.map((set) => ({
                label: set.name,
                value: set.items,
              }))}
            />
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

function MetricCard({
  title,
  value,
  icon,
  color = 'primary.main',
  description,
}: {
  title: string;
  value: number | string;
  icon?: React.ReactNode;
  color?: string;
  description?: string;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
        {icon && (
          <Avatar
            sx={{
              width: 36,
              height: 36,
              bgcolor: color,
              color: 'common.white',
              fontSize: 18,
            }}
          >
            {icon}
          </Avatar>
        )}
        <Stack spacing={0.3} flex={1}>
          <Typography variant="caption" color="text.secondary">
            <strong>{title}</strong>
          </Typography>
          {description && (
            <Typography variant="caption" color="text.secondary">
              {description}
            </Typography>
          )}
        </Stack>
        <Typography variant="h4" sx={{ ml: 1 }}>
          {typeof value === 'number' ? value.toLocaleString() : value}
        </Typography>
      </Stack>
    </Paper>
  );
}

function UserPie({
  title = 'Users',
  active,
  pending,
  disabled,
}: {
  title?: string;
  active: number;
  pending: number;
  disabled: number;
}) {
  const data = [
    { name: 'Active', value: active, color: '#2e7d32' },
    { name: 'Pending', value: pending, color: '#f9a825' },
    { name: 'Disabled', value: disabled, color: '#b71c1c' },
  ];
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{title}</Typography>
      <Stack direction="row" spacing={2} alignItems="center">
        <Box sx={{ width: 220, height: 180 }}>
          <ResponsiveContainer>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={65} paddingAngle={2}>
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <RTooltip />
            </PieChart>
          </ResponsiveContainer>
        </Box>
        <Stack spacing={0.5}>
          {data.map((entry) => (
            <LegendDot key={entry.name} color={entry.color} label={entry.name} value={entry.value} />
          ))}
        </Stack>
      </Stack>
    </Stack>
  );
}

function SignupChart({
  title,
  signups,
  verified,
  control,
  days = 7,
}: {
  title: string;
  signups: { date: string; count: number }[];
  verified?: { date: string; count: number }[];
  control?: React.ReactNode;
  days?: 7 | 30;
}) {
  const today = new Date();
  const fmt = (date: Date) => date.toISOString().slice(0, 10);
  const lastN = Array.from({ length: days }).map((_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (days - 1 - index));
    return fmt(date);
  });

  const data = lastN.map((date) => ({
    date,
    signups: signups.find((entry) => entry.date === date)?.count ?? 0,
    verified: verified?.find((entry) => entry.date === date)?.count ?? 0,
  }));

  return (
    <Stack spacing={1}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle2">{title}</Typography>
        {control}
      </Stack>
      <Box sx={{ width: '100%', height: 240 }}>
        <ResponsiveContainer>
          <RBarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} />
            <YAxis allowDecimals={false} />
            <RTooltip />
            <RLegend />
            <Bar dataKey="signups" name="Signups" fill="#1976d2" radius={[3, 3, 0, 0]} />
            {verified && <Bar dataKey="verified" name="Verified" fill="#2e7d32" radius={[3, 3, 0, 0]} />}
          </RBarChart>
        </ResponsiveContainer>
      </Box>
    </Stack>
  );
}

function StudyActivityChart({
  title,
  rows,
  totalReviews,
  control,
}: {
  title: string;
  rows: { date: string; reviews: number; activeLearners: number; completedLearners: number }[];
  totalReviews: number;
  control?: React.ReactNode;
}) {
  return (
    <Stack spacing={1}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="subtitle2">{title}</Typography>
          <Typography variant="caption" color="text.secondary">
            {totalReviews.toLocaleString()} review events in the selected range
          </Typography>
        </Box>
        {control}
      </Stack>
      {rows.length ? (
        <Box sx={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <RBarChart data={rows} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} />
              <YAxis allowDecimals={false} />
              <RTooltip />
              <RLegend />
              <Bar dataKey="reviews" name="Reviews" fill="#1976d2" radius={[3, 3, 0, 0]} />
              <Bar dataKey="activeLearners" name="Active learners" fill="#6d4c41" radius={[3, 3, 0, 0]} />
              <Bar dataKey="completedLearners" name="Completed learners" fill="#2e7d32" radius={[3, 3, 0, 0]} />
            </RBarChart>
          </ResponsiveContainer>
        </Box>
      ) : (
        <EmptyAnalytics message="No study activity has been recorded yet." />
      )}
    </Stack>
  );
}

function RetentionChart({
  rows,
}: {
  rows: { level: string; cohortUsers: number; retainedUsers: number; retentionRate: number | null }[];
}) {
  const chartData = rows.map((row) => ({
    level: row.level,
    rate: row.retentionRate ? Number((row.retentionRate * 100).toFixed(1)) : 0,
    cohortUsers: row.cohortUsers,
    retainedUsers: row.retainedUsers,
  }));

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Retention by CEFR level</Typography>
      <Typography variant="caption" color="text.secondary">
        Prior 30-day cohort that returned during the last 7 days
      </Typography>
      {rows.some((row) => row.cohortUsers > 0) ? (
        <Box sx={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <RBarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="level" />
              <YAxis allowDecimals={false} unit="%" />
              <RTooltip
                formatter={(value: number, _name, payload) => [
                  `${value}%`,
                  `${payload?.payload?.retainedUsers ?? 0}/${payload?.payload?.cohortUsers ?? 0} retained`,
                ]}
              />
              <Bar dataKey="rate" name="Retention rate" fill="#8e24aa" radius={[3, 3, 0, 0]} />
            </RBarChart>
          </ResponsiveContainer>
        </Box>
      ) : (
        <EmptyAnalytics message="Retention needs at least two separate periods of review history." />
      )}
    </Stack>
  );
}

function RankingList({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: { label: string; value: string; sublabel?: string }[];
  emptyText: string;
}) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{title}</Typography>
      {items.length ? (
        items.map((item) => (
          <Paper key={item.label} variant="outlined" sx={{ p: 1.25 }}>
            <Stack direction="row" justifyContent="space-between" spacing={2}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {item.label}
                </Typography>
                {item.sublabel && (
                  <Typography variant="caption" color="text.secondary">
                    {item.sublabel}
                  </Typography>
                )}
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {item.value}
              </Typography>
            </Stack>
          </Paper>
        ))
      ) : (
        <EmptyAnalytics message={emptyText} />
      )}
    </Stack>
  );
}

function MiniBars({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: { label: string; value: number; caption?: string }[];
  emptyText?: string;
}) {
  if (!items.length) {
    return <EmptyAnalytics title={title} message={emptyText ?? 'No analytics available yet.'} />;
  }

  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <Stack spacing={0.75}>
      <Typography variant="subtitle2">{title}</Typography>
      {items.map((item) => (
        <Stack key={item.label} spacing={0.25}>
          <Stack direction="row" justifyContent="space-between" spacing={1.5}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap>
                {item.label}
              </Typography>
              {item.caption && (
                <Typography variant="caption" color="text.secondary">
                  {item.caption}
                </Typography>
              )}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {item.value.toLocaleString()}
            </Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (item.value / max) * 100)}
            sx={{ height: 6, borderRadius: 4 }}
          />
        </Stack>
      ))}
    </Stack>
  );
}

function LegendDot({ color, label, value }: { color: string; label: string; value?: number }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Box sx={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: color }} />
      <Typography variant="body2">
        {label}
        {value !== undefined ? `: ${value.toLocaleString()}` : ''}
      </Typography>
    </Stack>
  );
}

function EmptyAnalytics({ title, message }: { title?: string; message: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      {title && (
        <Typography variant="subtitle2" gutterBottom>
          {title}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary">
        {message}
      </Typography>
    </Paper>
  );
}

function formatPercent(value: number | null) {
  if (value === null || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(1)}%`;
}
