/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "29afdafa85c541847fd8e392a2009f5f"
  }, {
    "url": "pwa-512x512.png",
    "revision": "80e6d3f26e708b93c29735e9a105dfa1"
  }, {
    "url": "pwa-192x192.png",
    "revision": "74a603af0e5f2b14d0831ee3f0dba1f8"
  }, {
    "url": "index.html",
    "revision": "e3280a661f52369c77dcca51ca8de3d4"
  }, {
    "url": "icon.svg",
    "revision": "d57b293856ff45a00aa6d0da2a6c9e42"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "44a3b3c867a3a89d6356400db7d27fa4"
  }, {
    "url": "assets/index-pvq_osvY.js",
    "revision": null
  }, {
    "url": "assets/index-ChXtcSyx.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "44a3b3c867a3a89d6356400db7d27fa4"
  }, {
    "url": "icon.svg",
    "revision": "d57b293856ff45a00aa6d0da2a6c9e42"
  }, {
    "url": "pwa-192x192.png",
    "revision": "74a603af0e5f2b14d0831ee3f0dba1f8"
  }, {
    "url": "pwa-512x512.png",
    "revision": "80e6d3f26e708b93c29735e9a105dfa1"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "29afdafa85c541847fd8e392a2009f5f"
  }, {
    "url": "manifest.webmanifest",
    "revision": "ecee2d90a199576a88e93c7b33c2eed9"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api/, /^\/ws/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
