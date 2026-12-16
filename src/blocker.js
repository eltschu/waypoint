'use strict';

// Waypoint's tracker & ad blocker: a built-in list of well-known advertising and
// tracking servers. Requests a page makes to them are cancelled; the page itself
// (and anything it loads from its own site) is never touched.
//
// This is deliberately a domain list, not a full filter engine: it stops the
// third-party trackers and ad networks that follow you between sites, which is
// most of the privacy win, without breaking pages. Ads a site serves from its
// own servers (YouTube, for example) are not affected.

const DOMAINS = `
  doubleclick.net googlesyndication.com googleadservices.com google-analytics.com
  googletagmanager.com googletagservices.com adservice.google.com pagead2.googlesyndication.com
  analytics.google.com ssl.google-analytics.com app-measurement.com firebaselogging.googleapis.com
  imasdk.googleapis.com 2mdn.net admob.com adsense.com
  connect.facebook.net pixel.facebook.com an.facebook.com graph.instagram.com
  ads.linkedin.com px.ads.linkedin.com snap.licdn.com
  ads-twitter.com static.ads-twitter.com analytics.twitter.com ads-api.twitter.com
  bat.bing.com clarity.ms c.bing.com ads.microsoft.com
  amazon-adsystem.com aax.amazon-adsystem.com assoc-amazon.com
  adnxs.com adnxs-simple.com adsrvr.org criteo.com criteo.net casalemedia.com
  rubiconproject.com pubmatic.com openx.net openx.com indexexchange.com
  taboola.com outbrain.com outbrainimg.com revcontent.com mgid.com zergnet.com
  scorecardresearch.com quantserve.com quantcount.com comscore.com imrworldwide.com
  moatads.com moatpixel.com doubleverify.com adsafeprotected.com iasds01.com
  chartbeat.com chartbeat.net parsely.com
  hotjar.com hotjar.io mouseflow.com fullstory.com luckyorange.com crazyegg.com
  inspectlet.com smartlook.com logrocket.io logrocket.com
  mixpanel.com segment.io segment.com cdn.segment.com api.segment.io
  amplitude.com heapanalytics.com kissmetrics.com
  newrelic.com nr-data.net bugsnag.com
  optimizely.com cdn.optimizely.com
  demdex.net omtrdc.net everesttech.net 2o7.net
  adform.net adformdn.com smartadserver.com teads.tv sharethrough.com
  33across.com media.net yieldmo.com triplelift.com 3lift.com gumgum.com
  sovrn.com lijit.com bidswitch.net contextweb.com districtm.io
  spotxchange.com spotx.tv springserve.com yieldlab.net
  adroll.com advertising.com aol.com/ads bluekai.com krxd.net exelator.com
  tapad.com rlcdn.com liveramp.com agkn.com crwdcntrl.net
  bounceexchange.com bluecava.com eyeota.net lotame.com
  zedo.com yieldify.com mathtag.com mediamath.com
  turn.com serving-sys.com sizmek.com flashtalking.com
  ad.atdmt.com atdmt.com atwola.com
  adition.com adtech.de adtechus.com
  propellerads.com popads.net popcash.net adcash.com exoclick.com
  juicyads.com trafficjunky.com trafficjunky.net
  hit.gemius.pl gemius.pl
  yandex.ru/ads mc.yandex.ru an.yandex.ru adfox.ru
  tiktok.com/i18n/pixel analytics.tiktok.com ads.tiktok.com
  ads.pinterest.com ct.pinterest.com
  ads.reddit.com events.redditmedia.com alb.reddit.com
  sc-static.net tr.snapchat.com
  quora.com/_/ad
  ad.doubleclick.net stats.g.doubleclick.net
  branch.io app.link
  onesignal.com pushwoosh.com
  addthis.com addthisedge.com sharethis.com
  disqusads.com
  yieldmanager.com
  adsymptotic.com
  adhigh.net
  cdn.taboola.com
  trc.taboola.com
  widgets.outbrain.com
`;

// Entries with a path (like "aol.com/ads") are kept out: this matcher works on hosts.
const BLOCKED = new Set(DOMAINS.split(/\s+/).filter((d) => d && !d.includes('/')));

/** The blocked domain a host belongs to, or '' when the host is fine. */
function match(host) {
  host = String(host || '').toLowerCase().replace(/\.$/, '');
  let h = host;
  while (h) {
    if (BLOCKED.has(h)) return h;
    const dot = h.indexOf('.');
    if (dot < 0) break;
    h = h.slice(dot + 1);
  }
  return '';
}

/** Rough "same site" test: two hosts share their last two labels (enough for this list). */
function sameSite(a, b) {
  const tail = (h) => String(h || '').toLowerCase().split('.').slice(-2).join('.');
  return !!a && !!b && tail(a) === tail(b);
}

module.exports = { match, sameSite, size: BLOCKED.size };
