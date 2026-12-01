import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import Navbar from '../../components/Navbar/Navbar';
import Hero from '../../components/Hero/Hero';
import CTA from '../../components/CTA/CTA';
import Footer from '../../components/Footer/Footer';
import ScrollTopButton from '../../components/ScrollTopButton/ScrollTopButton';
import Contacts from '../../components/Contacts/Contacts';
import SEO from '../../components/SEO/SEO';
import BookingModal from '../../components/BookingModal/BookingModal';
import type { BookingDraft } from '../../components/BookingModal/BookingModal';
import { recordSiteEvent } from '../../data/siteStatistics';

// LAZY LOADED SECTIONS
const Services = lazy(() => import('../../components/Services/Services'));
const Advantages = lazy(() => import('../../components/Advantages/Advantages'));
const Reviews = lazy(() => import('../../components/Reviews/Reviews'));
const Process = lazy(() => import('../../components/Process/Process'));
const BeforeAfter = lazy(() => import('../../components/BeforeAfter/BeforeAfter'));

type BookingMode = 'popup' | 'modal';

// Черновик нужен только для возврата к форме из текста согласия.
let bookingReturn: { key: string; mode: BookingMode; draft: BookingDraft } | null = null;

function Home() {
  const { key } = useLocation();
  const restoredBooking = bookingReturn?.key === key ? bookingReturn : null;
  const [bookingMode, setBookingMode] = useState<BookingMode | null>(restoredBooking?.mode ?? null);
  const [returningToBooking] = useState(restoredBooking !== null);
  const [footerVisible, setFooterVisible] = useState(false);
  const bookingTimer = useRef<number | undefined>(undefined);
  const footerRef = useRef<HTMLElement>(null);
  const automaticOpeningCounted = useRef(restoredBooking?.mode === 'popup');
  const automaticPopupVisible = bookingMode === 'popup' && !footerVisible;

  useEffect(() => {
    bookingReturn = null;
    if (returningToBooking) return;

    // Автоматически показываем форму через 3 секунды после открытия страницы
    bookingTimer.current = window.setTimeout(() => {
      setBookingMode('popup');
    }, 3000);

    // Очищаем таймер при размонтировании страницы
    return () => window.clearTimeout(bookingTimer.current);
  }, [returningToBooking]);

  useEffect(() => {
    if (!automaticPopupVisible || automaticOpeningCounted.current) return;
    automaticOpeningCounted.current = true;
    recordSiteEvent('automaticOpens');
  }, [automaticPopupVisible]);

  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) return;

    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  // Открытие формы из Hero и других элементов страницы
  const handleBookingOpen = () => {
    recordSiteEvent('manualOpens');
    window.clearTimeout(bookingTimer.current);
    setBookingMode('modal');
  };

  // Закрытие формы
  const handleBookingClose = () => {
    setBookingMode(null);
  };

  return (
    <div className="home-page">
      <SEO
        title="Ателье «Жар птица» — реставрация пуховых подушек, одеял и перин в Прокопьевске."
        description="Ателье «Жар птица» с 2011 года выполняет реставрацию подушек, одеял и перин. Очистка пухо-перьевого наполнителя, замена наперников, пошив постельного белья."
        canonical="/"
      />

      <Navbar />

      <main>
      {/* HERO */}
      <section id="home">
        <Hero onBookingClick={handleBookingOpen} />
      </section>

      <Suspense fallback={null}>
        {/* SERVICES */}
        <section id="services">
          <Services />
        </section>

        {/* ADVANTAGES */}
        <section id="advantages">
          <Advantages />
        </section>

        {/* PROCESS */}
        <section id="process">
          <Process />
        </section>

        {/* BEFORE AFTER */}
        <section id="before-after">
          <BeforeAfter />
        </section>

        {/* REVIEWS */}
        <section id="reviews">
          <Reviews />
        </section>
      </Suspense>

      {/* CTA / PRICE */}
      <section id="price">
        <CTA />
      </section>

      {/* CONTACTS */}
      <section id="contacts">
        <Contacts />
      </section>
      </main>

      <ScrollTopButton />

      <Footer ref={footerRef} />

      {/* Форма обратного звонка */}
      <BookingModal
        isOpen={bookingMode === 'modal' || automaticPopupVisible}
        mode={bookingMode ?? 'popup'}
        initialDraft={restoredBooking?.draft}
        onClose={handleBookingClose}
        onOpenConsent={(draft) => {
          if (bookingMode) bookingReturn = { key, mode: bookingMode, draft };
        }}
      />
    </div>
  );
}

export default Home;
