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
      </section>}

      {activeTab === "discover" && <section className="install-tutorial">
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
      </section>}

      {activeTab === "discover" && <footer className="footer">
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
      </footer>}

      <nav className="bottom-tabbar" aria-label="Main navigation">
        <button className={activeTab === "discover" ? "active" : ""} onClick={() => setActiveTab("discover")}>
          <span className="tab-icon">⌕</span><span>Discover</span>
        </button>
        <button className={activeTab === "map" ? "active" : ""} onClick={() => setActiveTab("map")}>
          <span className="tab-icon">⌖</span><span>Map</span>
        </button>
      </nav>
    </main>
  );
}
