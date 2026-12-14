import { Link, useLocation, useNavigate } from 'react-router-dom';
import bookingConsent from '../../data/bookingConsent.v1.json';
import { politicsContent } from '../../data/politics';
import Navbar from "../../components/Navbar/Navbar";
import Footer from '../../components/Footer/Footer';
import ScrollTopButton from "../../components/ScrollTopButton/ScrollTopButton";
import SEO from "../../components/SEO/SEO";

import './Politics.scss';

const Politics = ({ showConsent = false }: { showConsent?: boolean }) => {
  const { state } = useLocation();
  const navigate = useNavigate();
  const title = showConsent ? bookingConsent.title : 'Политика обработки персональных данных';
  const path = showConsent ? '/consent' : '/privacy';
  const description = showConsent
    ? 'Условия обработки данных заявки на обратный звонок в ателье «Жар птица».'
    : 'Политика обработки персональных данных ателье «Жар птица». Порядок обработки, хранения и защиты персональных данных пользователей сайта.';

  return (
    <>
      <SEO
        title={`${title} | Жар птица`}
        description={description}
        canonical={path}
        robots={showConsent ? 'index,follow' : 'noindex,follow'}
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: title, url: path }
        ]}
      />
      
      <Navbar type="politics" />
      
      <main className="politics">
        <div className="container">
          {showConsent ? (
            <article className="politics__card politics__consent">
              <h1>{bookingConsent.title}</h1>
              <p>{bookingConsent.intro}</p>
              {bookingConsent.sections.map(({ heading, text }) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  <p>{text}</p>
                </section>
              ))}
              <p>{bookingConsent.confirmation}</p>
              <div className="politics__consent-links">
                {state?.fromBooking === true && (
                  <Link to="/" onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                    event.preventDefault();
                    void navigate(-1);
                  }}>Вернуться к заявке</Link>
                )}
                <Link to="/privacy">Политика обработки персональных данных</Link>
              </div>
            </article>
          ) : (
            <article className="politics-card">
              <div
                className="politics-content"
                dangerouslySetInnerHTML={{ __html: politicsContent }}
              />
            </article>
          )}
        </div>
      </main>

      <Footer />
      <ScrollTopButton />
    </>
  );
};

export default Politics;
