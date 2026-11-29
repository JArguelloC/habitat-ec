export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  'https://habitat-ec-backend-e9h5dndpcuhseqc8.chilecentral-01.azurewebsites.net/api/v1';

// Paleta oficial Hábitat EC ("Oro Campestre & Lino")
export const COLORS = {
  background: '#F9F8F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F1EFE9',
  text: '#242523',
  textMuted: '#6B6A65',
  primary: '#8C733E',
  primarySoft: '#CBB279',
  secondary: '#6E7A6E',
  border: '#E4DFD3',
  success: '#2E6930',
  successBg: '#EBF5EC',
  warning: '#A16207',
  warningBg: '#FEF6E7',
  danger: '#B91C1C',
  dangerBg: '#FEECEC',
} as const;
