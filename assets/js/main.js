// Import our component modules
import { initializeTagCloud } from './components/TagCloud.js';
import { initializeSearch } from './components/Search.js';
import { initializeLyricsSync } from './components/LyricsSync.js';
import { initializeStickyPlayer } from './components/StickyPlayer.js';
import { initializeTimeLinks } from './components/TimeLinks.js';
import { initializeMediaSession } from './components/MediaSession.js';
import { initializePlayerControls } from './components/PlayerControls.js';
import { initializeListenEvents } from './components/ListenEvents.js';
import { initializeListPlayer } from './components/ListPlayer.js';
import { initializeNotFound } from './components/NotFound.js';
import { initializeHelp } from './components/Help.js';

// Main initialization function
document.addEventListener('DOMContentLoaded', function() {
  // Initialize tag cloud
  try {
    initializeTagCloud();
  } catch (err) {
    console.error('Error initializing tag cloud:', err);
  }
  
  // Header menus (<details>): one open at a time; close on outside tap/Esc.
  try {
    const menus = document.querySelectorAll('.nav-menu');
    menus.forEach(m => m.addEventListener('toggle', () => {
      if (m.open) menus.forEach(o => { if (o !== m) o.open = false; });
    }));
    document.addEventListener('click', e => {
      menus.forEach(m => { if (m.open && !m.contains(e.target)) m.open = false; });
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') menus.forEach(m => { m.open = false; });
    });
  } catch (err) {
    console.error('Error initializing header menus:', err);
  }

  // Program pages: compact player with a one-line title once it sticks to the top
  try {
    initializeStickyPlayer();
  } catch (err) {
    console.error('Error initializing sticky player:', err);
  }

  // The player's own controls (program pages); the browser's stay without JS
  try {
    initializePlayerControls();
  } catch (err) {
    console.error('Error initializing player controls:', err);
    document.querySelectorAll('.audio-player audio').forEach((a) => { a.controls = true; });
  }

  // Links to a moment (#t=…) and the share button (program pages)
  try {
    initializeTimeLinks();
  } catch (err) {
    console.error('Error initializing time links:', err);
  }

  // Lock screen / notification: title, singers, cover, ±10 s (program pages)
  try {
    initializeMediaSession();
  } catch (err) {
    console.error('Error initializing media session:', err);
  }

  // Umami: audio-play (first play per page view), audio-finished (past 90%)
  try {
    initializeListenEvents();
  } catch (err) {
    console.error('Error initializing listen events:', err);
  }

  // Artist pages: play buttons and their shared player
  try {
    initializeListPlayer();
  } catch (err) {
    console.error('Error initializing list player:', err);
  }

  // Umami: 404 with the path and the referring site
  try {
    initializeNotFound();
  } catch (err) {
    console.error('Error reporting 404:', err);
  }

  // «همراهی با شعر»: highlight the line being sung (programs with a .vtt)
  initializeLyricsSync().catch(err => console.error('Error initializing lyrics sync:', err));

  // The «؟» beside the search box: help panel
  try {
    initializeHelp();
  } catch (err) {
    console.error('Error initializing help:', err);
  }

  // Initialize search
  try {
    initializeSearch();
  } catch (err) {
    console.error('Error initializing search:', err);
  }
});

// Global error handler to catch uncaught exceptions
window.onerror = function(message, source, lineno, colno, error) {
  console.error('Global error:', {
    message,
    source,
    lineno,
    colno,
    stack: error?.stack
  });
  return false;
};
