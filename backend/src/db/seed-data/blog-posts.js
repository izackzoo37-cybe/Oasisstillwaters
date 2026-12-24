"use strict";
/**
 * The four articles that were hard-coded in blog.html before the CMS,
 * moved here unchanged in wording so nothing published is lost.
 * Dates: the IDPD (3 Dec 2026) and Rusinga (20 Aug 2026) dates come from
 * the articles themselves. "Our Story" and the public-gathering post had
 * no date on the old page, so they are given dates that keep the old page
 * order — staff can set the real dates in Admin → Blog.
 */
module.exports = {
  categories: [
    { name: "Company News", description: "Updates from Oasis Still Waters Ltd." },
    { name: "Community & Sponsorship", description: "Community causes and events we sponsor." },
    { name: "Community & Events", description: "Community events and partnerships." },
    { name: "Business & Events", description: "Water supply for events, businesses and institutions." },
  ],
  posts: [
    {
      title: "Our Story",
      slug: "our-story",
      category: "Company News",
      tags: "about, kadongo",
      excerpt:
        "Oasis Still Waters is a growing Kenyan drinking water company committed to quality purified water and dependable service.",
      content: `<p>Oasis Still Waters is a growing Kenyan drinking water company committed to providing quality purified water and dependable service to households, businesses, institutions and events.</p>
<p>From our production base in Kadongo, we have progressively expanded our distribution footprint to bring Oasis Still Waters closer to customers across the region.</p>
<p><a href="/about.html">More about us</a></p>`,
      published_at: new Date().toISOString(),
    },
    {
      title: "Oasis Is Proud to Sponsor the International Day of Persons with Disabilities 2026",
      slug: "international-day-of-persons-with-disabilities-2026",
      category: "Community & Sponsorship",
      tags: "sponsorship, idpd, homa bay",
      excerpt:
        "Oasis Still Waters is one of the sponsors of this year's International Day of Persons with Disabilities at Ramula Chief's Camp, Homa Bay County.",
      featured_image: "/images/blog/idpd-2026-poster.jpg",
      featured_image_alt:
        "Official poster for the International Day of Persons with Disabilities 2026 at Ramula Chief's Camp, Homa Bay County, listing Oasis Still Waters among the partners",
      featured_image_caption: "3rd December 2026 · Ramula Chief's Camp, Homa Bay County",
      content: `<p>Oasis Still Waters is proud to be one of the sponsors of this year's <strong>International Day of Persons with Disabilities</strong>, held under the theme <em>"The CRPD at 20: Building on Progress, Advancing the Future."</em></p>
<p><strong>Event details</strong></p>
<ul>
<li><strong>Date:</strong> 3rd December 2026</li>
<li><strong>Venue:</strong> Ramula Chief's Camp</li>
<li><strong>Chief Guest:</strong> Hon. Gov. Gladys Wanga</li>
</ul>
<p>The celebration is backed by the County Government of Homa Bay and the National Council for Persons with Disabilities, with support from partners including Light for the World, Sightsavers, KenGen, Jared Otieno Foundation, DevLink, INUKA, SHOFCO, Love is Action, Universal Heart of Hope Care Kenya, Homabay County Disability Forum, Community AID Transformation Alliance Group, ADS Nyanza and Oasis Still Waters.</p>
<p>Supporting our community is part of who we are. We thank the organisers and fellow partners, and we are honoured to stand with persons with disabilities as the country marks 20 years of the CRPD.</p>`,
      published_at: "2026-12-03T09:00:00.000Z",
    },
    {
      title: "Oasis Proudly Partners the Rusinga Cycling Competition",
      slug: "rusinga-cycling-competition-2026",
      category: "Community & Events",
      tags: "cycling, rusinga, sponsorship",
      excerpt:
        "Oasis Still Waters kept riders, marshals and spectators hydrated as an official partner of the Rusinga Cycling Competition on Rusinga Island.",
      featured_image: "/images/blog/rusinga-01.jpg",
      featured_image_alt:
        "The Oasis Still Waters partner banner for the Rusinga Cycling Competition, displayed at the event entrance",
      featured_image_caption: "August 20, 2026 · Rusinga Island, Homa Bay County",
      content: `<p>On <strong>August 20th, 2026</strong>, riders from across Homa Bay County and beyond gathered on the shores of Lake Victoria for the <strong>Rusinga Cycling Competition</strong> — a day of races, community spirit and scenic lakeside routes across Rusinga Island. Oasis Still Waters Ltd was proud to stand alongside the organisers as an official partner, keeping every rider, marshal and spectator hydrated with purified drinking water from start to finish.</p>
<p>True to the event's theme — <em>"Ride. Challenge. Discover Rusinga."</em> — the competition brought together cyclists of all levels for a route that wound through the island's hills and along the water's edge, with the Oasis banner marking the starting point where teams gathered, checked their bikes and prepared for the day ahead.</p>
<blockquote>"Ride. Challenge. Discover Rusinga." — event tagline, Rusinga Cycling Competition 2026</blockquote>
<p><img src="/images/blog/rusinga-02.jpg" alt="Cyclists posing with their bikes beside the Oasis Still Waters banner before the Rusinga Cycling Competition"></p>
<p>For Oasis, sponsoring community sport is a natural extension of what the brand already stands for: reliability, endurance and showing up for the people of Homa Bay County — whether that's a household's daily water delivery or a rider's water bottle handed over mid-race. It was also a chance to meet many of the customers and neighbours the Kadongo, Migori, Oyugis and Mbita branches serve every day, face to face.</p>
<h3>Event Highlights</h3>
<ul>
<li>Exciting Races</li>
<li>Community Fun</li>
<li>Scenic Views</li>
<li>Great Prizes</li>
</ul>
<p><img src="/images/blog/rusinga-03.jpg" alt="A larger group of cyclists gathered with their bikes ahead of the Rusinga Cycling Competition"></p>
<p><img src="/images/blog/rusinga-04.jpg" alt="Riders and their bikes lined up next to the Oasis Still Waters Rusinga Cycling banner"></p>
<p>Congratulations to every rider who took part, and a big thank-you to the organisers for welcoming Oasis Still Waters as a partner. We're already looking forward to next year's edition — and to more community events across Homa Bay County in the meantime.</p>`,
      published_at: "2026-08-20T09:00:00.000Z",
    },
    {
      title: "Oasis Still Waters Supplies a Recent Public Gathering",
      slug: "public-gathering-water-supply",
      category: "Business & Events",
      tags: "events, supply",
      excerpt:
        "Oasis Still Waters supplied purified drinking water for a public gathering attended by local leaders, officials and members of the community.",
      featured_image: "/images/blog/public-event-01.jpg",
      featured_image_alt:
        "Guests and officials seated at a recent public event supplied with drinking water by Oasis Still Waters",
      content: `<p>Oasis Still Waters Ltd was recently called on to supply purified drinking water for a public gathering attended by local leaders, officials and members of the community. Events like this bring together large crowds for hours at a time, and dependable hydration for everyone present — guests, dignitaries, organisers and security teams alike — is easy to take for granted until it isn't there.</p>
<p>It's the same reliable service Oasis brings to weddings, conferences, sports days, school functions and other gatherings across Homa Bay County: water delivered on time, in the quantities needed, so organisers can focus on the event itself.</p>
<p><a href="/business.html">Business &amp; Events info</a></p>`,
      published_at: "2026-08-19T09:00:00.000Z",
    },
  ],
};
