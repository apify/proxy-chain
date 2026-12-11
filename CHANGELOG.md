# Changelog

All notable changes to this project will be documented in this file.

<!-- git-cliff-unreleased-start -->

<!-- git-cliff-unreleased-end -->

## [3.0.4](https://github.com/apify/proxy-chain/releases/tag/v3.0.4) (2026-12-11)

### 🐛 Bug Fixes

- Destroy sockets of refused and half-closed CONNECT tunnels ([#763](https://github.com/apify/proxy-chain/pull/763)) ([00a6c9f](https://github.com/apify/proxy-chain/commit/00a6c9f7d886e6235d98b10b6e1a2ca619854313)) by [@bliuchak](https://github.com/bliuchak), closes [#751](https://github.com/apify/proxy-chain/issues/751)
- Do not handle requests on unregistered or destroyed sockets ([#787](https://github.com/apify/proxy-chain/pull/787)) ([aaa35a9](https://github.com/apify/proxy-chain/commit/aaa35a94fdc49489aaedb7f069f94a65aa1526c1)) by [@VojtaM39](https://github.com/VojtaM39)

## [3.0.3](https://github.com/apify/proxy-chain/releases/tag/v3.0.3) (2026-11-09)

### 🐛 Bug Fixes

- Re-frame forwarded responses to prevent client-side desync ([#744](https://github.com/apify/proxy-chain/pull/744)) ([30ee127](https://github.com/apify/proxy-chain/commit/30ee12730fe38219fb7922d5d871aea5a907c324)) by [@VojtaM39](https://github.com/VojtaM39)


## [3.0.2](https://github.com/apify/proxy-chain/releases/tag/v3.0.2) (2026-11-09)

### 🐛 Bug Fixes

- Prevent process crash from sync throw in forward() ([#737](https://github.com/apify/proxy-chain/pull/737)) ([99534e2](https://github.com/apify/proxy-chain/commit/99534e2a8b64f9c981b1831538ced56a301bbde2)) by [@VojtaM39](https://github.com/VojtaM39)
- Prevent request smuggling in HTTP forwarding ([#738](https://github.com/apify/proxy-chain/pull/738)) ([1847f20](https://github.com/apify/proxy-chain/commit/1847f205823f262af2667b7406c3f283198735fe)) by [@VojtaM39](https://github.com/VojtaM39)


## [3.0.1](https://github.com/apify/proxy-chain/releases/tag/v3.0.1) (2026-09-08)

### 🐛 Bug Fixes

- **pkg:** Soften devEngines onFail to warn under pnpm 10 ([#662](https://github.com/apify/proxy-chain/pull/662)) ([ee6b38d](https://github.com/apify/proxy-chain/commit/ee6b38dc24b7249fa9b9891f4efc826e5b94f26f)) by [@B4nan](https://github.com/B4nan)
- **forward:** Destroy outbound socket when client disconnects early ([#671](https://github.com/apify/proxy-chain/pull/671)) ([eb3a6a9](https://github.com/apify/proxy-chain/commit/eb3a6a996350dae200bb62d01b377b00af6bde68)) by [@bliuchak](https://github.com/bliuchak), closes [#670](https://github.com/apify/proxy-chain/issues/670)
- Don&#x27;t listen on every interface in createTunnel ([#675](https://github.com/apify/proxy-chain/pull/675)) ([1c74b5e](https://github.com/apify/proxy-chain/commit/1c74b5ea38f77c697c04cbc10c29a9d9541edb70)) by [@VojtaM39](https://github.com/VojtaM39)
- Remove outdated proxy package workaround ([#695](https://github.com/apify/proxy-chain/pull/695)) ([be19d76](https://github.com/apify/proxy-chain/commit/be19d760289529e5bc0d6a7c76e94ef18d1a96d6)) by [@VojtaM39](https://github.com/VojtaM39)
- Set explicit rootDir for TS ([#696](https://github.com/apify/proxy-chain/pull/696)) ([e6e94e2](https://github.com/apify/proxy-chain/commit/e6e94e2586f9774bcd32c3e845699b244174bfac)) by [@VojtaM39](https://github.com/VojtaM39)


## 3.0.0 / 2026-05-19

This is a major release that modernizes the codebase. The runtime behavior of the
proxy server itself is unchanged; the breaking changes are about how you import,
package, and call the library.

- **BREAKING:** Dropped support for Node.js older than `20.11`. The minimum supported
  version is now Node.js `20.11`.
  See [#638](https://github.com/apify/proxy-chain/pull/638),
  [#654](https://github.com/apify/proxy-chain/pull/654).
- **BREAKING:** The package is now ESM-only (`"type": "module"` in `package.json`).
  Use `import` instead of `require()`. CommonJS consumers must migrate to ESM
  (or use a dynamic `import()`).
  See [#654](https://github.com/apify/proxy-chain/pull/654).
- **BREAKING:** Removed Node.js-style callbacks from the entire public API.
  `Server#listen()`, `Server#close()`, `anonymizeProxy()`,
  `closeAnonymizedProxy()`, `createTunnel()`, and `closeTunnel()` now return a
  `Promise` only - use `await` or `.then()`.
  See [#656](https://github.com/apify/proxy-chain/pull/656).

- **BREAKING:** `CustomResponse` is now a `type`-only export. If you were importing
  it as a value, switch to `import type { CustomResponse } from 'proxy-chain'`.
  See [#654](https://github.com/apify/proxy-chain/pull/654).
- Upgraded TypeScript to v5 and adopted `NodeNext` module resolution with
  `verbatimModuleSyntax`.
  See [#655](https://github.com/apify/proxy-chain/pull/655).
- Added Bun runtime support. The library now loads cleanly under Bun and is
  validated on every PR via a dedicated `Unit tests (Bun)` job, plus an
  `E2E tests (Bun, compatible)` job that runs a curated Bun-safe subset of the
  e2e suite. A `full` toggle for running the entire e2e suite under Bun is
  available via workflow dispatch.
  See [#650](https://github.com/apify/proxy-chain/pull/650).
- Internal: removed the unused `typeSocket` assertion helper.
  See [#653](https://github.com/apify/proxy-chain/pull/653).
- Internal: reorganized tests into `test/unit/` and `test/e2e/` directories
  and split the CI workflow into separate `unit`, `e2e`, and `lint` jobs.
  See [#651](https://github.com/apify/proxy-chain/pull/651).

## 2.0.1 / 2022-05-02

- Simplify code, fix tests, move to TypeScript [#162](https://github.com/apify/proxy-chain/pull/162)
- Bugfix: Memory leak in createTunnel [#160](https://github.com/apify/proxy-chain/issues/160)
- Bugfix: Proxy fails to handle non-standard HTTP response in HTTP forwarding mode, on certain websites [#107](https://github.com/apify/proxy-chain/issues/107)
- Pass proxyChainId to tunnelConnectResponded [#173](https://github.com/apify/proxy-chain/pull/173)
- feat: accept custom port for proxy anonymization [#214](https://github.com/apify/proxy-chain/pull/214)
- fix: socket close race condition
- feat: closeConnection by id [#176](https://github.com/apify/proxy-chain/pull/176)
- feat: custom dns lookup [#175](https://github.com/apify/proxy-chain/pull/175)

## 1.0.3 / 2021-08-17

- Fixed `EventEmitter` memory leak (see issue [#81](https://github.com/apify/proxy-chain/issues/81))
- Added automated tests for Node 16
- Updated dev dependencies

## 1.0.2 / 2021-04-14

- Bugfix: `closeTunnel()` function didn't work because of `runningServers[port].connections.forEach is not a function` error (see issue [#127](https://github.com/apify/proxy-chain/issues/127))

## 1.0.1 / 2021-04-09

- Bugfix: `parseUrl()` result now always includes port for `http(s)`, `ftp` and `ws(s)` (even if explicitly specified port is the default one)
  This fixes [#123](https://github.com/apify/proxy-chain/issues/123).

## 1.0.0 / 2021-03-17

- **BREAKING:** The `parseUrl()` function slightly changed its behavior (see README for details):
  - it no longer returns an object on invalid URLs and throws an exception instead
  - it URI-decodes username and password if possible
      (if not, the function keeps the username and password as is)
  - it adds back `auth` property for better backwards compatibility
- The above change should make it possible to pass upstream proxy URLs containing
  special characters, such as `http://user:pass:wrd@proxy.example.com`
  or `http://us%35er:passwrd@proxy.example.com`. The parsing is done on a best-effort basis.
  The safest way is to always URI-encode username and password before constructing
  the URL, according to RFC 3986.
  This change should finally fix issues:
  [#89](https://github.com/apify/proxy-chain/issues/89),
  [#67](https://github.com/apify/proxy-chain/issues/67),
  and [#108](https://github.com/apify/proxy-chain/issues/108)
- **BREAKING:** Improved error handling in `createTunnel()` and `prepareRequestFunction()` functions
  and provided better error messages. Both functions now fail if the upstream proxy
  URL contains colon (`:`) character in the username, in order to comply with RFC 7617.
  The functions now fail fast with a reasonable error, rather later and with cryptic errors.
- **BREAKING:** The `createTunnel()` function now lets the system assign potentially
  random listening TCP port, instead of the previous selection from range from 20000 to 60000.
- **BREAKING:** The undocumented `findFreePort()` function was moved from tools.js to test/tools.js
- Added the [ability to access proxy CONNECT headers](https://github.com/apify/proxy-chain#accessing-the-connect-response-headers-for-proxy-tunneling) for proxy tunneling.
- Removed dependency on Node.js internal modules, hopefully allowing usage of this library in Electron.
- Got rid of the "portastic" NPM package and thus reduced bundle size by ~50%
- Various code improvements and better tests.
- Updated packages.

## 0.4.9 / 2021-01-26

- Bugfix: Added back the `scheme` field to result from `parseUrl()`

## 0.4.8 / 2021-01-26

- Bugfix: `parseUrl()` function now handles IPv6 and other previously unsupported URLs.
  Fixes issues [#89](https://github.com/apify/proxy-chain/issues/89)
  and [#67](https://github.com/apify/proxy-chain/issues/67).

## 0.4.7 / 2021-01-19

- Bugfix: `closeTunnel()` function was returning invalid value.
  see PR [#98](https://github.com/apify/proxy-chain/pull/101).

## 0.4.6 / 2020-11-09

- `Proxy.Server` now supports `port: 0` option to assign the port randomly,
  see PR [#98](https://github.com/apify/proxy-chain/pull/98).
- `anonymizeProxy()` now uses the above port assignment rather than polling for random port => better performance
- Updated NPM packages

## 0.4.5 / 2020-05-15

- Added checks for closed handlers, in order to prevent the `Cannot read property 'pipe' of null` errors
  (see issue [#64](https://github.com/apify/proxy-chain/issues/64))

## 0.4.4 / 2020-03-12

- Attempt to fix an unhandled exception in `HandlerTunnelChain.onTrgRequestConnect`
  (see issue [#64](https://github.com/apify/proxy-chain/issues/64))
- Code cleanup

## 0.4.3 / 2020-03-08

- Fixed unhandled `TypeError: Cannot read property '_httpMessage' of null` exception
  in `HandlerTunnelChain.onTrgRequestConnect` (see issue [#63](https://github.com/apify/proxy-chain/issues/63))

## 0.4.2 / 2020-02-28

- Bugfix: Prevented attempted double-sending of certain HTTP responses to client,
  which might have caused some esoteric errors
- Error responses now by default have `Content-Type: text/plain; charset=utf-8` instead
  of `text/html; charset=utf-8` or missing one.

## 0.4.1 / 2020-02-22

- Increased socket end/destroy timeouts from 100ms to 1000ms, to ensure the client
  receives the data.

## 0.4.0 / 2020-02-22

- **BREAKING CHANGE**: Dropped support for Node.js 9 and lower.
- BUGFIX: Consume source socket errors to avoid unhandled exceptions.
  Fixes [Issue #53](https://github.com/apify/proxy-chain/issues/53).
- BUGFIX: Renamed misspelled `Trailers` HTTP header to `Trailer`.
- Replaced `bluebird` dependency with native Promises.
- Upgraded NPM dev dependencies.
- Fixed broken tests caused by newly introduced strict HTTP parsing in Node.js.
- Fixed broken test on Node.js 10 by adding `NODE_OPTIONS=--insecure-http-parser` env var to `npm test`.

## 0.3.3 / 2019-12-27

- More informative messages for "Invalid upstreamProxyUrl" errors

## 0.3.2 / 2019-09-17

- Bugfix: Prevent the `"TypeError: hostHeader.startsWith is not a function` error
  in `HandlerForward` by not forwarding duplicate `Host` headers

## 0.3.1 / 2019-09-07

- **BREAKING CHANGE**: `closeAnonymizedProxy` throws on invalid proxy URL
- Bugfix: Attempt to prevent the unhandled "write after end" error
- Bugfix: Proxy no longer attempts to forward invalid
  HTTP status codes and fails with 500 Internal Server Error
- Fixed closing of sockets on Node 10+
- Fixed and improved unit tests to also work on Node 10+, update dev dependencies
- Changed HTTP 200 message from `Connection established` to `Connection Established`
  to be according to standards
- Proxy source/target sockets are set to no delay (i.e. disabled Nagle's algorithm), to avoid any caching delays
- Improved logging

## 0.2.7 / 2018-02-19

- Updated README

## 0.2.6 / 2018-12-27

- Bugfix: Added `Host` header to `HTTP CONNECT` requests to upstream proxies

## 0.2.5 / 2018-09-10

- Bugfix: Invalid request headers broke proxy chain connection. Now they will be skipped instead.

## 0.2.4 / 2018-07-27

- Bugfix: large custom responses were not delivered completely because the socket was closed too early

## 0.2.3 / 2018-06-21

- Bugfix: 'requestFailed' was emitting `{ request, err }` instead of `{ request, error }`

## 0.2.2 / 2018-06-19

- BREAKING: The 'requestFailed' event now emits object `{ request, error }` instead of just `error`

## 0.1.35 / 2018-06-12

- Bugfix: When target URL cannot be parsed instead of crashing, throw RequestError

## 0.1.34 / 2018-06-08

- Minor improvement: HandlerBase.fail() now supports RequestError

## 0.1.33 / 2018-06-08

- Renamed `customResponseFunc` to `customResponseFunction` and changed parameters for more clarity

## 0.1.32 / 2018-06-08

- Added `customResponseFunc` option to `prepareRequestFunction` to support custom response to HTTP requests

## 0.1.31 / 2018-05-21

- Updated project homepage in package.json

## 0.1.29 / 2018-04-15

- Fix: anonymizeProxy() now supports upstream proxies with empty password

## 0.1.28 / 2018-03-27

- Added `createTunnel()` function to create tunnels through HTTP proxies for arbitrary TCP network connections
  (eq. connection to mongodb/sql database through HTTP proxy)

## 0.1.27 / 2018-03-05

- Better error messages for common network errors
- Pass headers from target socket in HTTPS tunnel chains

## 0.1.26 / 2018-02-14

- If connection is denied because of authentication error, optionally "prepareRequestFunction" can provide error message.

## 0.1.25 / 2018-02-12

- When connection is only through socket, close srcSocket when trgSocket ends

## 0.1.24 / 2018-02-09

- Fixed incorrect closing of ServerResponse object which caused phantomjs to mark resource requests as errors.

## 0.1.23 / 2018-02-07

- Fixed missing variable in "Incorrect protocol" error message.

## 0.1.22 / 2018-02-05

- Renamed project's GitHub organization

## 0.1.21 / 2018-01-26

- Added Server.getConnectionIds() function

## 0.1.20 / 2018-01-26

- Fixed "TypeError: The header content contains invalid characters" bug

## 0.1.19 / 2018-01-25

- fixed uncaught error events, code improved

## 0.1.18 / 2018-01-25

- fixed a memory leak, improved logging and consolidated code

## 0.1.17 / 2018-01-23

- added `connectionClosed` event to notify users about closed proxy connections

## 0.1.16 / 2018-01-09

- added measuring of proxy stats - see `getConnectionStats()` function

## 0.1.14 / 2017-12-19

- added support for multiple headers with the same name (thx shershennm)

## 0.0.1 / 2017-11-06

- Project created
