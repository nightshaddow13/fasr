"use strict";
// Opening animation: the logo starts centered among flames, then glides to its place in the header.
// Plays once per browser session. A tap or key press skips it. Off for visitors who ask for reduced motion.
(function () {
  const HOLD = 1500, MOVE = 1800;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
  try {
    if (sessionStorage.getItem("introSeen")) return;
    sessionStorage.setItem("introSeen", "1");
  } catch (e) { /* storage blocked: just play it */ }

  const intro = document.createElement("div");
  intro.className = "intro";
  intro.setAttribute("aria-hidden", "true");
  const sky = document.createElement("div");
  sky.className = "intro-sky";
  const logo = document.createElement("img");
  logo.className = "intro-logo";
  logo.src = "/assets/logo.png";
  logo.alt = "";
  intro.append(sky, logo);
  document.body.prepend(intro);
  document.documentElement.classList.add("intro-on");

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    document.documentElement.classList.remove("intro-on");
    intro.remove();
    removeEventListener("keydown", finish);
    removeEventListener("wheel", finish);
  }
  intro.addEventListener("pointerdown", finish);
  addEventListener("keydown", finish);
  addEventListener("wheel", finish, { passive: true });
  setTimeout(finish, 8000); // never leave the page covered

  function move() {
    const target = document.querySelector(".hero .logo");
    if (done || !target || scrollY > 0) return finish();
    const from = logo.getBoundingClientRect(), to = target.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const timing = { duration: MOVE, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" };
    intro.querySelectorAll(".intro-sky, .intro-fire").forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], timing));
    logo.animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(${to.width / from.width})` }], timing).onfinish = finish;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const flames = document.querySelector(".hero .flames");
    if (done || !flames) return finish();
    const fire = flames.cloneNode(true);
    fire.setAttribute("class", "intro-fire");
    intro.insertBefore(fire, logo);
    (logo.decode ? logo.decode() : Promise.resolve()).catch(() => {}).then(() => setTimeout(move, HOLD));
  });
})();
