import { useEffect, useState } from 'react';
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
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import type { StatsResponse } from './types';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

export default function StatsPage() {
  const [signupRange, setSignupRange] = useState<'7d' | '30d'>('7d');
  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<StatsResponse>('/admin/stats'),
  });

  const data = statsQuery.data!;
  const has30d = Boolean(data?.users.signups30d && data.users.signups30d.length);

  if (statsQuery.isLoading) return <LoadingState />;
  if (statsQuery.isError) return <ErrorState message={(statsQuery.error as Error).message} />;

  const selectedSignups =
    signupRange === '30d' ? data.users.signups30d ?? data.users.signups7d : data.users.signups7d;
  const selectedDays = signupRange === '30d' ? 30 : 7;
  const selectedTitle = selectedDays === 30 ? 'Signups (last 30d)' : 'Signups (last 7d)';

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
              ].map((m) => (
                <MetricCard key={m.title} title={m.title} value={m.value} icon={m.icon} color={m.color} description={m.description} />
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
                      onChange={(_, val) => val && setSignupRange(val)}
                      sx={{ mb: 1, flexWrap: 'wrap' }}
                    >
                      <ToggleButton value="7d">7d</ToggleButton>
                      <ToggleButton value="30d">
                        30d
                      </ToggleButton>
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
          <Typography variant="h6" gutterBottom>
            Vocabulary
          </Typography>
          <Stack spacing={1.5}>
            <MiniBars title="By language" items={data.vocabulary.byLanguage.map((r) => ({ label: r.languageCode, value: r.count }))} />
            <MiniBars title="Top sets" items={data.sets.topByItems.map((s) => ({ label: s.name, value: s.items }))} />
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

function UserPie({ title = 'Users', active, pending, disabled }: { title?: string; active: number; pending: number; disabled: number }) {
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
          {data.map((d) => (
            <LegendDot key={d.name} color={d.color} label={d.name} value={d.value} />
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
  // Build last N calendar days (inclusive today) to ensure empty days show as zero
  const today = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const lastN = Array.from({ length: days })
    .map((_, idx) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (days - 1 - idx));
      return fmt(d);
    });

  const data = lastN.map((date) => ({
    date,
    signups: signups.find((s) => s.date === date)?.count ?? 0,
    verified: verified?.find((v) => v.date === date)?.count ?? 0,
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
            <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} />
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

function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <Stack direction="row" justifyContent="space-between">
      <Typography>{label}</Typography>
      <Typography variant="body2" color="text.secondary">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </Typography>
    </Stack>
  );
}

function MiniBars({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <Stack spacing={0.75}>
      <Typography variant="subtitle2">{title}</Typography>
      {items.map((i) => (
        <Stack key={i.label} spacing={0.25}>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="body2">{i.label}</Typography>
            <Typography variant="caption" color="text.secondary">
              {i.value.toLocaleString()}
            </Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (i.value / max) * 100)}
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
