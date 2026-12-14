
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";

const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

const SUPPORT_EMAIL = "support.halaleats.app@gmail.com";

export default function App() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);

  const [zip, setZip] = useState("");
  const [smartQuery, setSmartQuery] = useState("");
  const [restaurants, setRestaurants] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode3D, setMode3D] = useState(false);
  const [locationLabel, setLocationLabel] = useState("Explore the USA");
  const [pickupOnly, setPickupOnly] = useState(false);
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [halalOnly, setHalalOnly] = useState(false);

  useEffect(() => {
    if (mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: [-98.5, 39.8],
      zoom: 3.5,
      pitch: 0,
      attributionControl: true
    });

    map.addControl(
      new maplibregl.NavigationControl({
        visualizePitch: true
      }),
      "top-right"
    );

    mapRef.current = map;

    return () => {
      markersRef.current.forEach(marker => marker.remove());
      map.remove();
      mapRef.current = null;
    };
  }, []);

  async function searchNearby(lat, lon, label = "Selected area") {
    setLoading(true);
    setError("");
    setSelected(null);
    setLocationLabel(label);

    const query = `
      [out:json][timeout:25];
      (
        node["amenity"~"restaurant|fast_food|cafe"](around:5000,${lat},${lon});
        way["amenity"~"restaurant|fast_food|cafe"](around:5000,${lat},${lon});
        relation["amenity"~"restaurant|fast_food|cafe"](around:5000,${lat},${lon});
      );
      out center tags;
    `;

    try {
      const response = await fetch(
        "https://overpass-api.de/api/interpreter",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: "data=" + encodeURIComponent(query)
        }
      );

      if (!response.ok) {
        throw new Error("Restaurant data is temporarily unavailable.");
      }

      const data = await response.json();

      const results = (data.elements || [])
        .map(item => {
          const tags = item.tags || {};
          const latitude = item.lat ?? item.center?.lat;
          const longitude = item.lon ?? item.center?.lon;

          if (!tags.name || latitude == null || longitude == null) {
            return null;
          }

          return {
            id: `${item.type}-${item.id}`,
            name: tags.name,
            lat: latitude,
            lon: longitude,
            phone: tags.phone || tags["contact:phone"] || "",
            website: tags.website || tags["contact:website"] || "",
            menu: tags.menu || "",
            image: tags.image || "",
            cuisine: tags.cuisine || "Restaurant",
            searchableTags: Object.entries(tags).map(([key, value]) => `${key} ${value}`).join(" "),
            takeaway: tags.takeaway || "",
            delivery: tags.delivery || "",
            halal: tags["diet:halal"] || "",
            address: [
              tags["addr:housenumber"],
              tags["addr:street"],
              tags["addr:city"]
            ].filter(Boolean).join(" "),
            type: tags.amenity || "restaurant"
          };
        })
        .filter(Boolean);

      setRestaurants(results);

      markersRef.current.forEach(marker => marker.remove());
      markersRef.current = [];

      results.forEach(restaurant => {
        const element = document.createElement("button");
        element.className = "restaurant-marker";
        element.type = "button";
        element.textContent = "●";
        element.title = restaurant.name;

        element.addEventListener("click", () => {
          setSelected(restaurant);
        });

        const marker = new maplibregl.Marker({
          element,
          anchor: "bottom"
        })
          .setLngLat([restaurant.lon, restaurant.lat])
          .addTo(mapRef.current);

        markersRef.current.push(marker);
      });

      if (results.length === 0) {
        setError("No listed restaurants found. Try another area.");
      }
    } catch (err) {
      setError(err.message || "Could not load restaurants.");
    } finally {
      setLoading(false);
    }
  }

  async function findByZip(event) {
    event.preventDefault();

    if (!/^\d{5}$/.test(zip)) {
      setError("Enter a valid 5-digit US ZIP code.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const url = new URL("https://photon.komoot.io/api/");
      url.searchParams.set("q", `${zip}, United States`);
      url.searchParams.set("limit", "10");

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("ZIP search is temporarily unavailable.");
      }

      const data = await response.json();

      const place = (data.features || []).find(feature => {
        const p = feature.properties || {};
        return p.countrycode === "US" &&
          (!p.postcode || p.postcode.replace(/\D/g, "").startsWith(zip));
      }) || (data.features || []).find(
        feature => feature.properties?.countrycode === "US"
      );

      if (!place) {
        throw new Error("ZIP code not found. Try another.");
      }

      const [lon, lat] = place.geometry.coordinates;

      mapRef.current.flyTo({
        center: [lon, lat],
        zoom: 13,
        pitch: mode3D ? 55 : 0,
        essential: true
      });

      await searchNearby(lat, lon, `ZIP ${zip}`);
    } catch (err) {
      setLoading(false);
      setError(err.message || "ZIP search failed.");
    }
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setError("Your browser does not support location.");
      return;
    }

    setError("");

    navigator.geolocation.getCurrentPosition(
      position => {
        const { latitude, longitude } = position.coords;

        mapRef.current.flyTo({
          center: [longitude, latitude],
          zoom: 14,
          pitch: mode3D ? 55 : 0,
          essential: true
        });

        searchNearby(latitude, longitude, "Your location");
      },
      () => {
        setError("Location permission denied or unavailable.");
      },
      {
        enableHighAccuracy: true,
        timeout: 12000
      }
    );
  }

  function searchThisArea() {
    const center = mapRef.current?.getCenter();

    if (!center) return;

    searchNearby(center.lat, center.lng, "Current map area");
  }

  function toggleMode() {
    const next = !mode3D;

    setMode3D(next);

    mapRef.current?.easeTo({
      pitch: next ? 55 : 0,
      bearing: next ? -15 : 0,
      duration: 800
    });
  }

  function halalLabel(value) {
    if (value === "yes") {
      return "Halal tagged · Not independently verified";
    }

    if (value === "no") {
      return "Halal not indicated";
    }

    return "Halal status unverified";
  }

  // Natural-language-style matching over real OpenStreetMap listing fields.
  // This is keyword intelligence, not an AI claim or halal certification.
  const queryTerms = smartQuery
    .toLowerCase()
    .replace(/[^a-z0-9\\s-]/g, " ")
    .split(/\\s+/)
    .filter(Boolean)
    .flatMap(term => {
      const synonyms = {
        burger: ["burger", "burgers", "hamburger"],
        burgers: ["burger", "burgers", "hamburger"],
        chicken: ["chicken", "poultry"],
        pizza: ["pizza", "pizzeria"],
        coffee: ["coffee", "cafe", "café"],
        cafe: ["cafe", "café", "coffee"],
        café: ["cafe", "café", "coffee"],
        family: ["family"],
        halal: ["halal"],
        arabic: ["arab", "middle eastern"],
        mediterranean: ["mediterranean", "middle eastern"],
        turkish: ["turkish"],
        indian: ["indian"],
        pakistani: ["pakistani"],
        mexican: ["mexican"],
        sushi: ["sushi", "japanese"],
        breakfast: ["breakfast", "brunch"],
        dessert: ["dessert", "bakery", "ice cream"],
        sweets: ["dessert", "bakery", "ice cream"],
        fast: ["fast food", "fast_food"],
        casual: ["casual"],
      };
      const ignored = new Set([
        "near", "me", "nearby", "find", "show", "want", "looking", "for",
        "a", "an", "the", "food", "restaurant", "restaurants", "place",
        "places", "with", "and", "or", "good", "best", "some", "please",
        "night", "dinner", "lunch", "family-friendly", "friendly", "date",
        "date-night", "special", "occasion", "options", "around",
      ]);
      if (ignored.has(term)) return [];
      return synonyms[term] || [term];
    });

  const filteredRestaurants = restaurants.filter(restaurant => {
    if (pickupOnly && restaurant.takeaway !== "yes") return false;
    if (deliveryOnly && restaurant.delivery !== "yes") return false;
    if (halalOnly && restaurant.halal !== "yes") return false;

    const searchable = [
      restaurant.name,
      restaurant.cuisine,
      restaurant.type,
      restaurant.address,
      restaurant.searchableTags,
    ].join(" ").toLowerCase();

    return queryTerms.every(term => searchable.includes(term));
  });

  return (
    <main className="app">

      <header className="topbar">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="HalalEats burger locator logo" />
          <span>
            Halal<span className="brand-light">Eats</span>
          </span>
        </a>

        <span className="country-label">UNITED STATES</span>
      </header>

      <section className="search-panel">
        <p className="eyebrow">DISCOVER HALAL FOOD</p>

        <h1>Find your next meal.</h1>

        <p className="subtitle">
          Explore restaurants, menus and pickup options around you.
        </p>

        <form className="zip-form" onSubmit={findByZip}>
          <span className="zip-icon">⌖</span>

          <input
            value={zip}
            onChange={event =>
              setZip(event.target.value.replace(/\D/g, "").slice(0, 5))
            }
            placeholder="Enter ZIP code"
            aria-label="US ZIP code"
            inputMode="numeric"
            maxLength={5}
          />

          <button type="submit" disabled={loading}>
            Search
          </button>
        </form>

        <form className="zip-form smart-search-form" onSubmit={event => event.preventDefault()}>
          <span className="zip-icon">⌕</span>
          <input
            value={smartQuery}
            onChange={event => setSmartQuery(event.target.value)}
            placeholder="Try: halal burgers, Turkish food, coffee nearby…"
            aria-label="Search restaurants by food, cuisine, or keywords"
          />
          {smartQuery && (
            <button type="button" onClick={() => setSmartQuery("")}>
              Clear
            </button>
          )}
        </form>

        <p className="search-hint">
          Smart keyword search matches real restaurant names, cuisines, and OpenStreetMap tags.
          Family-friendly and date-night suitability may not be listed in the map data.
        </p>

        <div className="toolbar">
          <button className="control-button primary" onClick={locateMe}>
            ⊙ My location
          </button>

          <button className="control-button" onClick={searchThisArea}>
            Search this area
          </button>

          <button className="control-button" onClick={toggleMode}>
            {mode3D ? "2D view" : "3D view"}
          </button>
        </div>
      </section>

      <section className="map-section">
        <div className="map-heading">
          <div>
            <h2>Explore the map</h2>
            <p>
              {locationLabel} · {restaurants.length} listed places
            </p>
          </div>

          <span className="map-status">LIVE MAP</span>
        </div>

        <div className="map-wrap">
          <div ref={mapContainer} className="map" />

          {loading && (
            <div className="map-message">
              Finding restaurants...
            </div>
          )}

          {error && (
            <div className="map-message error-message">
              {error}
            </div>
          )}

          {selected && (
            <div className="map-message">
              Selected: {selected.name}
              <button onClick={() => setSelected(null)}>×</button>
            </div>
          )}
        </div>
      </section>

      <section className="results-section">
        <div className="results-heading">
          <div>
            <p className="eyebrow">NEARBY DISCOVERY</p>
            <h2>Restaurants</h2>\n            {smartQuery && <p className="search-hint">Search: “{smartQuery}”</p>}\n          </div>

          <span className="result-count">
            {filteredRestaurants.length} places
          </span>
        </div>

        <div className="filters">
          <label>
            <input
              type="checkbox"
              checked={halalOnly}
              onChange={event => setHalalOnly(event.target.checked)}
            />
            Halal tagged
          </label>

          <label>
            <input
              type="checkbox"
              checked={pickupOnly}
              onChange={event => setPickupOnly(event.target.checked)}
            />
            Pickup
          </label>

          <label>
            <input
              type="checkbox"
              checked={deliveryOnly}
              onChange={event => setDeliveryOnly(event.target.checked)}
            />
            Delivery
          </label>
        </div>

        {restaurants.length === 0 && !loading && (
          <div className="empty-state">
            <span>⌖</span>
            <h3>Ready to explore?</h3>
            <p>
              Use My Location or enter a ZIP code to find listed restaurants.
            </p>
          </div>
        )}

        <div className="restaurant-grid">
          {filteredRestaurants.map(restaurant => (
            <article className="restaurant-card" key={restaurant.id}>
              {restaurant.image.startsWith("https://") ? (
                <img
                  className="restaurant-photo"
                  src={restaurant.image}
                  alt={`Photo of ${restaurant.name}`}
                  loading="lazy"
                />
              ) : (
                <div className="photo-placeholder">
                  <span>🍽</span>
                  <small>No real photo available</small>
                </div>
              )}

              <div className="restaurant-info">
                <h3>{restaurant.name}</h3>

                <p className="cuisine">
                  {restaurant.cuisine.replaceAll(";", " · ")}
                </p>

                <span className="halal-label">
                  {halalLabel(restaurant.halal)}
                </span>

                <div className="features">
                  {restaurant.takeaway === "yes" && <span>Pickup</span>}
                  {restaurant.delivery === "yes" && <span>Delivery</span>}
                  <span>{restaurant.type}</span>
                </div>

                {restaurant.address && (
                  <p className="address">{restaurant.address}</p>
                )}

                <div className="card-actions">
                  {restaurant.phone && (
                    <a href={`tel:${restaurant.phone}`}>
                      Call
                    </a>
                  )}

                  {restaurant.menu.startsWith("https://") && (
                    <a
                      href={restaurant.menu}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Menu
                    </a>
                  )}

                  {restaurant.website.startsWith("https://") && (
                    <a
                      href={restaurant.website}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Website
                    </a>
                  )}

                  <a
                    href={`https://www.doordash.com/search/store/${encodeURIComponent(restaurant.name)}/`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    DoorDash
                  </a>

                  <a
                    href={`https://www.ubereats.com/search?q=${encodeURIComponent(restaurant.name)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Uber Eats
                  </a>

                  <button
                    onClick={() => {
                      setSelected(restaurant);

                      mapRef.current?.flyTo({
                        center: [restaurant.lon, restaurant.lat],
                        zoom: 16
                      });
                    }}
                  >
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
          Want HalalEats on your home screen? You can install our website
          as an app for quick access.
        </p>

        <details>
          <summary>Windows / PC</summary>
          <p>
            Open HalalEats in Chrome or Edge. In Chrome, look for the
            install icon in the address bar. In Edge, open the menu,
            choose Apps, then Install this site as an app.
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
            Open HalalEats in Safari, tap Share, then Add to Home Screen.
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
    </main>
  );
}
