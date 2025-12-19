spec.md – VibeTunes

1. Fonctionnalités

    * Lecture / pause audio

    * Piste suivante / précédente

    * Shuffle et repeat

    * Gestion des favoris (localStorage)

    * Historique des musiques jouées

    * Recherche par titre ou artiste

    * Contrôle du volume et barre de progression

2. Composants UI

    * Header (logo, navigation, recherche)

    * Lecteur principal (album, infos, contrôles)

    * Section Favoris

    * Section Récemment joué

    * Section Top Tracks

    * Footer

3. API externes

    * Deezer API

        * Utilisée pour récupérer des informations musicales (titres, artistes, pochettes).

        * Utilisation des préviews audio (30s) fournies par Deezer.

        * Accès via requêtes HTTP publiques (sans authentification).

    Remarque :
    L’application fonctionne principalement côté client, sans backend, et exploite l’API Deezer pour les données musicales.

4. Fonctions JavaScript clés

    * playTrack() : lance la lecture d’une piste

    * togglePlayPause() : lecture / pause

    * nextTrack() / prevTrack() : navigation

    * updateProgress() : mise à jour de la barre de progression

    * setVolume() : gestion du volume

    * toggleFavorite() : ajout / suppression des favoris

    * updateRecentlyPlayed() : historique d’écoute

    * searchTracks() : filtrage des musiques