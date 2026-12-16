'use client';
import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
  }
}

const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const VALID_CLIENT = ADSENSE_CLIENT && /^ca-pub-\d{10,20}$/.test(ADSENSE_CLIENT) ? ADSENSE_CLIENT : '';

export function AdSlot({
  slot,
  format = 'card',
  label = 'Sponsored',
  className = '',
}: {
  slot?: string;
  format?: 'horizontal' | 'card';
  label?: string;
  className?: string;
}) {
  const pushedRef = useRef(false);
  const validSlot = slot && /^\d{6,20}$/.test(slot) ? slot : '';
  const live = Boolean(VALID_CLIENT && validSlot);

  useEffect(() => {
    if (!live || pushedRef.current) return;
    pushedRef.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {}
  }, [live, validSlot]);

  return (
    <aside
      className={`toss-card toss-ad-wrap toss-ad-${format}${className ? ' ' + className : ''}`}
      aria-label="광고"
    >
      <div className="toss-ad-head">
        <span className="toss-ad-pill">AD</span>
        <span className="toss-muted-xs">{label}</span>
      </div>
      {live ? (
        <ins
          className="adsbygoogle"
          style={{ display: 'block' }}
          data-ad-client={VALID_CLIENT}
          data-ad-slot={validSlot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        <div className="toss-ad-placeholder">
          <b>Google AdSense 광고 영역</b>
          <small>
            <code>NEXT_PUBLIC_ADSENSE_CLIENT</code> 설정 시 실제 광고가 표시됩니다
          </small>
        </div>
      )}
    </aside>
  );
}
