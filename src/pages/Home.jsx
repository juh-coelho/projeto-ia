import "./Home.css";
function Home() {
  return (
    <main className="home">
      <section className="hero">
        <h1>Encontre sua comunidade.</h1>

        <p>
          Descubra clubes, compartilhe interesses e
          converse sobre aquilo que você gosta.
        </p>

        <button>Explorar clubes</button>
      </section>

      <section className="featured-clubs">
        <h2>Explore comunidades</h2>

        <p>
          Encontre pessoas que compartilham dos mesmos
          interesses que você.
        </p>
      </section>
    </main>
  );
}

export default Home;
