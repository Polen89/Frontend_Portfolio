/* global L */
(() => {
    const STORAGE_KEY = "terralink_portfolio_state_v1";

    const REGIONS = {
        pnw: {
            name: "Pacific Northwest",
            center: [45.45, -121.65],
            zoom: 8,
        },
        shenandoah: {
            name: "Shenandoah Valley, VA",
            center: [38.4496, -78.8689],
            zoom: 10,
        },
    };

    // Seed spatial projects & GeoJSON layers
    const DEFAULT_STATE = {
        region: "pnw",
        followingJonah: false,
        unreadMessages: true,
        unreadNotifications: true,
        projects: [
            {
                id: "proj-cedar-creek",
                title: "Cedar Creek Watershed",
                location: "Clackamas County, Oregon",
                category: "active_project",
                badge: "RESTORATION",
                progress: 68,
                bookmarked: false,
                coords: [45.32, -122.15],
                contributors: ["AM", "JL", "+12"],
                layerMeta: "GeoJSON · 14 riparian plots",
                color: "#1a4d3e",
                geojson: {
                    type: "FeatureCollection",
                    features: [
                        {
                            type: "Feature",
                            properties: { name: "Cedar Creek Riparian Zone A", status: "Active Recovery", area_ha: 42.5 },
                            geometry: {
                                type: "Polygon",
                                coordinates: [[
                                    [-122.24, 45.36],
                                    [-122.08, 45.36],
                                    [-122.06, 45.28],
                                    [-122.22, 45.28],
                                    [-122.24, 45.36],
                                ]],
                            },
                        },
                    ],
                },
            },
            {
                id: "proj-hood-river",
                title: "Hood River Canopy & Thermal Grid",
                location: "Hood River County, Oregon",
                category: "active_project",
                badge: "REMOTE SENSING",
                progress: 84,
                bookmarked: true,
                coords: [45.7054, -121.5215],
                contributors: ["JL", "CP", "+5"],
                layerMeta: "Sentinel-2 NDVI · 320 cells",
                color: "#d9534f",
                geojson: null,
            },
            {
                id: "proj-deschutes-community",
                title: "Deschutes Basin Stream Gauges",
                location: "Bend / Deschutes, Oregon",
                category: "community",
                badge: "COMMUNITY",
                progress: 91,
                bookmarked: false,
                coords: [44.2582, -121.3153],
                contributors: ["CP", "AM", "+24"],
                layerMeta: "USGS Live Feed · 24 stations",
                color: "#3b7a9e",
                geojson: null,
            },
            {
                id: "proj-shenandoah-ag",
                title: "Shenandoah Valley NDVI & Drought Monitor",
                location: "Harrisonburg / Rockingham County, VA",
                category: "active_project",
                badge: "IMAGERY",
                progress: 76,
                bookmarked: false,
                coords: [38.4496, -78.8689],
                contributors: ["CP", "DP", "+4"],
                layerMeta: "GeoJSON · North & South Fork",
                color: "#1a4d3e",
                geojson: {
                    type: "FeatureCollection",
                    features: [
                        {
                            type: "Feature",
                            properties: { watershed: "North River Sub-basin", ndvi_mean: 0.64 },
                            geometry: {
                                type: "Polygon",
                                coordinates: [[
                                    [-79.02, 38.52],
                                    [-78.78, 38.52],
                                    [-78.76, 38.38],
                                    [-79.00, 38.38],
                                    [-79.02, 38.52],
                                ]],
                            },
                        },
                    ],
                },
            },
        ],
        notes: [
            {
                id: "note-1",
                author: "Amina Morrison",
                initials: "AM",
                avatarClass: "avatar-terra",
                role: "Restoration Ecologist · 2h",
                type: "map",
                content:
                    "Morning survey at Cedar Creek. We've mapped 14 new riparian plots and the early signs of habitat recovery are looking promising.",
                attachmentTitle: "Cedar Creek Survey",
                attachmentMeta: "14 field points · uploaded today",
                linkedProjectId: "proj-cedar-creek",
                likes: 48,
                liked: false,
                comments: 7,
            },
            {
                id: "note-2",
                author: "Chris Polen",
                initials: "CP",
                avatarClass: "avatar-dark",
                role: "GIS Analyst · 5h",
                type: "insight",
                content:
                    "Processed multi-temporal Sentinel-2 scenes across the Shenandoah Valley corridor in Python + QGIS to flag late-season soil moisture anomalies.",
                attachmentTitle: "Shenandoah Valley NDVI & Drought Monitor",
                attachmentMeta: "GeoJSON Polygon · EPSG:4326",
                linkedProjectId: "proj-shenandoah-ag",
                likes: 34,
                liked: true,
                comments: 5,
            },
        ],
    };

    let state = loadState();
    let selectedProjectId = "proj-cedar-creek";
    let pendingGeoJson = null;
    let pendingFileName = null;
    let selectedNoteType = "update";

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) } : structuredClone(DEFAULT_STATE);
        } catch {
            return structuredClone(DEFAULT_STATE);
        }
    }

    function saveState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    // INITIALIZE LEAFLET MAP
    const map = L.map("map", {
        zoomControl: false,
        center: REGIONS[state.region].center,
        zoom: REGIONS[state.region].zoom,
    });

    setTimeout(() => map.invalidateSize(), 200);

    L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri", maxZoom: 19 }
    ).addTo(map);

    const terrainTiles = L.tileLayer(
        "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
        { attribution: "&copy; OpenTopoMap", maxZoom: 17 }
    );

    const projectMarkerGroup = L.layerGroup().addTo(map);
    const communityMarkerGroup = L.layerGroup().addTo(map);
    const customVectorGroup = L.layerGroup().addTo(map);

    function renderMapLayers() {
        projectMarkerGroup.clearLayers();
        communityMarkerGroup.clearLayers();
        customVectorGroup.clearLayers();

        let vectorCount = 0;

        state.projects.forEach((proj) => {
            const isSelected = proj.id === selectedProjectId;
            const pinColor = isSelected
                ? "#1a4d3e"
                : proj.category === "community"
                    ? "#3b7a9e"
                    : "#d9534f";

            const innerIcon =
                proj.category === "community"
                    ? `<circle cx="12" cy="10" r="3" fill="#fff"/><path d="M7 10a5 5 0 0 1 10 0" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
                    : `<polygon points="12 6 17 9 12 12 7 9 12 6" fill="#fff"/><polyline points="7 12 12 15 17 12" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

            const icon = L.divIcon({
                className: "terralink-marker-wrapper",
                html: `
                    <div class="tl-pin ${isSelected ? "is-selected" : ""}" style="--pin-color: ${pinColor}">
                        ${isSelected ? '<span class="tl-pin-pulse"></span>' : ""}
                        <svg class="tl-pin-svg" width="34" height="42" viewBox="0 0 24 30" fill="none">
                            <path d="M12 1C6.48 1 2 5.48 2 11c0 7.5 10 18 10 18s10-10.5 10-18c0-5.52-4.48-10-10-10z"
                                  fill="${pinColor}" stroke="#ffffff" stroke-width="2"/>
                            ${innerIcon}
                        </svg>
                    </div>
                `,
                iconSize: [34, 42],
                iconAnchor: [17, 40],
                tooltipAnchor: [0, -36],
            });

            const marker = L.marker(proj.coords, { icon })
                .bindTooltip(`<strong>${escapeHtml(proj.title)}</strong>`, {
                    direction: "top",
                    className: "tl-map-tooltip",
                })
                .on("click", () => {
                    selectProject(proj.id, true);
                });

            if (proj.category === "community") {
                marker.addTo(communityMarkerGroup);
            } else {
                marker.addTo(projectMarkerGroup);
            }

            if (proj.geojson) {
                vectorCount++;
                const geoLayer = L.geoJSON(proj.geojson, {
                    style: {
                        color: proj.color || "#1a4d3e",
                        weight: 2,
                        fillColor: proj.color || "#1a4d3e",
                        fillOpacity: 0.22,
                    },
                    onEachFeature: (feature, layer) => {
                        if (feature.properties) {
                            const rows = Object.entries(feature.properties)
                                .map(([k, v]) => `<div><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</div>`)
                                .join("");
                            layer.bindPopup(`<div style="font-size:12px;">${rows}</div>`);
                        }
                    },
                });
                geoLayer.addTo(customVectorGroup);
            }
        });

        const countEl = document.getElementById("uploadedLayerCount");
        if (countEl) countEl.textContent = `${vectorCount} custom`;
    }

    function selectProject(projectId, panTo = false) {
        selectedProjectId = projectId;
        const proj = state.projects.find((p) => p.id === projectId);
        if (!proj) return;

        renderMapLayers();

        const card = document.getElementById("activeProjectCard");
        if (!card) return;

        card.classList.remove("hidden");
        document.getElementById("cardTitle").textContent = proj.title;
        document.getElementById("cardLocation").textContent = proj.location;
        document.getElementById("cardCategoryBadge").textContent = proj.badge || "GIS LAYER";
        document.getElementById("cardProgressFill").style.width = `${proj.progress}%`;
        document.getElementById("cardProgressText").textContent = `${proj.progress}% complete`;
        document.getElementById("cardLayerMeta").textContent = proj.layerMeta;

        const bookmarkBtn = document.getElementById("cardBookmarkBtn");
        bookmarkBtn.classList.toggle("saved", Boolean(proj.bookmarked));

        const avatarsEl = document.getElementById("cardAvatars");
        avatarsEl.innerHTML = proj.contributors
            .map((c, idx) => `<span class="avatar ${idx % 2 === 0 ? "avatar-terra" : "avatar-dark"}">${escapeHtml(c)}</span>`)
            .join("");

        if (panTo) {
            map.flyTo(proj.coords, Math.max(map.getZoom(), 10), { duration: 0.8 });
        }
    }

    // RENDER FIELD NOTES FEED
    function renderFeed() {
        const filterEl = document.getElementById("feedFilterSelect");
        const listEl = document.getElementById("feedList");
        if (!filterEl || !listEl) return;

        const filter = filterEl.value;
        const filtered = state.notes.filter((n) => {
            if (filter === "all") return true;
            return n.type === filter;
        });

        listEl.innerHTML = filtered
            .map(
                (note) => `
      <article class="feed-card">
        <div class="feed-author-row">
          <span class="avatar ${note.avatarClass}">${escapeHtml(note.initials)}</span>
          <div class="feed-author-meta">
            <strong>${escapeHtml(note.author)}</strong>
            <span>${escapeHtml(note.role)}</span>
          </div>
        </div>
        <p class="feed-body-text">${escapeHtml(note.content)}</p>
        ${
                    note.attachmentTitle
                        ? `
          <div class="map-attachment-box" data-project-id="${note.linkedProjectId || ""}">
            <div class="mini-map-preview">
              <span class="mini-pin" style="background:#3b7a9e"></span>
              <span class="mini-pin" style="background:#d9534f"></span>
              <span class="mini-pin" style="background:#1a4d3e"></span>
            </div>
            <div class="mini-map-caption">
              <div>
                <strong>${escapeHtml(note.attachmentTitle)}</strong>
                <span>${escapeHtml(note.attachmentMeta || "Interactive GeoJSON layer")}</span>
              </div>
              <span>›</span>
            </div>
          </div>`
                        : ""
                }
        <div class="feed-actions">
          <button class="feed-action-btn ${note.liked ? "liked" : ""}" data-like-id="${note.id}">
            ♥ ${note.likes} Like
          </button>
          <button class="feed-action-btn" data-zoom-project="${note.linkedProjectId || ""}">
            ◎ Focus Map
          </button>
          <button class="feed-action-btn" data-share-note="${note.id}">
            ↗ Share
          </button>
        </div>
      </article>`
            )
            .join("");
    }

    // LAYER TOGGLE LISTENERS
    document.getElementById("toggleTerrain")?.addEventListener("change", (e) => {
        if (e.target.checked) {
            terrainTiles.addTo(map);
        } else {
            map.removeLayer(terrainTiles);
        }
    });

    document.getElementById("toggleProjects")?.addEventListener("change", (e) => {
        e.target.checked ? projectMarkerGroup.addTo(map) : map.removeLayer(projectMarkerGroup);
    });

    document.getElementById("toggleCommunities")?.addEventListener("change", (e) => {
        e.target.checked ? communityMarkerGroup.addTo(map) : map.removeLayer(communityMarkerGroup);
    });

    document.getElementById("toggleVectors")?.addEventListener("change", (e) => {
        e.target.checked ? customVectorGroup.addTo(map) : map.removeLayer(customVectorGroup);
    });

    // ZOOM & REGION CONTROLS
    document.getElementById("zoomInBtn")?.addEventListener("click", () => map.zoomIn());
    document.getElementById("zoomOutBtn")?.addEventListener("click", () => map.zoomOut());
    document.getElementById("resetExtentBtn")?.addEventListener("click", () => {
        const r = REGIONS[state.region];
        map.flyTo(r.center, r.zoom);
    });

    document.getElementById("regionSwitchBtn")?.addEventListener("click", () => {
        state.region = state.region === "pnw" ? "shenandoah" : "pnw";
        const r = REGIONS[state.region];
        document.getElementById("workspaceTitle").textContent = r.name;
        map.flyTo(r.center, r.zoom, { duration: 1 });
        selectProject(state.region === "shenandoah" ? "proj-shenandoah-ag" : "proj-cedar-creek", false);
        saveState();
    });

    // SEARCH BAR & CMD/CTRL+K SHORTCUT
    const searchInput = document.getElementById("mapSearchInput");
    const searchDropdown = document.getElementById("searchDropdown");

    document.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            searchInput?.focus();
            searchInput?.select();
        } else if (e.key === "Escape") {
            searchDropdown?.classList.add("hidden");
            uploadModal?.classList.add("hidden");
        }
    });

    searchInput?.addEventListener("input", () => {
        const q = searchInput.value.trim().toLowerCase();
        if (!q) {
            searchDropdown.classList.add("hidden");
            return;
        }
        const matches = state.projects.filter(
            (p) => p.title.toLowerCase().includes(q) || p.location.toLowerCase().includes(q)
        );

        if (!matches.length) {
            searchDropdown.innerHTML = `<div class="search-item">No matching projects</div>`;
        } else {
            searchDropdown.innerHTML = matches
                .map(
                    (m) =>
                        `<div class="search-item" data-search-id="${m.id}"><strong>${escapeHtml(m.title)}</strong><span>${escapeHtml(m.location)}</span></div>`
                )
                .join("");
        }
        searchDropdown.classList.remove("hidden");
    });

    searchDropdown?.addEventListener("click", (e) => {
        const item = e.target.closest("[data-search-id]");
        if (!item) return;
        selectProject(item.dataset.searchId, true);
        searchDropdown.classList.add("hidden");
        searchInput.value = "";
    });

    // PROJECT CARD ACTIONS (CLOSE, MINIMIZE & DRAG)
    const projectCard = document.getElementById("activeProjectCard");
    const dragHandle = document.getElementById("projectCardDragHandle");
    const minimizeBtn = document.getElementById("minimizeProjectCard");

    document.getElementById("closeProjectCard")?.addEventListener("click", () => {
        projectCard?.classList.add("hidden");
    });

    minimizeBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!projectCard) return;
        const isMin = projectCard.classList.toggle("minimized");
        minimizeBtn.textContent = isMin ? "+" : "−";
        minimizeBtn.title = isMin ? "Expand" : "Minimize";
    });

    if (projectCard && dragHandle) {
        let isDragging = false;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;

        dragHandle.addEventListener("mousedown", (e) => {
            if (e.target.closest("button")) return;
            isDragging = true;
            projectCard.classList.add("is-dragging");

            const rect = projectCard.getBoundingClientRect();
            const parentRect = projectCard.parentElement.getBoundingClientRect();

            origLeft = rect.left - parentRect.left;
            origTop = rect.top - parentRect.top;
            projectCard.style.left = `${origLeft}px`;
            projectCard.style.top = `${origTop}px`;
            projectCard.style.right = "auto";
            projectCard.style.bottom = "auto";
            projectCard.style.transform = "none";

            startX = e.clientX;
            startY = e.clientY;
            e.preventDefault();
        });

        document.addEventListener("mousemove", (e) => {
            if (!isDragging) return;
            const parentRect = projectCard.parentElement.getBoundingClientRect();
            const maxLeft = parentRect.width - projectCard.offsetWidth - 12;
            const maxTop = parentRect.height - projectCard.offsetHeight - 12;

            const nextLeft = Math.min(Math.max(12, origLeft + (e.clientX - startX)), maxLeft);
            const nextTop = Math.min(Math.max(12, origTop + (e.clientY - startY)), maxTop);

            projectCard.style.left = `${nextLeft}px`;
            projectCard.style.top = `${nextTop}px`;
        });

        document.addEventListener("mouseup", () => {
            if (!isDragging) return;
            isDragging = false;
            projectCard.classList.remove("is-dragging");
        });
    }

    document.getElementById("cardBookmarkBtn")?.addEventListener("click", () => {
        const proj = state.projects.find((p) => p.id === selectedProjectId);
        if (!proj) return;
        proj.bookmarked = !proj.bookmarked;
        saveState();
        selectProject(proj.id, false);
        showToast(proj.bookmarked ? "Project saved to bookmarks" : "Removed from bookmarks");
    });

    document.getElementById("cardZoomBtn")?.addEventListener("click", () => {
        const proj = state.projects.find((p) => p.id === selectedProjectId);
        if (!proj) return;
        if (proj.geojson) {
            const bounds = L.geoJSON(proj.geojson).getBounds();
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [50, 50] });
                return;
            }
        }
        map.flyTo(proj.coords, 12);
    });

    // UPLOAD MODAL & FILE PARSING (.geojson / .zip shapefile)
    const uploadModal = document.getElementById("uploadModal");
    const fileInput = document.getElementById("gisFileInput");

    document.getElementById("openUploadModalBtn")?.addEventListener("click", () => {
        uploadModal?.classList.remove("hidden");
    });
    document.getElementById("composerAttachMapBtn")?.addEventListener("click", () => {
        uploadModal?.classList.remove("hidden");
    });
    document.getElementById("closeUploadModalBtn")?.addEventListener("click", () => {
        uploadModal?.classList.add("hidden");
    });

    uploadModal?.addEventListener("click", (e) => {
        if (e.target === uploadModal) uploadModal.classList.add("hidden");
    });

    fileInput?.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            let geojson;
            if (file.name.endsWith(".zip")) {
                const buffer = await file.arrayBuffer();
                geojson = await window.shp(buffer);
            } else {
                const text = await file.text();
                geojson = JSON.parse(text);
            }
            pendingGeoJson = geojson;
            pendingFileName = file.name;
            document.getElementById("dropzoneLabel").textContent = `Loaded: ${file.name}`;
            showToast(`Parsed ${file.name} successfully`);
        } catch {
            showToast("Could not parse file. Ensure valid GeoJSON or zipped Shapefile.");
        }
    });

    document.getElementById("loadSampleGeoJsonBtn")?.addEventListener("click", () => {
        const center = map.getCenter();
        const d = 0.04;
        pendingGeoJson = {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { study_area: "Custom Field Transect", crs: "EPSG:4326", confidence: "High" },
                    geometry: {
                        type: "Polygon",
                        coordinates: [[
                            [center.lng - d, center.lat + d],
                            [center.lng + d, center.lat + d],
                            [center.lng + d, center.lat - d],
                            [center.lng - d, center.lat - d],
                            [center.lng - d, center.lat + d],
                        ]],
                    },
                },
            ],
        };
        pendingFileName = "field_transect_sample.geojson";
        document.getElementById("dropzoneLabel").textContent = "Loaded: field_transect_sample.geojson";
        if (!document.getElementById("inputProjectTitle").value) {
            document.getElementById("inputProjectTitle").value = "Field Transect Spatial Overlay";
        }
        if (!document.getElementById("inputLocationLabel").value) {
            document.getElementById("inputLocationLabel").value = `${center.lat.toFixed(3)}, ${center.lng.toFixed(3)}`;
        }
    });

    document.getElementById("uploadLayerForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const title = document.getElementById("inputProjectTitle").value.trim();
        const location = document.getElementById("inputLocationLabel").value.trim();
        const category = document.getElementById("inputCategory").value;
        const color = document.getElementById("inputLayerColor").value;
        const desc =
            document.getElementById("inputDescription").value.trim() ||
            `Published new spatial layer (${pendingFileName || "GeoJSON"}) to workspace.`;

        let coords = [map.getCenter().lat, map.getCenter().lng];
        let featureCount = 1;

        if (pendingGeoJson) {
            const tempLayer = L.geoJSON(pendingGeoJson);
            const bounds = tempLayer.getBounds();
            if (bounds.isValid()) {
                const c = bounds.getCenter();
                coords = [c.lat, c.lng];
            }
            featureCount = pendingGeoJson.features ? pendingGeoJson.features.length : 1;
        }

        const newProjId = `proj-${Date.now()}`;
        const newProject = {
            id: newProjId,
            title,
            location,
            category,
            badge: pendingFileName && pendingFileName.endsWith(".zip") ? "SHAPEFILE" : "GEOJSON",
            progress: 100,
            bookmarked: false,
            coords,
            contributors: ["CP"],
            layerMeta: `${pendingFileName || "GeoJSON"} · ${featureCount} feature(s)`,
            color,
            geojson: pendingGeoJson,
        };

        state.projects.unshift(newProject);
        state.notes.unshift({
            id: `note-${Date.now()}`,
            author: "Chris Polen",
            initials: "CP",
            avatarClass: "avatar-dark",
            role: "GIS Analyst · Just now",
            type: "map",
            content: desc,
            attachmentTitle: title,
            attachmentMeta: `${featureCount} spatial feature(s) · uploaded just now`,
            linkedProjectId: newProjId,
            likes: 1,
            liked: true,
            comments: 0,
        });

        saveState();
        renderMapLayers();
        renderFeed();
        selectProject(newProjId, true);

        pendingGeoJson = null;
        pendingFileName = null;
        e.target.reset();
        document.getElementById("dropzoneLabel").textContent = "Drop a .geojson, .json, or zipped Shapefile (.zip)";
        uploadModal?.classList.add("hidden");
        showToast("Spatial layer published to map & feed!");
    });

    // QUICK POST COMPOSER
    document.querySelectorAll("[data-note-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedNoteType = btn.dataset.noteType;
            document.querySelectorAll("[data-note-type]").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
        });
    });

    document.getElementById("publishPostBtn")?.addEventListener("click", () => {
        const headline = document.getElementById("composerHeadline").value.trim();
        const details = document.getElementById("composerDetails").value.trim();
        const text = [headline, details].filter(Boolean).join(" — ");
        if (!text) {
            showToast("Write a field update first.");
            return;
        }

        state.notes.unshift({
            id: `note-${Date.now()}`,
            author: "Chris Polen",
            initials: "CP",
            avatarClass: "avatar-dark",
            role: "GIS Analyst · Just now",
            type: selectedNoteType,
            content: text,
            attachmentTitle: null,
            linkedProjectId: selectedProjectId,
            likes: 1,
            liked: true,
            comments: 0,
        });

        document.getElementById("composerHeadline").value = "";
        document.getElementById("composerDetails").value = "";
        saveState();
        renderFeed();
        showToast("Field note posted");
    });

    // FEED INTERACTIONS (Delegated)
    document.getElementById("feedList")?.addEventListener("click", (e) => {
        const likeBtn = e.target.closest("[data-like-id]");
        if (likeBtn) {
            const note = state.notes.find((n) => n.id === likeBtn.dataset.likeId);
            if (note) {
                note.liked = !note.liked;
                note.likes += note.liked ? 1 : -1;
                saveState();
                renderFeed();
            }
            return;
        }

        const attachment = e.target.closest("[data-project-id], [data-zoom-project]");
        if (attachment) {
            const pid = attachment.dataset.projectId || attachment.dataset.zoomProject;
            if (pid) selectProject(pid, true);
            return;
        }

        const shareBtn = e.target.closest("[data-share-note]");
        if (shareBtn) {
            navigator.clipboard?.writeText(window.location.href);
            showToast("Link copied to clipboard");
        }
    });

    document.getElementById("feedFilterSelect")?.addEventListener("change", renderFeed);

    // FOLLOW JONAH & MISC BUTTONS
    const followBtn = document.getElementById("followJonahBtn");
    function syncFollowBtn() {
        if (!followBtn) return;
        followBtn.textContent = state.followingJonah ? "Following" : "+ Follow";
        followBtn.classList.toggle("following", state.followingJonah);
    }
    followBtn?.addEventListener("click", () => {
        state.followingJonah = !state.followingJonah;
        saveState();
        syncFollowBtn();
    });

    document.getElementById("shareWorkspaceBtn")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(window.location.href);
        showToast("Workspace URL copied to clipboard");
    });

    document.getElementById("resetDemoBtn")?.addEventListener("click", () => {
        localStorage.removeItem(STORAGE_KEY);
        state = structuredClone(DEFAULT_STATE);
        document.getElementById("workspaceTitle").textContent = REGIONS[state.region].name;
        map.flyTo(REGIONS[state.region].center, REGIONS[state.region].zoom);
        renderMapLayers();
        renderFeed();
        selectProject("proj-cedar-creek", false);
        syncFollowBtn();
        syncBadges();
        showToast("Demo workspace reset");
    });

    // NAVBAR POPOVERS & UNREAD DOTS (Messages, Notifications & User Menu)
    const msgBtn = document.getElementById("messagesBtn");
    const msgPop = document.getElementById("messagesPopover");
    const msgDot = document.getElementById("messagesDot");
    const notifBtn = document.getElementById("notificationsBtn");
    const notifPop = document.getElementById("notificationsPopover");
    const notifDot = document.getElementById("notificationsDot") || notifBtn?.querySelector(".notif-dot");
    const userMenuBtn = document.getElementById("userMenuBtn");
    const userMenuPop = document.getElementById("userMenuPopover");

    function syncBadges() {
        msgDot?.classList.toggle("hidden", !state.unreadMessages);
        notifDot?.classList.toggle("hidden", !state.unreadNotifications);
    }

    msgBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        notifPop?.classList.add("hidden");
        userMenuPop?.classList.add("hidden");
        msgPop?.classList.toggle("hidden");
        if (state.unreadMessages) {
            state.unreadMessages = false;
            saveState();
            syncBadges();
        }
    });

    // Clicking a message jumps to that project on the map
    msgPop?.addEventListener("click", (e) => {
        const item = e.target.closest(".popover-item");
        if (!item) return;
        const text = item.textContent.toLowerCase();
        if (text.includes("cedar creek")) {
            selectProject("proj-cedar-creek", true);
        } else if (text.includes("canopy") || text.includes("ndvi")) {
            selectProject("proj-hood-river", true);
        }
        msgPop.classList.add("hidden");
    });

    notifBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        msgPop?.classList.add("hidden");
        userMenuPop?.classList.add("hidden");
        notifPop?.classList.toggle("hidden");
        if (state.unreadNotifications) {
            state.unreadNotifications = false;
            saveState();
            syncBadges();
        }
    });

    userMenuBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        msgPop?.classList.add("hidden");
        notifPop?.classList.add("hidden");
        userMenuPop?.classList.toggle("hidden");
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".map-search-box")) {
            searchDropdown?.classList.add("hidden");
        }
        msgPop?.classList.add("hidden");
        notifPop?.classList.add("hidden");
        userMenuPop?.classList.add("hidden");
    });

    function showToast(msg) {
        const t = document.getElementById("toast");
        if (!t) return;
        t.textContent = msg;
        t.classList.remove("hidden");
        clearTimeout(window.__toastTimer);
        window.__toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    // INITIAL RENDER
    document.getElementById("workspaceTitle").textContent = REGIONS[state.region].name;
    renderMapLayers();
    renderFeed();
    selectProject(selectedProjectId, false);
    syncFollowBtn();
    syncBadges();
})();