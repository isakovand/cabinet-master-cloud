/* eslint-disable @next/next/no-html-link-for-pages -- vinext beta breaks next/link navigation in production. */
export default function Home() {
  return (
    <main className="cloud-landing">
      <header className="cloud-landing-header">
        <a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a>
        <a className="cloud-button" href="/sign-in">Войти</a>
      </header>
      <section className="cloud-landing-hero">
        <div>
          <p className="cloud-eyebrow">Проектирование корпусной мебели</p>
          <h1>Проекты Cabinet Master доступны на любом устройстве</h1>
          <p>Создавайте модули, получайте деталировку, карты распила, нестинг и CNC‑экспорт. Облачная библиотека сохранит работу между сеансами.</p>
          <div className="cloud-landing-actions"><a className="cloud-button cloud-button-primary" href="/sign-in">Войти в кабинет</a></div>
        </div>
        <div className="cloud-landing-panel" aria-label="Возможности Cabinet Master">
          <div><strong>Проекты</strong><span>Автосохранение и доступ с разных устройств</span></div>
          <div><strong>Производство</strong><span>Деталировка, распил, нестинг и сверление</span></div>
          <div><strong>Экспорт</strong><span>PDF, этикетки и CNC SVG прямо в браузере</span></div>
        </div>
      </section>
    </main>
  );
}
