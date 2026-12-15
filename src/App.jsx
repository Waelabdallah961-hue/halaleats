
import { useEffect, useState } from "react";
import "./style.css";

const API = "https://overpass-api.de/api/interpreter";

function getHalalStatus(tags) {
  const certified =
    tags["halal:certified"] === "yes" &&
    Boolean(tags["halal:certified_by"] || tags["halal:certification"]);

  if (certified) return "Halal Certified";

  // Only accept an explicit restaurant claim with a source.
  const claim =
    tags["halal:claim"] === "yes" &&
    Boolean(tags["halal:claim:source"]);

  if (claim) return "Restaurant Claims Halal";

  return null;
}

export default function App() {
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function discover(lat, lon) {
    setLoading(true);
    setError("");

    const query = `
      [out:json][timeout:25];
      (
        node["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
        way["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
        relation["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
      );
      out center tags;
    `;

    try {
      const response = await fetch(API, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({ data: query })
      });

      if (!response.ok) throw new Error("Restaurant search unavailable.");

      const data = await response.json();

      const found = (data.elements || [])
        .map(item => {
          const t = item.tags || {};
          const halalStatus = getHalalStatus(t);

          if (!halalStatus) return null;

          return {
            id: `${item.type}-${item.id}`,
            name: t.name,
            lat: item.lat ?? item.center?.lat,
            lon: item.lon ?? item.center?.lon,
            cuisine: t.cuisine || "Restaurant",
            halalStatus,
            phone: t.phone || t["contact:phone"] || "",
            website: t.website || t["contact:website"] || "",
            menu: t.menu || "",
            image: t.image || "",
            address: [
              t["addr:housenumber"],
              t["addr:street"],
              t["addr:city"]
            ].filter(Boolean).join(" "),
            source: `https://www.openstreetmap.org/${item.type}/${item.id}`
          };
        })
        .filter(r => r && r.name && r.lat && r.lon);

      setRestaurants(found);

      if (!found.length) {
        setError("No restaurants with supported halal evidence were found nearby.");
      }
    } catch (e) {
      setError(e.message || "Could not load restaurants.");
    } finally {
      setLoading(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setError("Location is not supported by this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => discover(pos.coords.latitude, pos.coords.longitude),
      () => setError("Allow location access to find halal restaurants."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  useEffect(() => {
    locate();
  }, []);

  return (
    <div className="peach-app">
      <header className="top-nav">
        <div className="logo">
          <img src="/icon.svg" alt="HalalEats" />
          <span>HalalEats</span>
        </div>
        <button className="search-btn" onClick={locate}>⌖</button>
      </header>

      <section className="discovery-heading">
        <h1>Find halal food.</h1>
        <p>Discover halal restaurants near you.</p>
        <button onClick={locate}>⌖ Find near me</button>
        <button onClick={locate}>↻ Refresh</button>
      </section>

      {loading && <p className="loading">Finding halal restaurants...</p>}
      {error && <p className="loading">{error}</p>}

      <main className="feed">
        {restaurants.map(r => (
          <article className="restaurant-post" key={r.id}>
            {r.image.startsWith("https://") ? (
              <img
                src={r.image}
                alt={r.name}
                className="food-photo"
                loading="lazy"
              />
            ) : (
              <div className="photo-placeholder">
                <span>🍽</span>
                <small>Restaurant photo unavailable</small>
              </div>
            )}

            <div className="post-info">
              <h3>{r.name}</h3>
              <p>{r.cuisine.replaceAll(";", " · ")}</p>

              <span className="halal-tag">{r.halalStatus}</span>

              {r.address && <p>{r.address}</p>}

              <div className="post-actions">
                {r.phone && <a href={`tel:${r.phone}`}>Call</a>}
                {r.menu.startsWith("https://") && (
                  <a href={r.menu} target="_blank" rel="noreferrer">Menu</a>
                )}
                {r.website.startsWith("https://") && (
                  <a href={r.website} target="_blank" rel="noreferrer">Website</a>
                )}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lon}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Directions
                </a>
                <a href={r.source} target="_blank" rel="noreferrer">Evidence</a>
              </div>
            </div>
          </article>
        ))}
      </main>
    </div>
  );
}
