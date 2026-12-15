// Inlined right after the «این هفته در گل‌های رنگارنگ» section
// (layouts/partials/this-month.html), so the section is filled and shown while
// the page loads, before the program table below it is drawn.
import { fillThisMonth } from './components/ThisMonth.js';

try {
  fillThisMonth(document.currentScript.previousElementSibling);
} catch (err) {
  console.error('Error initializing this-month:', err);
}
