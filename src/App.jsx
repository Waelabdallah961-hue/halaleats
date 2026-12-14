// HalalEats updated build
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";

const SUPPORT_EMAIL = "support@halaleats.com";

const DEFAULT_LOCATION = {
  lat: 42.3314,
  lon: -83.0458,
};

export default function App() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);

  const [activeTab, setActiveTab] = useState("discover");
  const [restaurants, setRestaurants] = useState([]);
  const [selected, setSelected] = useState(null);
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [search, setSearch] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [halalOnly, setHalalOnly] = useState(false);
  const [pickupOnly, setPickupOnly] = useState(false);
  const [deliveryOnly, setDeliveryOnly] = useState(false);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [location.lon, location.lat],
      zoom: 12,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.resize();
    }
  }, [activeTab]);

  async function findRestaurants(lat, lon) {
    setLoading(true);
    setError("");

    try {
      const query = `
        [out:json][timeout:25];
        (
          node["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
          way["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
          relation["amenity"~"restaurant|fast_food|cafe"](around:10000,${lat},${lon});
        );
        out center tags;
      `;

      const response = await fetch(
        "https://overpass-api.de/api/interpreter",
        {
          method: "POST",
          body: query,
        }
      );

      if (!response.ok) {
        throw new Error("Restaurant search is temporarily unavailable.");
      }

      const data = await response.json();

      const places = (data.elements || []).map((item) => {
        const tags = item.tags || {};

        return {
          id: item.id,
          name: tags.name || "Unnamed restaurant",
          lat: item.lat || item.center?.lat,
          lon: item.lon || item.center?.lon,
          cuisine: tags.cuisine || tags.amenity || "Restaurant",
          address:
            [
              tags["addr:housenumber"],
              tags["addr:street"],
              tags["addr:city"],
            ]
              .filter(Boolean)
              .join(" ") || "Address not listed",
          halal:
            tags.halal === "yes" ||
            tags["diet:halal"] === "yes",
          halalTag: tags.halal || tags["diet:halal"] || "",
          takeaway:
            tags.takeaway === "yes" ||
            tags.takeaway === "only",
          delivery:
            tags.delivery === "yes" ||
            tags.delivery === "only",
          website: tags.website || "",
          phone: tags.phone || "",
          tags,
        };
      });

      setRestaurants(places);

      if (mapRef.current) {
        markersRef.current.forEach((marker) => marker.remove());
        markersRef.current = [];

        places.forEach((restaurant) => {
          if (!restaurant.lat || !restaurant.lon) return;

          const marker = new maplibregl.Marker({
            color: restaurant.halal ? "#176b45" : "#7b8b80",
          })
            .setLngLat([restaurant.lon, restaurant.lat])
            .setPopup(
              new maplibregl.Popup({ offset: 25 }).setHTML(
                `<strong>${restaurant.name.replace(/</g, "&lt;")}</strong><br/>${restaurant.cuisine}`
              )
            )
            .addTo(mapRef.current);

          markersRef.current.push(marker);
        });
      }
    } catch (err) {
      console.error(err);
      setError(
        "Could not load restaurants right now. Please try again in a moment."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    findRestaurants(location.lat, location.lon);
  }, [location]);

  async function searchLocation(event) {
    event.preventDefault();

    if (!locationSearch.trim()) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(
          locationSearch
        )}&limit=1`
      );

      const data = await response.json();
      const result = data.features?.[0];

      if (!result) {
        setError("Location not found. Try a city or ZIP code.");
        return;
      }

      const [lon, lat] = result.geometry.coordinates;

      setLocation({ lat, lon });
      setSelected(null);

      mapRef.current?.flyTo({
        center: [lon, lat],
        zoom: 12,
      });
    } catch (err) {
      console.error(err);
      setError("Could not search that location.");
    } finally {
      setLoading(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Location is not supported by your browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        };

        setLocation(nextLocation);

        mapRef.current?.flyTo({
          center: [nextLocation.lon, nextLocation.lat],
          zoom: 13,
        });
      },
      () => {
        setError("Please allow location access or search for a city.");
      }
    );
  }

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const text = [
      restaurant.name,
      restaurant.cuisine,
      restaurant.address,
      JSON.stringify(restaurant.tags),
    ]
      .join(" ")
      .toLowerCase();

    const searchWords = search.toLowerCase().trim();

    const matchesSearch =
      !searchWords ||
      searchWords.split(/\s+/).every((word) => text.includes(word));

    const matchesHalal = !halalOnly || restaurant.halal;
    const matchesPickup = !pickupOnly || restaurant.takeaway;
    const matchesDelivery = !deliveryOnly || restaurant.delivery;

    return (
      matchesSearch &&
      matchesHalal &&
      matchesPickup &&
      matchesDelivery
    );
  });

  function viewOnMap(restaurant) {
    setSelected(restaurant);
    setActiveTab("map");

    mapRef.current?.flyTo({
      center: [restaurant.lon, restaurant.lat],
      zoom: 16,
    });
  }

  return (
    <main className="app">
      <header className="topbar">
        <a href="/" className="brand brand-light">
          <img src="/icon.svg" alt="HalalEats logo" />
          HalalEats
        </a>

        <span className="country-label">HALAL FOOD FINDER</span>
      </header>

      {activeTab === "discover" && (
        <>
          <section className="search-panel">
            <p className="eyebrow">YOUR HALAL FOOD FINDER</p>

            <h1>
              Find food that
              <br />
              fits your values.
            </h1>

            <p>
              Discover nearby restaurants and explore their halal
              information.
            </p>

            <form className="location-form" onSubmit={searchLocation}>
              <input
                value={locationSearch}
                onChange={(event) =>
                  setLocationSearch(event.target.value)
                }
                placeholder="Enter city or ZIP code"
                aria-label="Search location"
              />

              <button type="submit">Search</button>
            </form>

            <button className="location-button" onClick={useMyLocation}>
              Use my current location
            </button>
          </section>

          <section className="discover-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">EXPLORE NEAR YOU</p>
                <h2>Discover restaurants</h2>
              </div>

              <span>{filteredRestaurants.length} places</span>
            </div>

            <div className="filters">
              <input
                className="smart-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search food, cuisine, or restaurant..."
                aria-label="Search restaurants"
              />

              <label className="filter-option">
                <input
                  type="checkbox"
                  checked={halalOnly}
                  onChange={(event) => setHalalOnly(event.target.checked)}
                />
                Halal tagged
              </label>

              <label className="filter-option">
                <input
                  type="checkbox"
                  checked={pickupOnly}
                  onChange={(event) => setPickupOnly(event.target.checked)}
                />
                Pickup
              </label>

              <label className="filter-option">
                <input
                  type="checkbox"
                  checked={deliveryOnly}
                  onChange={(event) => setDeliveryOnly(event.target.checked)}
                />
                Delivery
              </label>
            </div>

            {loading && <p className="status-message">Finding restaurants...</p>}

            {error && <p className="status-message">{error}</p>}

            {!loading && filteredRestaurants.length === 0 && (
              <div className="empty-state">
                <h3>No restaurants found</h3>
                <p>
                  Try another search or location. OpenStreetMap listings
                  may be incomplete.
                </p>
              </div>
            )}

            <div className="restaurant-grid">
              {filteredRestaurants.map((restaurant) => (
                <article className="restaurant-card" key={restaurant.id}>
                  <div className="restaurant-card-content">
                    <div className="restaurant-card-heading">
                      <h3>{restaurant.name}</h3>

                      <span className="cuisine-label">
                        {restaurant.cuisine}
                      </span>
                    </div>

                    <p className="restaurant-address">
                      {restaurant.address}
                    </p>

                    <div className="halal-status">
                      {restaurant.halal ? (
                        <span className="verified-label">
                          Halal tagged · Not independently verified
                        </span>
                      ) : (
                        <span className="unverified-label">
                          Halal status not verified
                        </span>
                      )}
                    </div>

                    <div className="restaurant-actions">
                      {restaurant.website && (
                        <a
                          href={restaurant.website}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Website
                        </a>
                      )}

                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${restaurant.lat},${restaurant.lon}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Directions
                      </a>

                      <button onClick={() => viewOnMap(restaurant)}>
                        View on map
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="install-tutorial">
            <h2>How to Install HalalEats</h2>

            <p>
              Want HalalEats on your home screen? You can install our
              website as an app for quick access.
            </p>

            <details>
              <summary>Windows / PC</summary>
              <p>
                Open HalalEats in Chrome or Edge. In Chrome, look for
                the install icon in the address bar. In Edge, open the
                menu, choose Apps, then Install this site as an app.
              </p>
            </details>

            <details>
              <summary>Android</summary>
              <p>
                Open HalalEats in Chrome, tap the three-dot menu,
                then choose Install app or Add to Home screen.
              </p>
            </details>

            <details>
              <summary>iPhone</summary>
              <p>
                Open HalalEats in Safari, tap Share, then Add to Home
                Screen.
              </p>
            </details>
          </section>

          <footer className="footer">
            <div className="footer-brand">
              <img src="/icon.svg" alt="HalalEats logo" />
              <strong>HalalEats</strong>
            </div>

            <p>Real places. Real photos. Clear halal information.</p>

            <div className="footer-contact">
              <h3>Contact HalalEats</h3>
              <a href={`mailto:${SUPPORT_EMAIL}`}>
                ✉ {SUPPORT_EMAIL}
              </a>
            </div>

            <div className="footer-links">
              <a href={`mailto:${SUPPORT_EMAIL}?subject=Restaurant%20Listing`}>
                Restaurant inquiries
              </a>

              <a href={`mailto:${SUPPORT_EMAIL}?subject=Report%20a%20Problem`}>
                Report a problem
              </a>

              <a href={`mailto:${SUPPORT_EMAIL}?subject=Halal%20Verification`}>
                Halal verification
              </a>
            </div>

            <small>
              © {new Date().getFullYear()} HalalEats. All rights reserved.
              Restaurant listings may be incomplete. Halal status is not
              certified by this app unless independently verified.
            </small>
          </footer>
        </>
      )}

      {activeTab === "map" && (
        <section className="map-page">
          <div className="section-heading">
            <div>
              <p className="eyebrow">EXPLORE YOUR AREA</p>
              <h2>Restaurant map</h2>
            </div>

            <button onClick={() => setActiveTab("discover")}>
              Back to Discover
            </button>
          </div>

          {selected && (
            <div className="selected-restaurant">
              <h3>{selected.name}</h3>
              <p>{selected.address}</p>
              <p>
                {selected.halal
                  ? "Halal tagged · Not independently verified"
                  : "Halal status not verified"}
              </p>
            </div>
          )}

          <div
            ref={mapContainer}
            className="map-container"
            aria-label="Map showing nearby restaurants"
          />
        </section>
      )}

      <nav className="bottom-tabbar" aria-label="Main navigation">
        <button
          className={activeTab === "discover" ? "active" : ""}
          onClick={() => setActiveTab("discover")}
        >
          <span className="tab-icon">⌕</span>
          <span>Discover</span>
        </button>

        <button
          className={activeTab === "map" ? "active" : ""}
          onClick={() => setActiveTab("map")}
        >
          <span className="tab-icon">⌖</span>
          <span>Map</span>
        </button>
      </nav>
    </main>
  );
}
