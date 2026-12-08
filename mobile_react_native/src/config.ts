export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  'https://habitat-ec-backend-e9h5dndpcuhseqc8.chilecentral-01.azurewebsites.net/api/v1';

// Paletas oficiales Hábitat EC ("Oro Campestre & Lino" / "Noche & Oro") sincronizadas con Web
export const LIGHT_COLORS = {
  background: '#F4F1EA',
  surface: '#FFFFFF',
  surfaceMuted: '#EFECE3',
  text: '#141A17',
  textMuted: '#6B6A65',
  primary: '#8C733E',
  primarySoft: '#CBB279',
  secondary: '#5B8C77',
  border: '#E3DED4',
  success: '#2E6930',
  successBg: '#EBF5EC',
  warning: '#A16207',
  warningBg: '#FEF6E7',
  danger: '#B91C1C',
  dangerBg: '#FEECEC',
  purple: '#7E22CE',
  purpleBg: '#F3E8FF',
  sky: '#0369A1',
  skyBg: '#E0F2FE',
  activeRoomBg: '#FDFBF5',
} as const;

export const DARK_COLORS = {
  background: '#110E09',
  surface: '#1B1710',
  surfaceMuted: '#252016',
  text: '#F2EFE8',
  textMuted: '#A7A39A',
  primary: '#C5A059',
  primarySoft: '#A6803A',
  secondary: '#BAD095',
  border: '#2B2518',
  success: '#4ADE80',
  successBg: '#12261A',
  warning: '#FBBF24',
  warningBg: '#2B200B',
  danger: '#F87171',
  dangerBg: '#2D1414',
  purple: '#D8B4FE',
  purpleBg: '#251738',
  sky: '#38BDF8',
  skyBg: '#102433',
  activeRoomBg: '#262014',
} as const;

export interface AppColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  secondary: string;
  border: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  purple: string;
  purpleBg: string;
  sky: string;
  skyBg: string;
  activeRoomBg: string;
}

export const COLORS = LIGHT_COLORS;
