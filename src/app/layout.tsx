import type { Metadata } from 'next';
import { InstallAppPrompt } from '@/components/install-app-prompt';
import { AuthProvider } from '@/components/auth-provider';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import './globals.css';

export const metadata: Metadata = {
  title: 'DREAM | تجارة إكسسوارات المحمول بالجملة',
  description: 'منصة DREAM لتجار الجملة وموزعي إكسسوارات المحمول.',
  applicationName: 'DREAM',
  appleWebApp: { capable: true, title: 'DREAM', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: '/favicon.ico', sizes: '32x32' }, { url: '/icon.png', sizes: '512x512', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" data-scroll-behavior="smooth"><body><AuthProvider>{children}<MobileBottomNav/></AuthProvider><InstallAppPrompt/></body></html>;
}
