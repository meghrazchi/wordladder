import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import { Button } from '@mui/material';

type Props = {
  label?: string;
  onClick?: () => void;
  sx?: any;
};

export default function BackButton({ label = 'Back', onClick, sx }: Props) {
  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<ArrowBackIosNewIcon fontSize="small" />}
      onClick={onClick}
      sx={sx}
    >
      {label}
    </Button>
  );
}
