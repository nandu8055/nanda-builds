/* ============================================================
   data.js — EDIT YOUR CONTENT HERE (template)
   Districts shown in the info panel. Add/remove entries freely;
   keep kicker/title/body/extra/pet fields.
   ============================================================ */
"use strict";
window.PORTFOLIO_FIVERR = "https://www.fiverr.com/nandakishore7";
var FIVERR = window.PORTFOLIO_FIVERR;
window.PORTFOLIO_CONTENT = [
  { kicker: "District 01 · Origin", title: "Hi, I'm Nanda Kishore",
    body: "Backend developer from Hyderabad. I build secure, production-ready backends — and small worlds like this one on the side.",
    extra: '<div class="tags"><span>Java · Spring Boot</span><span>Python · FastAPI</span><span>B.Tech ECE ’23</span></div>' +
      '<div class="cta-row contact"><button class="cta primary" id="resume-btn" type="button">Resume</button><a class="cta ghost" href="mailto:nandakishore1234593@gmail.com">Email</a><a class="cta ghost" href="https://www.linkedin.com/in/nanda-kishore-383a16240/" target="_blank" rel="noopener">LinkedIn</a><a class="cta ghost" href="https://github.com/nandu8055" target="_blank" rel="noopener">GitHub</a></div>',
    pet: "I'm Desk Pet, your guide. Scroll — I'll hop along and show you around." },
  { kicker: "District 02 · Backend Lab", title: "Where the APIs live",
    body: "REST APIs with JWT security, clean database design and Docker-ready builds. The signs around the lab are my everyday toolkit — and the Job Tracker API is my sample build for clients.",
    extra: '<div class="tags"><span>Spring Security</span><span>JPA / Hibernate</span><span>PostgreSQL · MySQL</span><span>Redis</span><span>Swagger</span></div>' +
      '<div class="rows"><div class="row"><b>Sample: Job Tracker API</b><small>JWT · JPA · Swagger · Docker</small></div></div>',
    pet: "Those towers blink for a reason — every light is a request handled." },
  { kicker: "District 03 · Projects", title: "Things I have built",
    body: "A shipped gamepad app up front, plus advanced Java / Python backends built like production systems. Hit rebuild and watch them break apart and come back together.",
    extra: '<div class="rows">' +
      '<div class="row featured"><div class="feat-top"><b>RumbleLink: PC Gamepad</b><span class="feat-badge">Featured</span></div>' +
      '<p>Turn up to 4 phones into 120 Hz wireless PC gamepads with game rumble, QR pairing, custom layouts. Free, no ads, local Wi-Fi only.</p>' +
      '<a href="https://github.com/nandu8055/rumblelink-releases" target="_blank" rel="noopener">Get RumbleLink on GitHub ↗</a></div>' +
      '<div class="row"><b>Scalable E-Commerce Backend</b><small>JWT · RBAC · PostgreSQL · Docker · AWS</small></div>' +
      '<div class="row"><b>Real-Time Chat Application</b><small>WebSockets · Redis · JWT · in progress</small></div>' +
      '<div class="row"><b>Social Media REST API</b><small>Spring · MySQL · JWT · Docker</small></div></div>' +
      '<div class="cta-row"><button class="cta primary" id="rebuild-btn" type="button">↻ Rebuild the projects</button></div>',
    pet: "RumbleLink turns your phone into a proper gamepad — rumble and all. Try it, it's free." },
  { kicker: "District 04 · Maker Lab", title: "Hobbies, soldered",
    body: "The fun side of the bench: a home server feeding the TV, an ESP32 desk pet, a daily browser game and faceless video characters.",
    extra: '<div class="rows">' +
      '<div class="row"><b>Home Server + TV Player</b><small>Self-hosted media</small></div>' +
      '<div class="row"><b>Desk Pet</b><small>ESP32 · OLED face</small></div>' +
      '<div class="row"><b>Hunchle</b><small>Daily senses game</small></div>' +
      '<div class="row"><b>Video Characters</b><small>Reusable 2D cast</small></div></div>',
    pet: "Careful near the bench — something is always mid-experiment." },
  { kicker: "District 05 · Services", title: "Work with me",
    body: "Three stalls, three offers. Bug fixes, full Spring Boot backends, and FastAPI backends for web apps — priced fair, delivered clean.",
    extra: '<div class="rows">' +
      '<div class="row"><b>Spring Boot bug fix</b><small>JWT · JPA · REST</small></div>' +
      '<div class="row"><b>Spring Boot backend</b><small>Production-ready</small></div>' +
      '<div class="row"><b>FastAPI backend</b><small>Python web apps</small></div></div>' +
      '<div class="cta-row"><a class="cta primary" href="' + FIVERR + '" target="_blank" rel="noopener">See gigs on Fiverr ↗</a></div>',
    pet: "The middle stall is the popular one. Just saying." },
  { kicker: "District 06 · Contact", title: "The lighthouse is on",
    body: "Dusk finale. If you need a backend built or a stubborn bug hunted down, send a signal — I reply fast and keep it straightforward.",
    extra: '<div class="cta-row"><a class="cta primary" href="' + FIVERR + '" target="_blank" rel="noopener">Hire me on Fiverr ↗</a>' +
      '<button class="cta ghost" id="top-btn" type="button">↺ Back to Origin</button></div>',
    pet: "Tour complete. The beam stays on for you." }
];
