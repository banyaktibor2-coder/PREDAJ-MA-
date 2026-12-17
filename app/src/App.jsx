
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";

const categories = [
  "Autá a motorky",
  "Mobily a elektronika",
  "Nábytok a bývanie",
  "Oblečenie a obuv",
  "Práca a služby",
  "Šport a voľný čas",
  "Deti a hračky",
  "Zvieratá",
  "Ostatné",
];

const icons = ["🚗", "📱", "🛋️", "👕", "💼", "⚽", "🧸", "🐶", "📦"];

function App() {
  const [session, setSession] = useState(null);
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [citySearch, setCitySearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedAd, setSelectedAd] = useState(null);
  const [showMyAds, setShowMyAds] = useState(false);
  const [message, setMessage] = useState("");

  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [photos, setPhotos] = useState([]);
  const [postalLocations, setPostalLocations] = useState([]);
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    loadAds();
  }, []);

  useEffect(() => {
    fetch("/postal_codes.json")
      .then((response) => {
        if (!response.ok) throw new Error("Nepodarilo sa načítať PSČ");
        return response.json();
      })
      .then((data) => {
        const unique = Array.from(new Map(data.map((item) => [`${item.municipality_name}|${item.postal_code}`, item])).values());
        unique.sort((a, b) => Number(b.weight || 0) - Number(a.weight || 0));
        setPostalLocations(unique);
      })
      .catch((error) => console.error("Načítanie miest a PSČ:", error));
  }, []);

  async function loadAds() {
    const { data, error } = await supabase
      .from("ads")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error.message);
      setMessage("Nepodarilo sa načítať inzeráty.");
    } else {
      setAds(data || []);
    }

    setLoading(false);
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage("Chyba pri odhlasovaní: " + error.message);
      return;
    }

    setShowMyAds(false);
    setShowForm(false);
    setMessage("Bol si úspešne odhlásený.");
  }

  async function handleAuth(e) {
    e.preventDefault();

    setAuthLoading(true);
    setMessage("");

    try {
      if (authMode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });

        if (error) throw error;

        setShowAuth(false);
        setAuthPassword("");

        if (data.session) {
          setMessage("Registrácia úspešná. Si prihlásený.");
        } else {
          setMessage(
            "Registrácia úspešná. Skontroluj svoj e-mail a potvrď registráciu."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });

        if (error) throw error;

        setShowAuth(false);
        setAuthPassword("");
        setMessage("Úspešne si sa prihlásil.");
      }
    } catch (error) {
      setMessage("Chyba: " + error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function publishAd(e) {
    e.preventDefault();

    if (!session) {
      setMessage("Najskôr sa prihlás.");
      return;
    }

    if (!title.trim() || !price || !location.trim() || !phone.trim()) {
      setMessage("Vyplň názov, cenu, mesto a telefónne číslo.");
      return;
    }

    if (photos.length > 10) {
      setMessage("Môžeš pridať maximálne 10 fotografií.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const imageUrls = [];

      for (const photo of photos) {
        const extension = photo.name.split(".").pop().toLowerCase();
        const fileName = `${session.user.id}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("listing-photos")
          .upload(fileName, photo);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("listing-photos")
          .getPublicUrl(fileName);

        imageUrls.push(data.publicUrl);
      }

      const { error } = await supabase.from("ads").insert({
        user_id: session.user.id,
        title: title.trim(),
        description: description.trim(),
        price: Number(price),
        category,
        location: location.trim(),
        phone: phone.trim(),
        image_urls: imageUrls,
      });

      if (error) throw error;

      setTitle("");
      setDescription("");
      setPrice("");
      setLocation("");
      setPhone("");
      setCategory(categories[0]);
      setPhotos([]);
      setShowForm(false);
      setShowMyAds(false);
      setSelectedCategory("");
      setSearch("");
      setCitySearch("");
      setMessage("Inzerát bol úspešne zverejnený!");

      await loadAds();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage("Chyba pri pridávaní: " + error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteAd(ad) {
    if (!session || ad.user_id !== session.user.id) return;

    if (!window.confirm("Naozaj chceš vymazať tento inzerát?")) return;

    const { error } = await supabase
      .from("ads")
      .delete()
      .eq("id", ad.id)
      .eq("user_id", session.user.id);

    if (error) {
      setMessage("Chyba pri mazaní: " + error.message);
      return;
    }

    setSelectedAd(null);
    setMessage("Inzerát bol vymazaný.");
    await loadAds();
  }

  const filteredAds = ads.filter((ad) => {
    const text = `${ad.title} ${ad.description || ""} ${ad.category} ${ad.location || ""}`.toLowerCase();

    const matchesSearch = text.includes(search.toLowerCase());
    const matchesCity = (ad.location || "").toLowerCase().includes(citySearch.toLowerCase());
    const matchesCategory = !selectedCategory || ad.category === selectedCategory;
    const matchesUser = !showMyAds || ad.user_id === session?.user?.id;

    return matchesSearch && matchesCity && matchesCategory && matchesUser;
  });

  function openCategory(item) {
    setSelectedCategory(item === selectedCategory ? "" : item);
    setShowMyAds(false);
    window.scrollTo({ top: 350, behavior: "smooth" });
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <a
            className="logo"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setShowMyAds(false);
              setSelectedCategory("");
              setSelectedAd(null);
            }}
          >
            PREDAJ <span>MA</span>
            <small>Slovenský inzertný portál</small>
          </a>

          <nav className="navigation">
            <button onClick={() => {
              setShowMyAds(false);
              setSelectedCategory("");
              setSelectedAd(null);
            }}>
              Domov
            </button>

            {session && (
              <button onClick={() => {
                setShowMyAds(true);
                setSelectedAd(null);
              }}>
                Moje inzeráty
              </button>
            )}
          </nav>

          <div className="header-actions">
            {session ? (
              <>
                <span className="user-email">
                  {session.user.email}
                </span>

                <button className="logout-btn" onClick={logout}>
                  Odhlásiť sa
                </button>
              </>
            ) : (
              <button
                className="login-btn"
                onClick={() => {
                  setAuthMode("login");
                  setShowAuth(true);
                  setMessage("");
                }}
              >
                Prihlásenie
              </button>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-content">
            <span className="eyebrow">INZERCIA Z CELÉHO SLOVENSKA</span>

            <h1>
              Čo hľadáš <span>alebo predávaš?</span>
            </h1>

            <p>
              Nájdi výhodné ponuky alebo jednoducho predaj, čo už nepotrebuješ.
            </p>

            <div className="search-panel">
              <div className="search-field">
                <label>Čo hľadáš?</label>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Napr. iPhone, auto, sedačka..."
                />
              </div>

              <div className="search-field">
                <label>Kde hľadáš?</label>
                <input
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="Mesto alebo obec"
                />
              </div>

              <button
                className="search-btn"
                onClick={() => {
                  setShowMyAds(false);
                  setSelectedAd(null);
                }}
              >
                🔍 Vyhľadať
              </button>
            </div>

            {session ? (
              <button
                className="add-btn"
                onClick={() => {
                  setShowForm(!showForm);
                  setSelectedAd(null);
                }}
              >
                + Pridať inzerát
              </button>
            ) : (
              <div className="login-hint">
                <p>Prihlás sa a pridaj svoj prvý inzerát.</p>
                <button
                  onClick={() => {
                    setAuthMode("register");
                    setShowAuth(true);
                    setMessage("");
                  }}
                >
                  Vytvoriť účet
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="container">
          {message && (
            <div className="notice">
              {message}
              <button onClick={() => setMessage("")}>×</button>
            </div>
          )}

          {showAuth && (
            <section className="ad-form auth-form">
              <div className="section-heading">
                <h2>
                  {authMode === "login" ? "Prihlásenie" : "Vytvorenie účtu"}
                </h2>

                <button
                  className="close-btn"
                  onClick={() => setShowAuth(false)}
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleAuth}>
                <label>E-mailová adresa</label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="napr. meno@email.sk"
                  autoComplete="email"
                  required
                />

                <label>Heslo</label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Zadaj heslo"
                  minLength={6}
                  autoComplete={
                    authMode === "login" ? "current-password" : "new-password"
                  }
                  required
                />

                {authMode === "register" && (
                  <p>Heslo musí obsahovať aspoň 6 znakov.</p>
                )}

                <div className="form-buttons">
                  <button
                    type="submit"
                    className="publish-btn"
                    disabled={authLoading}
                  >
                    {authLoading
                      ? "Čakaj..."
                      : authMode === "login"
                        ? "Prihlásiť sa"
                        : "Vytvoriť účet"}
                  </button>

                  <button
                    type="button"
                    className="cancel-btn"
                    onClick={() => {
                      setAuthMode(
                        authMode === "login" ? "register" : "login"
                      );
                      setMessage("");
                    }}
                  >
                    {authMode === "login"
                      ? "Vytvoriť nový účet"
                      : "Už mám účet"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {showForm && (
            <section className="ad-form">
              <div className="section-heading">
                <h2>Pridať nový inzerát</h2>

                <button
                  className="close-btn"
                  onClick={() => setShowForm(false)}
                >
                  ×
                </button>
              </div>

              <form onSubmit={publishAd}>
                <label>Názov inzerátu</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Napr. Predám iPhone 13"
                  required
                />

                <label>Kategória</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>

                <label>Cena v eurách</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="150"
                  required
                />

                <label>Mesto alebo PSČ</label>
                <div className="location-autocomplete">
                  <input
                    value={location}
                    onChange={(e) => {
                      setLocation(e.target.value);
                      setShowLocationSuggestions(true);
                    }}
                    onFocus={() => setShowLocationSuggestions(true)}
                    placeholder="Začni písať mesto alebo PSČ"
                    autoComplete="off"
                    required
                  />
                  {showLocationSuggestions && location.trim().length >= 2 && (
                    <div className="location-suggestions">
                      {postalLocations
                        .filter((item) => {
                          const query = location.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s/g, "");
                          const city = item.municipality_name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                          return city.includes(query) || item.postal_code.includes(query);
                        })
                        .slice(0, 8)
                        .map((item) => (
                          <button
                            type="button"
                            key={`${item.municipality_code}-${item.postal_code}`}
                            onClick={() => {
                              setLocation(`${item.municipality_name}, ${item.postal_code_formatted}`);
                              setShowLocationSuggestions(false);
                            }}
                          >
                            <strong>{item.municipality_name}</strong>
                            <span>{item.postal_code_formatted} · {item.district_name}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <label>Telefónne číslo (povinné)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+421 9xx xxx xxx"
                  autoComplete="tel"
                  required
                />

                <label>Popis</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Popíš svoj inzerát..."
                  rows="5"
                />

                <label>Fotografie (maximálne 10)</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) =>
                    setPhotos((prev) => [...prev, ...Array.from(e.target.files || [])].slice(0, 10))
                  }
                />

                <p>Vybrané fotografie: {photos.length}/10</p>

                <div className="form-buttons">
                  <button
                    type="submit"
                    className="publish-btn"
                    disabled={saving}
                  >
                    {saving ? "Zverejňujem..." : "Zverejniť inzerát"}
                  </button>

                  <button
                    type="button"
                    className="cancel-btn"
                    onClick={() => setShowForm(false)}
                  >
                    Zrušiť
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="categories-section">
            <div className="section-heading">
              <h2>Kategórie inzerátov</h2>

              <button
                className="all-link"
                onClick={() => setSelectedCategory("")}
              >
                Všetky kategórie
              </button>
            </div>

            <div className="categories-grid">
              {categories.map((item, index) => (
                <button
                  key={item}
                  className={`category-item ${selectedCategory === item ? "active" : ""}`}
                  onClick={() => openCategory(item)}
                >
                  <span className="category-icon">{icons[index]}</span>
                  <span>{item}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="listings-section" id="listings">
            <div className="section-heading">
              <div>
                <h2>
                  {showMyAds
                    ? "Moje inzeráty"
                    : selectedCategory || "Najnovšie inzeráty"}
                </h2>

                <p>{filteredAds.length} inzerátov</p>
              </div>

              {showMyAds && (
                <button
                  className="all-link"
                  onClick={() => setShowMyAds(false)}
                >
                  Zobraziť všetky
                </button>
              )}
            </div>

            {loading ? (
              <p>Načítavam inzeráty...</p>
            ) : filteredAds.length === 0 ? (
              <div className="empty-state">
                <span>🔎</span>
                <h3>Nenašli sa žiadne inzeráty</h3>
                <p>
                  Skús zmeniť vyhľadávanie alebo vyber inú kategóriu.
                </p>
              </div>
            ) : (
              <div className="ads">
                {filteredAds.map((ad) => (
                  <article
                    className="ad-card"
                    key={ad.id}
                    onClick={() => setSelectedAd(ad)}
                  >
                    <div className="ad-image">
                      {ad.image_urls?.[0] ? (
                        <img src={ad.image_urls[0]} alt={ad.title} />
                      ) : (
                        <div className="no-image">
                          📷
                          <small>Bez fotografie</small>
                        </div>
                      )}

                      {ad.image_urls?.length > 1 && (
                        <span className="photo-count">
                          📷 {ad.image_urls.length}
                        </span>
                      )}
                    </div>

                    <div className="ad-info">
                      <span className="ad-category">{ad.category}</span>
                      <h3>{ad.title}</h3>

                      <strong className="ad-price">
                        {Number(ad.price).toLocaleString("sk-SK")} €
                      </strong>

                      <div className="ad-location">
                        📍 {ad.location}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {selectedAd && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedAd(null)}
        >
          <section
            className="detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedAd(null)}
            >
              ×
            </button>

            <span className="ad-category">{selectedAd.category}</span>
            <h2>{selectedAd.title}</h2>

            <strong className="detail-price">
              {Number(selectedAd.price).toLocaleString("sk-SK")} €
            </strong>

            {selectedAd.image_urls?.length > 0 ? (
              <div className="detail-gallery">
                {selectedAd.image_urls.map((url, index) => (
                  <img
                    key={url}
                    src={url}
                    alt={`${selectedAd.title} ${index + 1}`}
                  />
                ))}
              </div>
            ) : (
              <p>Inzerát nemá fotografie.</p>
            )}

            <h3>Popis inzerátu</h3>

            <p className="detail-description">
              {selectedAd.description || "Bez popisu."}
            </p>

            <p className="detail-location">
              📍 {selectedAd.location}
            </p>

            <div className="seller-contact">
              <h3>Kontakt na predávajúceho</h3>
              {selectedAd.phone ? (
                <>
                  <p>📞 {selectedAd.phone}</p>
                  <a href={`tel:${selectedAd.phone.replace(/[^\d+]/g, "")}`}>
                    Zavolať predávajúcemu
                  </a>
                </>
              ) : (
                <p>Predávajúci neuviedol telefónne číslo.</p>
              )}
            </div>

            {session?.user?.id === selectedAd.user_id && (
              <button
                className="delete-btn"
                onClick={() => deleteAd(selectedAd)}
              >
                Vymazať môj inzerát
              </button>
            )}
          </section>
        </div>
      )}

      <footer className="footer">
        <h2>PREDAJ MA</h2>
        <p>Slovenský inzertný portál</p>

        <small>
          © {new Date().getFullYear()} PREDAJ MA. Všetky práva vyhradené.
        </small>
      </footer>
    </div>
  );
}

export default App;
