/**
 * Adjustable design tokens derived from the reference POS billing interface.
 * Values estimated from the straight-on reconstruction of the mobile screens
 * and centralized here for consistent refinement.
 */
export const POS_TOKENS = {
  colors: {
    background: '#FFFFFF',
    surface: '#F7F7FC',
    surfaceSubtle: '#F3F4FA',
    primaryBlue: '#3546FF',
    primaryBlueHover: '#2838EB',
    primaryBluePressed: '#1F2ED6',
    paleLavender: '#ECECFA',
    lavenderIconTint: '#4854E8',
    primaryText: '#20212B',
    secondaryText: '#8C8D9D',
    separator: '#ECEEF5',
    danger: '#E11D48',
    success: '#16A34A',
    landingBg: '#F9F9FB',
  },
  typeScale: {
    metadata: '11px',
    caption: '12px',
    body: '14px',
    rowTitle: '14.5px',
    screenTitle: '17px',
    invoiceTotal: '28px',
  },
  radii: {
    rowIcon: '10px',
    chip: '10px',
    input: '10px',
    pill: '9999px',
  },
} as const;
