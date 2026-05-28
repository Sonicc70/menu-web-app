import { useEffect, useRef } from 'react';
import Swiper from 'swiper';
import { FreeMode, Mousewheel } from 'swiper/modules';

interface SwipeableTabsProps {
  children: React.ReactNode;
  itemCount: number;
}

export function SwipeableTabs({ children, itemCount }: SwipeableTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const swiperRef = useRef<Swiper | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (swiperRef.current) {
      swiperRef.current.destroy(true, true);
      swiperRef.current = null;
    }
    swiperRef.current = new Swiper(containerRef.current, {
      modules: [FreeMode, Mousewheel],
      slidesPerView: 'auto',
      freeMode: { enabled: true, momentum: true, momentumRatio: 0.6, momentumVelocityRatio: 0.6 },
      mousewheel: { enabled: true, forceToAxis: true, sensitivity: 1 },
      grabCursor: true,
      simulateTouch: true,
      touchStartPreventDefault: false,
    });
    return () => {
      swiperRef.current?.destroy(true, true);
      swiperRef.current = null;
    };
  }, [itemCount]);

  return (
    <div ref={containerRef} className="swiper menu-tabs-swiper">
      <div className="swiper-wrapper menu-file-tabs">{children}</div>
    </div>
  );
}
