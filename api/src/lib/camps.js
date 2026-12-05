"use strict";
// Per camp: how the council calendar names it, and the ID of its lightning timer widget
// (from https://tampabayscouting.org/camp-lightning-countdown-timers),
// and its location (latitude, longitude, as given by that widget) for the weather forecast.
module.exports = {
  fasr: { match: /flaming arrow/i, widget: "918b77c3-66fe-45ac-9455-5cd7794d6669", at: [27.9046, -81.4519] },
  shsr: { match: /sand ?hill/i, widget: "d2d1b96a-1bab-4934-a460-7c450cbc6767", at: [28.5164, -82.5405] },
  cs: { match: /\bsoule\b/i, widget: "c6e01a77-6be7-4658-a93b-49bace620092", at: [28.0026, -82.719] },
  cojb: { match: /brorein/i, widget: "4c2c38d5-75fa-4452-861c-d371adabfbfc", at: [28.1149, -82.6027] },
};
