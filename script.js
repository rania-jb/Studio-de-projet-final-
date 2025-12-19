// ========== ÉTAT GLOBAL ==========
let state = {
  tracks: [], // Résultats actuels de recherche
  allTracks: JSON.parse(localStorage.getItem("allTracks")) || [], // Toutes les pistes chargées
  favorites: JSON.parse(localStorage.getItem("favorites")) || [],
  recentlyPlayed: JSON.parse(localStorage.getItem("recentlyPlayed")) || [],
  currentTrackIndex: 0,
  isPlaying: false,
  audio: new Audio(),
  volume: 0.75,
  userInteracted: false,
  retryAttempts: {},
  trackTimestamps: JSON.parse(localStorage.getItem("trackTimestamps")) || {}
};

// ========== INITIALISATION ==========
document.addEventListener("DOMContentLoaded", async () => {
  setupUserInteractionDetection();
  await initializeApp();
  setupEventListeners();
  setupKeyboardControls();
  updateUI();
  showKeyboardIndicator();
  setupPeriodicCleanup();
  createStartButton();
});

// ========== FONCTIONS D'INTERACTION UTILISATEUR ==========
function setupUserInteractionDetection() {
  const enableAudio = () => {
    if (!state.userInteracted) {
      state.userInteracted = true;
      console.log("Interaction utilisateur détectée - audio débloqué");
      
      if (state.audio && !state.isPlaying && state.tracks.length > 0) {
        startPlayback();
      }
    }
  };
  
  document.addEventListener('click', enableAudio, { once: true });
  document.addEventListener('touchstart', enableAudio, { once: true });
  document.addEventListener('keydown', enableAudio, { once: true });
}

function createStartButton() {
  const startBtn = document.createElement("div");
  startBtn.id = "start-music-btn";
  startBtn.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 20px 40px;
    border-radius: 50px;
    font-size: 24px;
    cursor: pointer;
    z-index: 10000;
    box-shadow: 0 10px 30px rgba(0,0,0,0.3);
    animation: pulse 2s infinite;
    text-align: center;
    font-family: 'Inter', sans-serif;
    font-weight: bold;
  `;
  
  startBtn.innerHTML = `
    <div>🎵 DÉMARRER LA MUSIQUE 🎵</div>
    <div style="font-size: 14px; margin-top: 10px; opacity: 0.8;">
      Cliquez ici pour activer la lecture audio
    </div>
  `;
  
  document.body.appendChild(startBtn);
  
  const style = document.createElement('style');
  style.textContent = `
    @keyframes pulse {
      0% { transform: translate(-50%, -50%) scale(1); }
      50% { transform: translate(-50%, -50%) scale(1.05); }
      100% { transform: translate(-50%, -50%) scale(1); }
    }
  `;
  document.head.appendChild(style);
  
  startBtn.addEventListener("click", function() {
    this.style.display = "none";
    state.userInteracted = true;
    
    if (state.tracks.length > 0) {
      loadTrack(state.currentTrackIndex, true);
    }
  });
}

async function initializeApp() {
  cleanupExpiredTracks();
  await fetchTracksFromDeezer(getRandomQuery());
  updateFavoritesSection();
  updateRecentlyPlayedSection();
  updateTopTracksFavorites();

  if (state.tracks.length > 0) {
    loadTrack(state.currentTrackIndex, false);
  }
}

// ========== FONCTIONS DEEZER AMÉLIORÉES ==========
function getRandomQuery() {
  const queries = [
    "", "top 50", "popular", "hits 2024", "chill", "pop", "rock", "hip hop",
    "electronic", "jazz", "rnb", "indie", "classical", "dance", "reggae",
    "blues", "country", "metal", "punk", "folk", "soul", "funk", "disco",
    "ambient", "house", "techno", "trance", "dubstep", "edm", "k-pop",
    "latin", "afrobeat", "reggaeton", "trap", "drill", "lo-fi", "synthwave",
    "vaporwave", "new age", "soundtrack"
  ];
  
  return queries[Math.floor(Math.random() * queries.length)];
}

async function fetchTracksFromDeezer(query = "") {
  try {
    const searchQuery = query || "chart";
    const url = `https://corsproxy.io/?https://api.deezer.com/${
      query === "" || query === "chart" || query === "top 50" || query === "popular" 
        ? "chart/0/tracks" 
        : `search?q=${encodeURIComponent(searchQuery)}&limit=15`
    }`;
    
    console.log("Fetching from Deezer:", url);
    const res = await fetch(url);
    const data = await res.json();

    const tracksData = data.data || (query === "" ? data.tracks?.data : data.data) || [];
    
    if (tracksData.length > 0) {
      const newTracks = tracksData
        .filter((t) => t.preview)
        .map((t) => ({
          id: t.id,
          title: t.title_short || t.title,
          artist: t.artist.name,
          image: t.album.cover_medium,
          preview: t.preview,
          duration: Math.floor(t.duration),
          fetchedAt: new Date().toISOString()
        }));

      if (newTracks.length > 0) {
        state.tracks = newTracks;

        newTracks.forEach((track) => {
          const existingIndex = state.allTracks.findIndex((existing) => existing.id === track.id);
          
          if (existingIndex === -1) {
            state.allTracks.push(track);
            state.trackTimestamps[track.id] = track.fetchedAt;
          } else {
            const existingTrack = state.allTracks[existingIndex];
            const existingDate = new Date(state.trackTimestamps[track.id] || 0);
            const newDate = new Date(track.fetchedAt);
            
            if (newDate > existingDate) {
              state.allTracks[existingIndex] = track;
              state.trackTimestamps[track.id] = track.fetchedAt;
              console.log(`Track ${track.id} mise à jour avec nouveau preview`);
            }
          }
        });

        localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
        localStorage.setItem("trackTimestamps", JSON.stringify(state.trackTimestamps));
        
        renderTopTracks();
        updateFavoritesSection();

        showNotification(`✅ ${newTracks.length} musiques trouvées ${query ? `(${query})` : '(tendances)'}`);
        return true;
      }
    }

    if (query !== "chart") {
      showNotification("⚠️ Essai avec les tendances...");
      return await fetchTracksFromDeezer("chart");
    }
    
    showNotification("⚠️ Aucune musique avec audio disponible");
    return false;
  } catch (e) {
    console.error("Erreur:", e);
    
    if (query !== "chart") {
      showNotification("🔄 Essai de connexion alternative...");
      return await fetchTracksFromDeezer("chart");
    }
    
    showNotification("❌ Problème de connexion");
    return false;
  }
}

// ========== GESTION DES PISTES AMÉLIORÉE ==========
async function loadTrack(index, autoPlay = false) {
  if (!state.tracks || !state.tracks[index]) {
    console.warn("Aucune piste disponible à l'index", index);
    return;
  }

  if (state.audio) {
    state.audio.pause();
    state.isPlaying = false;
    updatePlayPauseUI();
    updateAlbumAnimation();
  }

  state.currentTrackIndex = index;
  const track = state.tracks[index];

  if (track.fetchedAt) {
    const fetchedDate = new Date(track.fetchedAt);
    const now = new Date();
    const hoursDiff = (now - fetchedDate) / (1000 * 60 * 60);
    
    if (hoursDiff > 24) {
      console.log(`Preview de "${track.title}" a ${Math.floor(hoursDiff)}h, risque d'expiration`);
    }
  }

  if (!track.preview) {
    console.error("Pas de lien audio pour cette piste:", track.title);
    showNotification("❌ Pas d'extrait audio disponible pour cette chanson");
    return;
  }

  document.getElementById("song-title").textContent = track.title;
  document.getElementById("artist-name").textContent = track.artist;
  document.getElementById("current-album-art").src = track.image;
  document.getElementById("total-duration").textContent = formatTime(track.duration);
  document.getElementById("progress-fill").style.width = "0%";
  document.getElementById("current-time").textContent = "0:00";

  updatePlayerFavoriteButton(track.id);
  addToRecentlyPlayed(track);

  if (!state.allTracks.some((t) => t.id === track.id)) {
    state.allTracks.push(track);
    localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
  }

  state.audio = new Audio();
  state.audio.crossOrigin = "anonymous";
  state.audio.src = track.preview;
  state.audio.volume = state.volume;
  state.audio.preload = "auto";

  state.audio.addEventListener("error", async function (e) {
    console.error("Erreur de chargement audio :", e);
    console.error("Code d'erreur :", state.audio.error ? state.audio.error.code : "inconnu");

    if (state.audio.error) {
      switch (state.audio.error.code) {
        case MediaError.MEDIA_ERR_ABORTED:
          showNotification("❌ Lecture annulée");
          break;
        case MediaError.MEDIA_ERR_NETWORK:
          showNotification("❌ Problème de réseau - Vérifie ta connexion");
          break;
        case MediaError.MEDIA_ERR_DECODE:
          showNotification("❌ Fichier audio corrompu ou incompatible");
          break;
        case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
          showNotification("⚠️ L'extrait audio a expiré");
          
          if (!state.retryAttempts[track.id]) {
            state.retryAttempts[track.id] = 0;
          }
          
          if (state.retryAttempts[track.id] < 2) {
            state.retryAttempts[track.id]++;
            showNotification("🔄 Tentative de récupération...");
            
            setTimeout(async () => {
              const newPreview = await refreshExpiredPreview(track.id);
              
              if (newPreview) {
                console.log("Nouveau preview récupéré:", newPreview);
                loadTrack(index, autoPlay);
              } else {
                showNotification("⏭️ Passage à la musique suivante");
                setTimeout(() => {
                  nextTrack();
                }, 1000);
              }
            }, 1500);
          } else {
            showNotification("⏭️ Passage à la musique suivante");
            setTimeout(() => {
              nextTrack();
            }, 1000);
            
            removeFromFavoritesIfExpired(track.id);
          }
          break;
        default:
          showNotification("❌ Erreur de lecture audio");
      }
    } else {
      showNotification("⚠️ Impossible de lire l'extrait audio");
    }

    state.isPlaying = false;
    updatePlayPauseUI();
    updateAlbumAnimation();
  });

  state.audio.addEventListener("loadstart", function () {
    console.log("Début du chargement audio pour:", track.title);
    state.retryAttempts[track.id] = 0;
  });

  state.audio.addEventListener("canplay", function () {
    console.log("Audio prêt à être joué pour:", track.title);
    
    if (autoPlay && state.userInteracted) {
      startPlayback();
    }
  });

  setupAudioEvents();
}

function startPlayback() {
  if (!state.audio || !state.audio.src) return;
  
  const playPromise = state.audio.play();

  if (playPromise !== undefined) {
    playPromise
      .then(() => {
        state.isPlaying = true;
        updatePlayPauseUI();
        updateAlbumAnimation();
        console.log("Lecture démarrée avec succès");
      })
      .catch((e) => {
        console.error("Erreur lors de la promesse de lecture:", e);

        if (e.name === "NotAllowedError") {
          showNotification("▶️ Appuie sur le bouton lecture pour démarrer");
        } else if (e.name === "NotSupportedError") {
          showNotification("❌ Format audio non supporté par ton navigateur");
        } else {
          showNotification("❌ Impossible de démarrer la lecture automatique");
        }

        state.isPlaying = false;
        updatePlayPauseUI();
        updateAlbumAnimation();
      });
  }
}

function setupAudioEvents() {
  if (!state.audio) return;
  
  state.audio.removeEventListener("timeupdate", updateProgress);
  state.audio.removeEventListener("loadedmetadata", updateDuration);
  state.audio.removeEventListener("ended", handleTrackEnd);

  state.audio.addEventListener("timeupdate", updateProgress);
  state.audio.addEventListener("loadedmetadata", updateDuration);
  state.audio.addEventListener("ended", handleTrackEnd);
}

function updateProgress() {
  if (state.audio && state.audio.duration) {
    const progress = (state.audio.currentTime / state.audio.duration) * 100;
    const progressFill = document.getElementById("progress-fill");
    const currentTimeEl = document.getElementById("current-time");

    if (progressFill) {
      progressFill.style.width = `${progress}%`;
    }

    if (currentTimeEl) {
      currentTimeEl.textContent = formatTime(state.audio.currentTime);
    }
  }
}

function updateDuration() {
  const totalDurationEl = document.getElementById("total-duration");
  if (totalDurationEl && state.audio && state.audio.duration && !isNaN(state.audio.duration)) {
    totalDurationEl.textContent = formatTime(state.audio.duration);
  } else {
    const track = state.tracks[state.currentTrackIndex];
    if (track) {
      totalDurationEl.textContent = formatTime(track.duration);
    }
  }
}

function handleTrackEnd() {
  state.isPlaying = false;
  updatePlayPauseUI();
  updateAlbumAnimation();

  document.getElementById("progress-fill").style.width = "0%";
  document.getElementById("current-time").textContent = "0:00";

  setTimeout(() => {
    nextTrack();
  }, 500);
}

function togglePlayPause() {
  state.userInteracted = true;
  
  if (!state.audio || !state.audio.src) {
    if (state.tracks.length > 0) {
      loadTrack(state.currentTrackIndex, true);
    }
    return;
  }

  if (state.isPlaying) {
    state.audio.pause();
    state.isPlaying = false;
  } else {
    startPlayback();
  }

  updatePlayPauseUI();
  updateAlbumAnimation();
}

function nextTrack() {
  if (state.tracks.length === 0) return;
  const nextIndex = (state.currentTrackIndex + 1) % state.tracks.length;
  loadTrack(nextIndex, state.isPlaying);
}

function prevTrack() {
  if (state.tracks.length === 0) return;
  const prevIndex =
    (state.currentTrackIndex - 1 + state.tracks.length) % state.tracks.length;
  loadTrack(prevIndex, state.isPlaying);
}

// ========== GESTION DES EXTRAITS EXPIRÉS ==========
async function refreshExpiredPreview(trackId) {
  try {
    showNotification("🔄 Mise à jour de l'extrait audio...");
    
    const url = `https://corsproxy.io/?https://api.deezer.com/track/${trackId}`;
    const res = await fetch(url);
    
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    
    const trackData = await res.json();
    
    if (trackData.preview) {
      const trackIndex = state.allTracks.findIndex(t => t.id === trackId);
      if (trackIndex !== -1) {
        state.allTracks[trackIndex].preview = trackData.preview;
        state.allTracks[trackIndex].fetchedAt = new Date().toISOString();
        state.trackTimestamps[trackId] = new Date().toISOString();
        
        localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
        localStorage.setItem("trackTimestamps", JSON.stringify(state.trackTimestamps));
        
        const currentIndex = state.tracks.findIndex(t => t.id === trackId);
        if (currentIndex !== -1) {
          state.tracks[currentIndex].preview = trackData.preview;
          state.tracks[currentIndex].fetchedAt = new Date().toISOString();
        }
        
        showNotification("✅ Extrait audio mis à jour !");
        return trackData.preview;
      }
    }
    
    return null;
  } catch (error) {
    console.error("Erreur lors de la mise à jour:", error);
    showNotification("❌ Impossible de mettre à jour l'extrait");
    return null;
  }
}

function removeFromFavoritesIfExpired(trackId) {
  const favIndex = state.favorites.indexOf(trackId);
  if (favIndex !== -1) {
    if (confirm("Cette musique n'est plus disponible. Voulez-vous la retirer de vos favoris ?")) {
      state.favorites.splice(favIndex, 1);
      localStorage.setItem("favorites", JSON.stringify(state.favorites));
      updateFavoritesSection();
      updateTopTracksFavorites();
      updateFavoritesCount();
      showNotification("♡ Retiré des favoris (musique non disponible)");
    }
  }
}

function cleanupExpiredTracks() {
  const now = new Date();
  let cleanedCount = 0;
  
  state.allTracks = state.allTracks.filter(track => {
    if (track.fetchedAt) {
      const fetchedDate = new Date(track.fetchedAt);
      const daysDiff = (now - fetchedDate) / (1000 * 60 * 60 * 24);
      
      if (daysDiff > 30) {
        cleanedCount++;
        
        const favIndex = state.favorites.indexOf(track.id);
        if (favIndex !== -1) {
          state.favorites.splice(favIndex, 1);
        }
        
        delete state.trackTimestamps[track.id];
        
        return false;
      }
    }
    return true;
  });
  
  if (cleanedCount > 0) {
    localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
    localStorage.setItem("favorites", JSON.stringify(state.favorites));
    localStorage.setItem("trackTimestamps", JSON.stringify(state.trackTimestamps));
    
    console.log(`Nettoyage: ${cleanedCount} tracks expirées supprimées`);
    updateFavoritesSection();
    updateFavoritesCount();
  }
}

function setupPeriodicCleanup() {
  setInterval(cleanupExpiredTracks, 60 * 60 * 1000);
  
  setInterval(() => {
    if (state.tracks.length > 0) {
      console.log("Vérification des tracks actuelles...");
      
      state.tracks.forEach((track, index) => {
        if (track.fetchedAt) {
          const fetchedDate = new Date(track.fetchedAt);
          const hoursDiff = (new Date() - fetchedDate) / (1000 * 60 * 60);
          
          if (hoursDiff > 24) {
            console.log(`Track ${index} ("${track.title}") a ${Math.floor(hoursDiff)}h`);
          }
        }
      });
    }
  }, 5 * 60 * 1000);
}

// ========== GESTION DES FAVORIS ==========
function toggleFavorite(trackId) {
  const index = state.favorites.indexOf(trackId);

  if (index === -1) {
    state.favorites.push(trackId);
    showNotification("❤️ Ajouté aux favoris");

    const track =
      state.tracks.find((t) => t.id === trackId) ||
      state.allTracks.find((t) => t.id === trackId);

    if (track && !state.allTracks.some((t) => t.id === trackId)) {
      state.allTracks.push(track);
      localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
    }
  } else {
    state.favorites.splice(index, 1);
    showNotification("♡ Retiré des favoris");
  }

  localStorage.setItem("favorites", JSON.stringify(state.favorites));
  updatePlayerFavoriteButton(trackId);
  updateFavoritesSection();
  updateTopTracksFavorites();
  updateFavoritesCount();
}

function isFavorite(trackId) {
  return state.favorites.includes(trackId);
}

function updatePlayerFavoriteButton(trackId) {
  const favoriteBtn = document.getElementById("player-favorite-btn");
  if (favoriteBtn) {
    if (isFavorite(trackId)) {
      favoriteBtn.classList.add("active");
      favoriteBtn.setAttribute("aria-label", "Retirer des favoris");
    } else {
      favoriteBtn.classList.remove("active");
      favoriteBtn.setAttribute("aria-label", "Ajouter aux favoris");
    }
  }
}

function updateFavoritesCount() {
  const favoritesCount = document.getElementById("favorites-count");
  if (favoritesCount) {
    favoritesCount.textContent = state.favorites.length;
  }
}

// ========== HISTORIQUE RÉCENT ==========
function addToRecentlyPlayed(track) {
  const existingIndex = state.recentlyPlayed.findIndex(
    (item) => item.id === track.id
  );

  if (existingIndex !== -1) {
    state.recentlyPlayed.splice(existingIndex, 1);
  }

  state.recentlyPlayed.unshift({
    ...track,
    playedAt: new Date().toISOString(),
  });

  state.recentlyPlayed = state.recentlyPlayed.slice(0, 10);

  if (!state.allTracks.some((t) => t.id === track.id)) {
    state.allTracks.push(track);
    localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
  }

  localStorage.setItem("recentlyPlayed", JSON.stringify(state.recentlyPlayed));
  updateRecentlyPlayedSection();
}

function formatTimeAgo(dateString) {
  const now = new Date();
  const playedAt = new Date(dateString);
  const diffMs = now - playedAt;
  const diffMins = Math.floor(diffMs / (1000 * 60));

  if (diffMins < 1) return "À l'instant";
  if (diffMins === 1) return "Il y a 1 minute";
  if (diffMins < 60) return `Il y a ${diffMins} minutes`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours === 1) return "Il y a 1 heure";
  if (diffHours < 24) return `Il y a ${diffHours} heures`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Hier";
  return `Il y a ${diffDays} jours`;
}

// ========== MISE À JOUR DE L'INTERFACE ==========
function updateUI() {
  updatePlayPauseUI();
  updateAlbumAnimation();
  updateVolumeUI();
  updateFavoritesSection();
  updateRecentlyPlayedSection();
  updateFavoritesCount();
}

function updatePlayPauseUI() {
  const playIcon = document.getElementById("play-icon");
  const pauseIcon = document.getElementById("pause-icon");

  if (playIcon && pauseIcon) {
    if (state.isPlaying) {
      playIcon.style.display = "none";
      pauseIcon.style.display = "block";
    } else {
      playIcon.style.display = "block";
      pauseIcon.style.display = "none";
    }
  }
}

function updateAlbumAnimation() {
  const albumArt = document.getElementById("current-album-art");
  const albumGlow = document.getElementById("album-art-glow");

  if (albumArt && albumGlow) {
    if (state.isPlaying) {
      albumArt.classList.add("spinning");
      albumGlow.classList.add("playing");
    } else {
      albumArt.classList.remove("spinning");
      albumGlow.classList.remove("playing");
    }
  }
}

function updateVolumeUI() {
  const volumeFill = document.getElementById("volume-fill");
  if (volumeFill) {
    volumeFill.style.width = `${state.volume * 100}%`;
  }
}

function updateFavoritesSection() {
  const favoritesCarousel = document.getElementById("favorites-carousel");

  if (!favoritesCarousel) return;

  updateFavoritesCount();

  if (state.favorites.length === 0) {
    favoritesCarousel.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">❤️</div>
                <div class="empty-state-text">Aucune musique dans les favoris</div>
            </div>
        `;
    return;
  }

  const favoriteTracks = state.allTracks.filter((track) =>
    state.favorites.includes(track.id)
  );

  if (favoriteTracks.length === 0) {
    favoritesCarousel.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">❤️</div>
                <div class="empty-state-text">Aucune musique dans les favoris</div>
            </div>
        `;
    return;
  }

  favoritesCarousel.innerHTML = favoriteTracks
    .map(
      (track) => `
        <div class="track-card" data-track-id="${track.id}">
            <div class="track-image-container">
                <img class="track-image" src="${track.image}" alt="${track.title}">
                <button class="favorite-btn active" aria-label="Retirer des favoris">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"
                        stroke="currentColor" stroke-width="2">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                    </svg>
                </button>
                <div class="track-play-overlay">
                    <div class="track-play-button">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                            <polygon points="5 3 19 12 5 21 5 3"/>
                        </svg>
                    </div>
                </div>
            </div>
            <h3 class="track-title">${track.title}</h3>
            <p class="track-artist">${track.artist}</p>
        </div>
    `
    )
    .join("");

  attachFavoriteCardEvents(favoritesCarousel);
}

function updateRecentlyPlayedSection() {
  const recentList = document.getElementById("recent-list");

  if (!recentList) return;

  if (state.recentlyPlayed.length === 0) {
    recentList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🎵</div>
                <div class="empty-state-text">Aucune musique écoutée récemment</div>
            </div>
        `;
    return;
  }

  recentList.innerHTML = state.recentlyPlayed
    .map(
      (item) => `
        <div class="recent-item" data-track-id="${item.id}">
            <img class="recent-image" src="${item.image}" alt="${item.title}">
            <div class="recent-info">
                <h3 class="recent-title">${item.title}</h3>
                <p class="recent-artist">${item.artist}</p>
            </div>
            <span class="recent-time">${formatTimeAgo(item.playedAt)}</span>
            <button class="recent-play-btn" aria-label="Jouer">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3"/>
                </svg>
            </button>
        </div>
    `
    )
    .join("");

  attachRecentItemEvents(recentList);
}

function renderTopTracks() {
  const tracksCarousel = document.getElementById("tracks-carousel");
  if (!tracksCarousel || state.tracks.length === 0) return;

  tracksCarousel.innerHTML = state.tracks
    .map(
      (track, index) => `
        <div class="track-card" data-track-index="${index}" data-track-id="${
        track.id
      }">
            <div class="track-image-container">
                <img class="track-image" src="${track.image}" alt="${
        track.title
      }">
                <button class="favorite-btn ${
                  isFavorite(track.id) ? "active" : ""
                }" 
                        aria-label="${
                          isFavorite(track.id)
                            ? "Retirer des favoris"
                            : "Ajouter aux favoris"
                        }">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" 
                         fill="${
                           isFavorite(track.id) ? "currentColor" : "none"
                         }" 
                         stroke="currentColor" stroke-width="2">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                    </svg>
                </button>
                <div class="track-play-overlay">
                    <div class="track-play-button">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                            <polygon points="5 3 19 12 5 21 5 3"/>
                        </svg>
                    </div>
                </div>
            </div>
            <h3 class="track-title">${track.title}</h3>
            <p class="track-artist">${track.artist}</p>
        </div>
    `
    )
    .join("");

  attachTrackCardEvents(tracksCarousel);
}

function updateTopTracksFavorites() {
  const tracksCarousel = document.getElementById("tracks-carousel");
  if (!tracksCarousel) return;

  tracksCarousel.querySelectorAll(".track-card").forEach((card) => {
    const trackId = parseInt(card.dataset.trackId);
    const favBtn = card.querySelector(".favorite-btn");

    if (favBtn) {
      if (isFavorite(trackId)) {
        favBtn.classList.add("active");
        favBtn.setAttribute("aria-label", "Retirer des favoris");
        favBtn.querySelector("svg").setAttribute("fill", "currentColor");
      } else {
        favBtn.classList.remove("active");
        favBtn.setAttribute("aria-label", "Ajouter aux favoris");
        favBtn.querySelector("svg").setAttribute("fill", "none");
      }
    }
  });
}

// ========== ATTACHEMENT DES ÉVÉNEMENTS ==========
function attachTrackCardEvents(container) {
  container.querySelectorAll(".track-card").forEach((card) => {
    const trackIndex = parseInt(card.dataset.trackIndex);
    const trackId = parseInt(card.dataset.trackId);

    card.addEventListener("click", (e) => {
      if (!e.target.closest(".favorite-btn")) {
        if (!isNaN(trackIndex)) {
          state.userInteracted = true;
          loadTrack(trackIndex, true);
        }
      }
    });

    const favBtn = card.querySelector(".favorite-btn");
    if (favBtn) {
      favBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavorite(trackId);
      });
    }
  });
}

function attachFavoriteCardEvents(container) {
  container.querySelectorAll(".track-card").forEach((card) => {
    const trackId = parseInt(card.dataset.trackId);

    card.addEventListener("click", (e) => {
      if (!e.target.closest(".favorite-btn")) {
        const trackIndex = state.allTracks.findIndex(
          (track) => track.id === trackId
        );

        if (trackIndex !== -1) {
          if (!state.tracks.some((t) => t.id === trackId)) {
            state.tracks.push(state.allTracks[trackIndex]);
            renderTopTracks();
          }

          const currentIndex = state.tracks.findIndex((t) => t.id === trackId);
          state.userInteracted = true;
          loadTrack(currentIndex, true);
        }
      }
    });

    const favBtn = card.querySelector(".favorite-btn");
    if (favBtn) {
      favBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavorite(trackId);
      });
    }
  });
}

function attachRecentItemEvents(container) {
  container.querySelectorAll(".recent-item").forEach((item) => {
    const trackId = parseInt(item.dataset.trackId);
    const track = state.recentlyPlayed.find((t) => t.id === trackId);
    if (!track) return;

    item.addEventListener("click", (e) => {
      if (!e.target.closest(".recent-play-btn")) {
        state.userInteracted = true;
        playRecentTrack(track);
      }
    });

    const playBtn = item.querySelector(".recent-play-btn");
    if (playBtn) {
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.userInteracted = true;
        playRecentTrack(track);
      });
    }
  });
}

function playRecentTrack(track) {
  if (!track || !track.preview) {
    console.error("Piste invalide ou sans extrait audio:", track);
    showNotification("❌ Cette piste n'a pas d'extrait audio disponible");
    
    setTimeout(async () => {
      const newPreview = await refreshExpiredPreview(track.id);
      if (newPreview) {
        playRecentTrack({...track, preview: newPreview});
      }
    }, 1000);
    
    return;
  }

  if (state.audio) {
    state.audio.pause();
  }
  state.isPlaying = false;
  updatePlayPauseUI();
  updateAlbumAnimation();

  if (!state.allTracks.some((t) => t.id === track.id)) {
    state.allTracks.push(track);
    localStorage.setItem("allTracks", JSON.stringify(state.allTracks));
  }

  if (!state.tracks.some((t) => t.id === track.id)) {
    state.tracks.push(track);
    renderTopTracks();
  }

  const currentIndex = state.tracks.findIndex((t) => t.id === track.id);
  if (currentIndex === -1) {
    console.error("Piste non trouvée dans state.tracks:", track.title);
    showNotification("❌ Impossible de trouver cette piste dans la liste");
    return;
  }

  state.currentTrackIndex = currentIndex;

  document.getElementById("song-title").textContent = track.title;
  document.getElementById("artist-name").textContent = track.artist;
  document.getElementById("current-album-art").src = track.image;
  document.getElementById("total-duration").textContent = formatTime(
    track.duration
  );

  document.getElementById("progress-fill").style.width = "0%";
  document.getElementById("current-time").textContent = "0:00";

  state.audio = new Audio();
  state.audio.src = track.preview;
  state.audio.volume = state.volume;
  state.audio.preload = "auto";

  state.audio.addEventListener("error", function (e) {
    console.error("Erreur de chargement audio (playRecentTrack) :", e);
    console.error(
      "Code d'erreur :",
      state.audio.error ? state.audio.error.code : "inconnu"
    );

    if (state.audio.error) {
      switch (state.audio.error.code) {
        case MediaError.MEDIA_ERR_ABORTED:
          showNotification("❌ Lecture annulée");
          break;
        case MediaError.MEDIA_ERR_NETWORK:
          showNotification("❌ Problème de réseau - Vérifie ta connexion");
          break;
        case MediaError.MEDIA_ERR_DECODE:
          showNotification("❌ Fichier audio corrompu ou incompatible");
          break;
        case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
          showNotification(
            "⚠️ L'extrait audio a expiré ou n'est plus accessible"
          );
          break;
        default:
          showNotification("❌ Erreur de lecture audio");
      }
    } else {
      showNotification("⚠️ Impossible de lire l'extrait audio de cette piste");
    }

    state.isPlaying = false;
    updatePlayPauseUI();
    updateAlbumAnimation();
  });

  setupAudioEvents();
  updatePlayerFavoriteButton(track.id);
  startPlayback();
}

// ========== COMMANDES CLAVIER ==========
function setupKeyboardControls() {
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") {
      return;
    }

    state.userInteracted = true;

    switch (e.code) {
      case "Space":
        e.preventDefault();
        togglePlayPause();
        showKeyboardFeedback(state.isPlaying ? "⏸️ Pause" : "▶️ Lecture");
        break;

      case "ArrowRight":
        e.preventDefault();
        nextTrack();
        showKeyboardFeedback("⏭️ Suivant");
        break;

      case "ArrowLeft":
        e.preventDefault();
        prevTrack();
        showKeyboardFeedback("⏮️ Précédent");
        break;

      case "ArrowUp":
        e.preventDefault();
        increaseVolume();
        showKeyboardFeedback("🔊 Volume +");
        break;

      case "ArrowDown":
        e.preventDefault();
        decreaseVolume();
        showKeyboardFeedback("🔉 Volume -");
        break;

      case "F1":
        e.preventDefault();
        showKeyboardHelp();
        break;
    }
  });
}

function increaseVolume() {
  state.volume = Math.min(state.volume + 0.1, 1);
  if (state.audio) state.audio.volume = state.volume;
  updateVolumeUI();
}

function decreaseVolume() {
  state.volume = Math.max(state.volume - 0.1, 0);
  if (state.audio) state.audio.volume = state.volume;
  updateVolumeUI();
}

// ========== AIDE CLAVIER ==========
function showKeyboardHelp() {
  const helpModal = document.createElement("div");
  helpModal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: hsla(260, 20%, 5%, 0.95);
        backdrop-filter: blur(20px);
        z-index: 2000;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'Inter', sans-serif;
    `;

  helpModal.innerHTML = `
        <div style="
            background: linear-gradient(135deg, hsla(270, 30%, 18%, 0.95), hsla(280, 25%, 12%, 0.9));
            border-radius: 2rem;
            padding: 30px;
            max-width: 400px;
            width: 90%;
            border: 1px solid hsla(320, 100%, 60%, 0.3);
            box-shadow: 0 0 50px hsla(320, 100%, 60%, 0.3);
        ">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                <h2 style="font-family: 'Outfit'; color: hsl(var(--foreground)); margin: 0; text-shadow: 0 0 20px hsla(320, 100%, 70%, 0.5);">
                    🎹 Commandes Clavier
                </h2>
                <button id="close-help" style="
                    background: none;
                    border: none;
                    color: hsl(var(--muted-foreground));
                    font-size: 24px;
                    cursor: pointer;
                    padding: 5px 10px;
                    transition: color 0.3s;
                ">×</button>
            </div>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px;">
                <div style="color: hsl(var(--muted-foreground));">Lecture/Pause</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">Barre Espace</div>
                
                <div style="color: hsl(var(--muted-foreground));">Piste suivante</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">Flèche →</div>
                
                <div style="color: hsl(var(--muted-foreground));">Piste précédente</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">Flèche ←</div>
                
                <div style="color: hsl(var(--muted-foreground));">Volume +</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">Flèche ↑</div>
                
                <div style="color: hsl(var(--muted-foreground));">Volume -</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">Flèche ↓</div>
                
                <div style="color: hsl(var(--muted-foreground));">Aide</div>
                <div style="color: hsl(var(--neon-cyan)); font-weight: 500; text-shadow: 0 0 10px hsla(180, 100%, 50%, 0.5);">F1</div>
            </div>
            
            <div style="padding-top: 15px; border-top: 1px solid hsla(320, 60%, 50%, 0.2); 
                        color: hsl(var(--muted-foreground)); font-size: 14px; text-align: center;">
                Appuyez sur Échap ou cliquez sur × pour fermer
            </div>
        </div>
    `;

  document.body.appendChild(helpModal);

  document.getElementById("close-help").onclick = () => {
    document.body.removeChild(helpModal);
  };

  const closeHelp = (e) => {
    if (e.code === "Escape" || e.code === "F1") {
      document.body.removeChild(helpModal);
      document.removeEventListener("keydown", closeHelp);
    }
  };

  document.addEventListener("keydown", closeHelp);
}

function showKeyboardIndicator() {
  setTimeout(() => {
    const keyboardIndicator = document.createElement("div");
    keyboardIndicator.id = "keyboard-indicator";
    keyboardIndicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 20px;
            background: linear-gradient(135deg, hsla(270, 30%, 15%, 0.9), hsla(280, 25%, 10%, 0.8));
            color: hsl(var(--foreground));
            padding: 10px 15px;
            border-radius: 8px;
            font-size: 13px;
            border: 1px solid hsla(320, 100%, 60%, 0.3);
            backdrop-filter: blur(10px);
            z-index: 999;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            box-shadow: 0 4px 20px hsla(0, 0%, 0%, 0.3), 0 0 20px hsla(320, 100%, 60%, 0.2);
            opacity: 1;
            transition: opacity 0.5s ease;
            cursor: default;
            display: flex;
            align-items: center;
            gap: 8px;
        `;

    keyboardIndicator.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" 
                 stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2" ry="2"></rect>
                <path d="M6 8h.01"></path>
                <path d="M10 8h.01"></path>
                <path d="M14 8h.01"></path>
                <path d="M18 8h.01"></path>
                <path d="M8 12h.01"></path>
                <path d="M12 12h.01"></path>
                <path d="M16 12h.01"></path>
                <path d="M7 16h10"></path>
            </svg>
            <span>Commandes clavier disponibles - Appuyez sur F1 pour l'aide</span>
        `;

    document.body.appendChild(keyboardIndicator);

    keyboardIndicator.addEventListener("click", () => {
      showKeyboardHelp();
    });

    setTimeout(() => {
      keyboardIndicator.style.opacity = "0.4";
    }, 15000);

    setTimeout(() => {
      keyboardIndicator.style.opacity = "0";
      setTimeout(() => {
        if (keyboardIndicator.parentNode) {
          document.body.removeChild(keyboardIndicator);
        }
      }, 500);
    }, 20000);
  }, 1000);
}

function showKeyboardFeedback(message) {
  let feedbackEl = document.getElementById("keyboard-feedback");

  if (!feedbackEl) {
    feedbackEl = document.createElement("div");
    feedbackEl.id = "keyboard-feedback";
    feedbackEl.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(135deg, hsla(270, 30%, 15%, 0.9), hsla(280, 25%, 10%, 0.8));
            color: hsl(var(--foreground));
            padding: 12px 20px;
            border-radius: 10px;
            border: 1px solid hsla(320, 100%, 60%, 0.3);
            backdrop-filter: blur(20px);
            z-index: 1000;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
            box-shadow: 0 0 30px hsla(320, 100%, 60%, 0.4);
            transform: translateX(120%);
            transition: transform 0.3s ease;
            display: flex;
            align-items: center;
            gap: 10px;
        `;
    document.body.appendChild(feedbackEl);
  }

  feedbackEl.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" 
             stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        ${message}
    `;

  feedbackEl.style.transform = "translateX(0)";

  setTimeout(() => {
    feedbackEl.style.transform = "translateX(120%)";
  }, 1500);
}

// ========== ÉVÉNEMENTS ==========
function setupEventListeners() {
  document
    .getElementById("play-pause-button")
    .addEventListener("click", togglePlayPause);
  document.getElementById("next-button").addEventListener("click", nextTrack);
  document.getElementById("prev-button").addEventListener("click", prevTrack);

  document
    .getElementById("player-favorite-btn")
    .addEventListener("click", () => {
      const currentTrack = state.tracks[state.currentTrackIndex];
      if (currentTrack) {
        toggleFavorite(currentTrack.id);
      }
    });

  const progressBar = document.getElementById("progress-bar");
  if (progressBar) {
    progressBar.addEventListener("click", (e) => {
      if (!state.audio || !state.audio.duration || !state.audio.src) return;

      const rect = progressBar.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const percentage = Math.max(0, Math.min(1, x / rect.width));
      state.audio.currentTime = percentage * state.audio.duration;

      document.getElementById("progress-fill").style.width = `${
        percentage * 100
      }%`;
      document.getElementById("current-time").textContent = formatTime(
        state.audio.currentTime
      );
    });
  }

  const volumeBar = document.getElementById("volume-bar");
  if (volumeBar) {
    volumeBar.addEventListener("click", (e) => {
      const rect = volumeBar.getBoundingClientRect();
      const x = e.clientX - rect.left;
      state.volume = Math.max(0, Math.min(1, x / rect.width));
      if (state.audio) state.audio.volume = state.volume;
      updateVolumeUI();
    });
  }

  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("keypress", async (e) => {
      if (e.key === "Enter" && e.target.value.trim()) {
        await fetchTracksFromDeezer(e.target.value.trim());
        state.currentTrackIndex = 0;
        if (state.tracks.length > 0) {
          state.userInteracted = true;
          loadTrack(0, true);
        }
        showKeyboardFeedback(`🔍 Recherche: ${e.target.value.trim()}`);
        e.target.value = "";
      }
    });
  }

  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      document
        .querySelectorAll(".nav-link")
        .forEach((l) => l.classList.remove("active"));
      link.classList.add("active");

      const href = link.getAttribute("href");
      if (href.startsWith("#")) {
        const section = document.querySelector(href);
        if (section) {
          section.scrollIntoView({ behavior: "smooth" });
        }
      }
    });
  });

  document.querySelectorAll(".view-all-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (link.id === "favorites-view-all") {
        document.getElementById("favorites-carousel").scrollLeft += 300;
      } else if (link.id === "recent-view-all") {
        document.getElementById("recent-list").scrollLeft += 300;
      } else if (link.id === "view-all-link") {
        document.getElementById("tracks-carousel").scrollLeft += 300;
      }
    });
  });
}

// ========== FONCTIONS UTILITAIRES ==========
function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

function showNotification(message) {
  const notification = document.createElement("div");
  notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, hsla(270, 30%, 15%, 0.9), hsla(280, 25%, 10%, 0.8));
        color: hsl(var(--foreground));
        padding: 12px 20px;
        border-radius: 10px;
        border: 1px solid hsla(320, 100%, 60%, 0.3);
        backdrop-filter: blur(20px);
        z-index: 1000;
        font-family: 'Inter', sans-serif;
        font-weight: 600;
        box-shadow: 0 0 30px hsla(320, 100%, 60%, 0.4);
        transform: translateX(120%);
        transition: transform 0.3s ease;
        display: flex;
        align-items: center;
        gap: 10px;
    `;

  notification.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" 
             stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        ${message}
    `;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.transform = "translateX(0)";
  }, 10);

  setTimeout(() => {
    notification.style.transform = "translateX(120%)";
    setTimeout(() => {
      if (notification.parentNode) {
        document.body.removeChild(notification);
      }
    }, 300);
  }, 2000);
}