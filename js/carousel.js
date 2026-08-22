/**
 * OASIS STILL WATERS — PHOTO CAROUSEL
 * ---------------------------------------------------------------
 * A small, dependency-free carousel. Finds every [data-carousel]
 * container, wires up arrow buttons + dot navigation (built
 * automatically from however many .carousel-slide elements are
 * inside), supports swipe/drag on touch and mouse, arrow-key
 * navigation, and a gentle auto-advance that pauses on hover/focus
 * and is skipped entirely when the visitor prefers reduced motion.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  function initCarousel(root) {
    var track = root.querySelector(".carousel-track");
    var slides = Array.prototype.slice.call(root.querySelectorAll(".carousel-slide"));
    if (!track || slides.length === 0) return;

    var prevBtn = root.querySelector(".carousel-arrow--prev");
    var nextBtn = root.querySelector(".carousel-arrow--next");
    var dotsWrap = root.querySelector(".carousel-dots");
    var counterEl = root.querySelector(".carousel-counter");
    var index = 0;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Build dots
    var dots = [];
    if (dotsWrap) {
      dotsWrap.innerHTML = "";
      slides.forEach(function (_, i) {
        var dot = document.createElement("button");
        dot.type = "button";
        dot.className = "carousel-dot";
        dot.setAttribute("aria-label", "Go to photo " + (i + 1));
        dot.addEventListener("click", function () {
          goTo(i);
          restartAutoplay();
        });
        dotsWrap.appendChild(dot);
        dots.push(dot);
      });
    }

    function update() {
      track.style.transform = "translateX(-" + index * 100 + "%)";
      dots.forEach(function (d, i) {
        if (i === index) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      if (counterEl) counterEl.textContent = (index + 1) + " / " + slides.length;
      slides.forEach(function (s, i) {
        s.setAttribute("aria-hidden", i === index ? "false" : "true");
      });
    }

    function goTo(i) {
      index = (i + slides.length) % slides.length;
      update();
    }
    function next() { goTo(index + 1); }
    function prev() { goTo(index - 1); }

    if (prevBtn) prevBtn.addEventListener("click", function () { prev(); restartAutoplay(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { next(); restartAutoplay(); });

    root.setAttribute("tabindex", "0");
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { prev(); restartAutoplay(); }
      if (e.key === "ArrowRight") { next(); restartAutoplay(); }
    });

    // Swipe / drag support
    var startX = null, currentDeltaX = 0, dragging = false;
    var viewport = root.querySelector(".carousel-viewport");

    function onDragStart(x) {
      dragging = true;
      startX = x;
      track.style.transition = "none";
    }
    function onDragMove(x) {
      if (!dragging) return;
      currentDeltaX = x - startX;
    }
    function onDragEnd() {
      if (!dragging) return;
      dragging = false;
      track.style.transition = "";
      var threshold = viewport.clientWidth * 0.15;
      if (currentDeltaX > threshold) prev();
      else if (currentDeltaX < -threshold) next();
      else update();
      currentDeltaX = 0;
      restartAutoplay();
    }

    if (viewport) {
      viewport.addEventListener("touchstart", function (e) { onDragStart(e.touches[0].clientX); }, { passive: true });
      viewport.addEventListener("touchmove", function (e) { onDragMove(e.touches[0].clientX); }, { passive: true });
      viewport.addEventListener("touchend", onDragEnd);

      viewport.addEventListener("mousedown", function (e) { onDragStart(e.clientX); e.preventDefault(); });
      window.addEventListener("mousemove", function (e) { if (dragging) onDragMove(e.clientX); });
      window.addEventListener("mouseup", onDragEnd);
    }

    // Gentle autoplay — pauses on hover/focus, skipped for reduced motion
    var autoplayTimer = null;
    function startAutoplay() {
      if (reduceMotion || slides.length < 2) return;
      autoplayTimer = setInterval(next, 5000);
    }
    function stopAutoplay() {
      if (autoplayTimer) clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
    function restartAutoplay() {
      stopAutoplay();
      startAutoplay();
    }

    root.addEventListener("mouseenter", stopAutoplay);
    root.addEventListener("mouseleave", startAutoplay);
    root.addEventListener("focusin", stopAutoplay);
    root.addEventListener("focusout", startAutoplay);

    update();
    startAutoplay();
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-carousel]").forEach(initCarousel);
  });
})();
