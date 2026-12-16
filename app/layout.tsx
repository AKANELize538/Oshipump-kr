import type { Metadata } from 'next';
import './globals.css';

const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const validAdsenseClient = adsenseClient && /^ca-pub-\d{10,20}$/.test(adsenseClient) ? adsenseClient : '';

export const metadata: Metadata = {
  title: 'OshiPump 증권 | 한국 버튜버 모의 거래소',
  description: '토스증권 PC 스타일의 한국 버튜버 모의 거래소 · 100% 가상 포인트 시뮬레이션 (실제 돈·암호화폐 없음)',
  icons: { icon: '/mark.svg' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-theme="light" data-season="christmas">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
        />
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        {validAdsenseClient ? (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${validAdsenseClient}`}
            crossOrigin="anonymous"
          />
        ) : null}
      </head>
      <body>{children}</body>
    </html>
  );
}
