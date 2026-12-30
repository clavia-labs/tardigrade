# Changelog

## [0.62.0](https://github.com/clavia-labs/tardigrade/compare/v0.61.0...v0.62.0) (2026-12-30)


### Features

* **blood:** add anthropic and openai responses ([#916](https://github.com/clavia-labs/tardigrade/issues/916)) ([2626d26](https://github.com/clavia-labs/tardigrade/commit/2626d26791d289e1a383f1ad9768cf8aadcf2fd4))
* **blood:** add cloudflare agent starter ([#920](https://github.com/clavia-labs/tardigrade/issues/920)) ([a8665f5](https://github.com/clavia-labs/tardigrade/commit/a8665f565441d982c4fa49f705d55a913ae3773e))
* **blood:** add code mode sandbox ([#922](https://github.com/clavia-labs/tardigrade/issues/922)) ([f734d41](https://github.com/clavia-labs/tardigrade/commit/f734d41f31caa9527339a277daa0c6811a0da23c))
* **blood:** add durable effect retry ([#921](https://github.com/clavia-labs/tardigrade/issues/921)) ([fb83264](https://github.com/clavia-labs/tardigrade/commit/fb83264e9b7a2b4c159b32533d95ce1a45539fdb))
* **blood:** add durable workflow actor ([#906](https://github.com/clavia-labs/tardigrade/issues/906)) ([2933173](https://github.com/clavia-labs/tardigrade/commit/2933173d63f06212cb461d9d6620a1b7f442fe5a))
* **blood:** add experimental blood framework ([#904](https://github.com/clavia-labs/tardigrade/issues/904)) ([103220d](https://github.com/clavia-labs/tardigrade/commit/103220d02494fb77795a6f5f47966bfe24a6bb3b))
* **blood:** add opaque model continuation ([#918](https://github.com/clavia-labs/tardigrade/issues/918)) ([a023ab4](https://github.com/clavia-labs/tardigrade/commit/a023ab4c14d5ac86cd26f4b78b7ecae9bf511a12))
* **blood:** add projection clipping & read ([#909](https://github.com/clavia-labs/tardigrade/issues/909)) ([32936a3](https://github.com/clavia-labs/tardigrade/commit/32936a3687da0afa64878ab43148dd0f14971455))
* **blood:** add threads query library ([#907](https://github.com/clavia-labs/tardigrade/issues/907)) ([a33bb3a](https://github.com/clavia-labs/tardigrade/commit/a33bb3ad4c85742da67dd8da5f7ec95f41ca9a0c))
* **blood:** add token-budgeted compaction ([#910](https://github.com/clavia-labs/tardigrade/issues/910)) ([59f62a3](https://github.com/clavia-labs/tardigrade/commit/59f62a3f43b0b1faab8d6a0424e3ff1635f4daef))
* **blood:** add turn cancellation ([#923](https://github.com/clavia-labs/tardigrade/issues/923)) ([b494a13](https://github.com/clavia-labs/tardigrade/commit/b494a134f0df01cd881e812d61b5d57df9ea5570))
* **blood:** add typed schema and tools ([#912](https://github.com/clavia-labs/tardigrade/issues/912)) ([d1e7a2d](https://github.com/clavia-labs/tardigrade/commit/d1e7a2d120db08a316cc3516ca5ba9d0fdc1e542))
* **blood:** add wasm HostIo driver ([#908](https://github.com/clavia-labs/tardigrade/issues/908)) ([7ae73f7](https://github.com/clavia-labs/tardigrade/commit/7ae73f7c272d2d8c4096230ec6eec66ad56571c2))
* **blood:** add wasm sse streaming ([#917](https://github.com/clavia-labs/tardigrade/issues/917)) ([37e967e](https://github.com/clavia-labs/tardigrade/commit/37e967e69518fc07297fdac944dfde8edeccbcff))
* **blood:** add workspace library ([#925](https://github.com/clavia-labs/tardigrade/issues/925)) ([58acd5c](https://github.com/clavia-labs/tardigrade/commit/58acd5c0c640e41fc75cb7ab32b45bc05e4a869e))

## [0.61.0](https://github.com/clavia-labs/tardigrade/compare/v0.60.0...v0.61.0) (2026-12-09)


### Features

* **agent:** add model & permission methods ([#897](https://github.com/clavia-labs/tardigrade/issues/897)) ([cc2738e](https://github.com/clavia-labs/tardigrade/commit/cc2738edd1f6b46275793f43c3b99470e65bb103))
* **agent:** journal compaction policy ([#896](https://github.com/clavia-labs/tardigrade/issues/896)) ([8eba738](https://github.com/clavia-labs/tardigrade/commit/8eba738db76d0d29642617d3c6aa85a31c48b583))
* **cloudflare:** add bindings resolver ([#894](https://github.com/clavia-labs/tardigrade/issues/894)) ([41a3063](https://github.com/clavia-labs/tardigrade/commit/41a3063daffb9c7ff3ebba065fef3e152107011e))
* **core:** add act recovery hooks ([#895](https://github.com/clavia-labs/tardigrade/issues/895)) ([df30dcb](https://github.com/clavia-labs/tardigrade/commit/df30dcbd65a8eb476f144e9f95dbbe5ed0657f67))
* **platform:** add bounded thread read ([#898](https://github.com/clavia-labs/tardigrade/issues/898)) ([683e943](https://github.com/clavia-labs/tardigrade/commit/683e9432537433a5fd6dcb395f583032817fd3e7))
* **platform:** add node local host ([#892](https://github.com/clavia-labs/tardigrade/issues/892)) ([38c68d6](https://github.com/clavia-labs/tardigrade/commit/38c68d6e9ac5bee5452f81ff0444a41241707e14))


### Bug Fixes

* **core:** close empty tool inputs ([#888](https://github.com/clavia-labs/tardigrade/issues/888)) ([1a82ce8](https://github.com/clavia-labs/tardigrade/commit/1a82ce82ab9e7a4e5501c51707b822fe8f0a1cfc))

## [0.60.0](https://github.com/clavia-labs/tardigrade/compare/v0.59.0...v0.60.0) (2026-12-04)


### Features

* **exporter:** add duckdb event store ([#885](https://github.com/clavia-labs/tardigrade/issues/885)) ([95a9b90](https://github.com/clavia-labs/tardigrade/commit/95a9b902f47ca5f10c2d896919c3d85d2027c420))
* **platform:** export thread events ([#878](https://github.com/clavia-labs/tardigrade/issues/878)) ([30cd736](https://github.com/clavia-labs/tardigrade/commit/30cd7364420e9fc556b198b0593e413e9295639f))


### Bug Fixes

* **agent:** retry stream gaps ([#875](https://github.com/clavia-labs/tardigrade/issues/875)) ([8bd5862](https://github.com/clavia-labs/tardigrade/commit/8bd5862f2a44b27b098a0dcbc560651fdc8bffaa))
* **scheduler:** isolate wake deliveries ([#877](https://github.com/clavia-labs/tardigrade/issues/877)) ([5c7c9c0](https://github.com/clavia-labs/tardigrade/commit/5c7c9c0a3800ebe0e66eead153afcc3dc96c714a))

## [0.59.0](https://github.com/clavia-labs/tardigrade/compare/v0.58.0...v0.59.0) (2026-11-15)


### Features

* compose actor programs ([#864](https://github.com/clavia-labs/tardigrade/issues/864)) ([baee75a](https://github.com/clavia-labs/tardigrade/commit/baee75ad934f3fc7b3b3e40ef3e49e22cf422934))

## [0.58.0](https://github.com/clavia-labs/tardigrade/compare/v0.57.0...v0.58.0) (2026-11-13)


### Features

* add dynamic agent context ([#862](https://github.com/clavia-labs/tardigrade/issues/862)) ([a63d11c](https://github.com/clavia-labs/tardigrade/commit/a63d11c49d64a9b320303e9f7063be87badcbe25))
* preserve native prompt blocks ([#863](https://github.com/clavia-labs/tardigrade/issues/863)) ([9f8132b](https://github.com/clavia-labs/tardigrade/commit/9f8132b692ac80493ff6cbd2ce29433c59466ea6))


### Bug Fixes

* improve tool error recovery ([#860](https://github.com/clavia-labs/tardigrade/issues/860)) ([29589b0](https://github.com/clavia-labs/tardigrade/commit/29589b0f3f78e508d99bac73037098bb087e2686))

## [0.57.0](https://github.com/clavia-labs/tardigrade/compare/v0.56.0...v0.57.0) (2026-11-13)


### Features

* simplify libraries and hosting ([#856](https://github.com/clavia-labs/tardigrade/issues/856)) ([13214a5](https://github.com/clavia-labs/tardigrade/commit/13214a51db599007d36e6668f82b4da59edc5030))

## [0.56.0](https://github.com/clavia-labs/tardigrade/compare/v0.55.0...v0.56.0) (2026-11-09)


### Features

* **log:** add durable recall ([#847](https://github.com/clavia-labs/tardigrade/issues/847)) ([c6c8bc2](https://github.com/clavia-labs/tardigrade/commit/c6c8bc2915e2a36441d031f04bc5fc0c18aaccbc))
* **platform:** add boxd workspace ([#848](https://github.com/clavia-labs/tardigrade/issues/848)) ([6a8e225](https://github.com/clavia-labs/tardigrade/commit/6a8e2250f2efc091cb10e97127b11bce98dfac55))

## [0.55.0](https://github.com/clavia-labs/tardigrade/compare/v0.54.0...v0.55.0) (2026-11-07)


### Features

* **client:** add remote methods ([#850](https://github.com/clavia-labs/tardigrade/issues/850)) ([ae61c36](https://github.com/clavia-labs/tardigrade/commit/ae61c364add81894c92d050167b5a8a1b6f5ff59))

## [0.54.0](https://github.com/clavia-labs/tardigrade/compare/v0.53.0...v0.54.0) (2026-11-05)


### ⚠ BREAKING CHANGES

* **deps:** bump effect 4.1.2

### Miscellaneous Chores

* **deps:** bump effect 4.1.2 ([8b64352](https://github.com/clavia-labs/tardigrade/commit/8b6435284e380a12f6c5ddd8c828a4e876857c14))

## [0.53.0](https://github.com/clavia-labs/tardigrade/compare/v0.52.0...v0.53.0) (2026-11-04)


### Features

* **workspace:** support durable workspaces ([#839](https://github.com/clavia-labs/tardigrade/issues/839)) ([8365852](https://github.com/clavia-labs/tardigrade/commit/8365852f5b85a3732e1cf4c8b965d2ab8c54cb84))


### Bug Fixes

* **test:** separate crash scenarios ([#842](https://github.com/clavia-labs/tardigrade/issues/842)) ([b825cf7](https://github.com/clavia-labs/tardigrade/commit/b825cf7870745aa1eb179109393c2b5594fb9205))

## [0.52.0](https://github.com/clavia-labs/tardigrade/compare/v0.51.0...v0.52.0) (2026-11-02)


### Features

* **agent:** add agent template ([#835](https://github.com/clavia-labs/tardigrade/issues/835)) ([07cf9d9](https://github.com/clavia-labs/tardigrade/commit/07cf9d94113ac90b227993f42dd9daabb30daf44))
* **core:** add durable logs ([#817](https://github.com/clavia-labs/tardigrade/issues/817)) ([c446564](https://github.com/clavia-labs/tardigrade/commit/c446564a0f5d07c2ded14acb8249275d63625aaa))
* **core:** add typed logs ([#818](https://github.com/clavia-labs/tardigrade/issues/818)) ([884797a](https://github.com/clavia-labs/tardigrade/commit/884797a9698c97d44f9ae050c0ee6c95d099cdc5))
* **core:** durable atom families ([#811](https://github.com/clavia-labs/tardigrade/issues/811)) ([40e0d16](https://github.com/clavia-labs/tardigrade/commit/40e0d162c9141b298fe2031c7bb912e9f7c6fa24))
* **core:** support unbounded promises ([#814](https://github.com/clavia-labs/tardigrade/issues/814)) ([db99119](https://github.com/clavia-labs/tardigrade/commit/db991190ee2ce33edb257577d454c799942afa09))
* **core:** unify atom checkpoints ([#832](https://github.com/clavia-labs/tardigrade/issues/832)) ([0c47549](https://github.com/clavia-labs/tardigrade/commit/0c47549047ca6120f4619adec2a12abab48bcc79))
* **model:** support image URLs ([#821](https://github.com/clavia-labs/tardigrade/issues/821)) ([7b5746e](https://github.com/clavia-labs/tardigrade/commit/7b5746e912f9167a8479e941c85f083025fa6eab))
* **platform:** add workspace backends ([#834](https://github.com/clavia-labs/tardigrade/issues/834)) ([2caf487](https://github.com/clavia-labs/tardigrade/commit/2caf487c57f6a3a4a1565e9d8b11f76004e80a60))


### Bug Fixes

* **agent:** anchor compaction usage ([#824](https://github.com/clavia-labs/tardigrade/issues/824)) ([4c699b0](https://github.com/clavia-labs/tardigrade/commit/4c699b06f263aa6f7d8c01c8090c8bed49ea7621))
* **agent:** discover compaction state ([#812](https://github.com/clavia-labs/tardigrade/issues/812)) ([907840a](https://github.com/clavia-labs/tardigrade/commit/907840a2228a16761aeebdc44432321db39e502f))
* **agent:** measure retained context ([#826](https://github.com/clavia-labs/tardigrade/issues/826)) ([9ba1397](https://github.com/clavia-labs/tardigrade/commit/9ba13979e251f338a0f6c7baaf29f4f2d67a34d5))
* **core:** checkpoint unread seeded atoms ([#809](https://github.com/clavia-labs/tardigrade/issues/809)) ([e06d397](https://github.com/clavia-labs/tardigrade/commit/e06d397eeb27d87e299a5fc6d35ae513f8709674))
* **core:** recover orphaned producers ([#813](https://github.com/clavia-labs/tardigrade/issues/813)) ([ebb1743](https://github.com/clavia-labs/tardigrade/commit/ebb17438291aadbd2ad06747f89c209d38c9e44a))
* **core:** unblock promise deadlines ([#816](https://github.com/clavia-labs/tardigrade/issues/816)) ([a41cedf](https://github.com/clavia-labs/tardigrade/commit/a41cedf82a4c2087aed3d9ea51c294f827f4851f))
* **supervisor:** tolerate settled outcomes ([#815](https://github.com/clavia-labs/tardigrade/issues/815)) ([1911251](https://github.com/clavia-labs/tardigrade/commit/1911251d892fcf57ade4345d0ac38361692085fb))


### Performance Improvements

* **agent:** use log context ([#819](https://github.com/clavia-labs/tardigrade/issues/819)) ([ae191ca](https://github.com/clavia-labs/tardigrade/commit/ae191ca8459df4aa62c03fb341918476f2a344e8))
* **model:** stream inline images ([#822](https://github.com/clavia-labs/tardigrade/issues/822)) ([09108b3](https://github.com/clavia-labs/tardigrade/commit/09108b37b10ecc72c39bbe05d211e8eca9f55b26))

## [0.51.0](https://github.com/clavia-labs/tardigrade/compare/v0.50.0...v0.51.0) (2026-10-22)


### ⚠ BREAKING CHANGES

* **core:** retain only active work ([#805](https://github.com/clavia-labs/tardigrade/issues/805))
* drop grove storage ([#803](https://github.com/clavia-labs/tardigrade/issues/803))

### Features

* **core:** expose atom schemas ([#793](https://github.com/clavia-labs/tardigrade/issues/793)) ([ec75ff7](https://github.com/clavia-labs/tardigrade/commit/ec75ff78ff952c9305c1319edcf64c88027193a9))
* **core:** inspect actor schemas ([#794](https://github.com/clavia-labs/tardigrade/issues/794)) ([adbc0a9](https://github.com/clavia-labs/tardigrade/commit/adbc0a9244ebd589e99a68c3f5e7e93621965f92))
* **grove:** add whole values ([#787](https://github.com/clavia-labs/tardigrade/issues/787)) ([0e7d153](https://github.com/clavia-labs/tardigrade/commit/0e7d15387810776fc6cfea4ef8442038c39ebb93))
* **grove:** materialise actor state ([#772](https://github.com/clavia-labs/tardigrade/issues/772)) ([7627ff0](https://github.com/clavia-labs/tardigrade/commit/7627ff00f840a1553912518a5baf11a5aaf8022e))
* **grove:** materialise reducer state ([#789](https://github.com/clavia-labs/tardigrade/issues/789)) ([8dcbb4d](https://github.com/clavia-labs/tardigrade/commit/8dcbb4d73df2b6a5615e698752af68db17eb665d))


### Bug Fixes

* **agent:** defer compaction calls ([#795](https://github.com/clavia-labs/tardigrade/issues/795)) ([cf70467](https://github.com/clavia-labs/tardigrade/commit/cf70467badffd4b08b2bc09b245759c15162b6b4))
* **cloudflare:** export retry helpers ([#790](https://github.com/clavia-labs/tardigrade/issues/790)) ([6404880](https://github.com/clavia-labs/tardigrade/commit/6404880be9cd3d62a8cab6167e4d6d27958757ff))
* **core:** classify replay failures ([#792](https://github.com/clavia-labs/tardigrade/issues/792)) ([fca4e4e](https://github.com/clavia-labs/tardigrade/commit/fca4e4e1e94cc24d38b9624bac7de915073cdf6c))
* **core:** restore standalone projections ([#776](https://github.com/clavia-labs/tardigrade/issues/776)) ([9a839a8](https://github.com/clavia-labs/tardigrade/commit/9a839a8ebe90107c4957056facf4ee27432a06a0))
* **grove:** iterative staged log scan ([#781](https://github.com/clavia-labs/tardigrade/issues/781)) ([7c444df](https://github.com/clavia-labs/tardigrade/commit/7c444df4c2819a4c89182258c95bb9cc121722f2))
* **model:** redact credential headers ([#791](https://github.com/clavia-labs/tardigrade/issues/791)) ([f28169a](https://github.com/clavia-labs/tardigrade/commit/f28169aa98ec547ffc691c2a21308bb2b8a2428c))
* **platform:** persist promise deadlines ([#796](https://github.com/clavia-labs/tardigrade/issues/796)) ([c80bfd0](https://github.com/clavia-labs/tardigrade/commit/c80bfd0df21b69fc5f007b559670d8e71f5a8612))
* **release:** embed workspace Grove ([#780](https://github.com/clavia-labs/tardigrade/issues/780)) ([3d7896e](https://github.com/clavia-labs/tardigrade/commit/3d7896efb6c371b386b95c686dd804e68d6cc372))


### Performance Improvements

* **agent:** index permission lookups ([#777](https://github.com/clavia-labs/tardigrade/issues/777)) ([b9adafb](https://github.com/clavia-labs/tardigrade/commit/b9adafbd228eec8288a952eae9f86efbc339bdb4))
* **agent:** memoize inference reads ([#785](https://github.com/clavia-labs/tardigrade/issues/785)) ([3fc925c](https://github.com/clavia-labs/tardigrade/commit/3fc925cbc26294fc41483fa8b777f215dfe3e5e5))
* **core:** one replay engine ([#807](https://github.com/clavia-labs/tardigrade/issues/807)) ([d5d045d](https://github.com/clavia-labs/tardigrade/commit/d5d045d78b3f23ef3382f27e61d116cfbd739cc7))
* **core:** share durable projection folds ([#784](https://github.com/clavia-labs/tardigrade/issues/784)) ([2321925](https://github.com/clavia-labs/tardigrade/commit/2321925fb8b8df61be2086e0985b02ccc49f3bc3))
* **grove:** discard by staged roots ([#779](https://github.com/clavia-labs/tardigrade/issues/779)) ([a1f5a59](https://github.com/clavia-labs/tardigrade/commit/a1f5a5939d1b7d7c6f3787325b939b7e648d236d))
* **grove:** incremental owner sync ([#778](https://github.com/clavia-labs/tardigrade/issues/778)) ([32272dd](https://github.com/clavia-labs/tardigrade/commit/32272ddea6fa8eef2946978b781570c5df739dc5))
* **platform:** point read for drive check ([#786](https://github.com/clavia-labs/tardigrade/issues/786)) ([1abf611](https://github.com/clavia-labs/tardigrade/commit/1abf611e4a2d7395dfb20f26146db538305d8b10))
* **platform:** stage alarm in transaction ([#783](https://github.com/clavia-labs/tardigrade/issues/783)) ([3210ae4](https://github.com/clavia-labs/tardigrade/commit/3210ae458b133e00a03636ce6df53aab41d42504))


### Code Refactoring

* **core:** retain only active work ([#805](https://github.com/clavia-labs/tardigrade/issues/805)) ([7f5f6de](https://github.com/clavia-labs/tardigrade/commit/7f5f6de050f347c85119b348508ca0aa6f77c9c7))
* drop grove storage ([#803](https://github.com/clavia-labs/tardigrade/issues/803)) ([d572db4](https://github.com/clavia-labs/tardigrade/commit/d572db4e77781af6af0edecd8402bead75b3d2a0))

## [0.50.0](https://github.com/clavia-labs/tardigrade/compare/v0.49.1...v0.50.0) (2026-10-16)


### Features

* **core:** add durable log atoms ([#767](https://github.com/clavia-labs/tardigrade/issues/767)) ([7ac621b](https://github.com/clavia-labs/tardigrade/commit/7ac621b7a7c3d46723513a1b512e31e4c7049fc3))


### Bug Fixes

* **core:** release replay history ([#770](https://github.com/clavia-labs/tardigrade/issues/770)) ([c841b2f](https://github.com/clavia-labs/tardigrade/commit/c841b2f9dcd90480512f145803aa1cd699a5a556))

## [0.49.1](https://github.com/clavia-labs/tardigrade/compare/v0.49.0...v0.49.1) (2026-10-15)


### Bug Fixes

* **core:** retire settled outcomes ([#765](https://github.com/clavia-labs/tardigrade/issues/765)) ([66b9bd0](https://github.com/clavia-labs/tardigrade/commit/66b9bd0e528e7a410eb0b69ca31c50563aa7f8dd))

## [0.49.0](https://github.com/clavia-labs/tardigrade/compare/v0.48.0...v0.49.0) (2026-10-15)


### Features

* **grove:** add persistent JSON trees ([#763](https://github.com/clavia-labs/tardigrade/issues/763)) ([f434a5d](https://github.com/clavia-labs/tardigrade/commit/f434a5d22ae718ca022b7061d7593a086f39299a))

## [0.48.0](https://github.com/clavia-labs/tardigrade/compare/v0.47.2...v0.48.0) (2026-10-15)


### Features

* **agent:** journal model configuration ([#757](https://github.com/clavia-labs/tardigrade/issues/757)) ([1b9f1e5](https://github.com/clavia-labs/tardigrade/commit/1b9f1e5760d1d4d4a63eb1f87af9e5a2341de7e8))
* **core:** version interpreter recovery ([#756](https://github.com/clavia-labs/tardigrade/issues/756)) ([36643ab](https://github.com/clavia-labs/tardigrade/commit/36643ab259cf1bb2ec958850e91564c131d2d692))


### Bug Fixes

* **agent:** preserve tool continuations ([#759](https://github.com/clavia-labs/tardigrade/issues/759)) ([f805e5b](https://github.com/clavia-labs/tardigrade/commit/f805e5bedc80ca1204693a28ea33a05186d5dc45))
* **agent:** replay legacy model configuration ([#760](https://github.com/clavia-labs/tardigrade/issues/760)) ([fdeffd7](https://github.com/clavia-labs/tardigrade/commit/fdeffd72d69c10646688fc2e5c94da5d2c724cd0))
* **core:** distinguish missing invocations ([#755](https://github.com/clavia-labs/tardigrade/issues/755)) ([39faf50](https://github.com/clavia-labs/tardigrade/commit/39faf50cb1cae86944347dd58f0b8ecae88025ba))
* **core:** trust result indexes ([#758](https://github.com/clavia-labs/tardigrade/issues/758)) ([b55de81](https://github.com/clavia-labs/tardigrade/commit/b55de816adc0a7ff3cd7d1d5d54f8ce6e3a66cfb))
* **model:** stabilize stream block index ([#695](https://github.com/clavia-labs/tardigrade/issues/695)) ([eab6b0e](https://github.com/clavia-labs/tardigrade/commit/eab6b0e2c4a570468c51cd89a1bb5d2ec43dc82a))
* **model:** update provider packages ([#762](https://github.com/clavia-labs/tardigrade/issues/762)) ([e745984](https://github.com/clavia-labs/tardigrade/commit/e745984f738a436748030b4053fbec4e861c9a41))

## [0.47.2](https://github.com/clavia-labs/tardigrade/compare/v0.47.1...v0.47.2) (2026-10-14)


### Bug Fixes

* **core:** parallelize thread provisioning ([#747](https://github.com/clavia-labs/tardigrade/issues/747)) ([e05f52a](https://github.com/clavia-labs/tardigrade/commit/e05f52a0b5b089daa6546d8d0ee7856875aae1ca))
* **core:** retry thread provisioning ([#750](https://github.com/clavia-labs/tardigrade/issues/750)) ([30ad1a1](https://github.com/clavia-labs/tardigrade/commit/30ad1a174f1eec860d55dc6b20d101b38b85cd1c))
* **platform:** chunk oversized journal records ([#739](https://github.com/clavia-labs/tardigrade/issues/739)) ([8af8399](https://github.com/clavia-labs/tardigrade/commit/8af8399616e5d04587ea51948863d62cf733fba8))

## [0.47.1](https://github.com/clavia-labs/tardigrade/compare/v0.47.0...v0.47.1) (2026-10-14)


### Bug Fixes

* **cloudflare:** retry object RPCs ([#737](https://github.com/clavia-labs/tardigrade/issues/737)) ([cfe7c1a](https://github.com/clavia-labs/tardigrade/commit/cfe7c1aa0ab880053cf91b04ec87f78713938f67))
* **core:** retain accepted inputs ([#743](https://github.com/clavia-labs/tardigrade/issues/743)) ([4370a06](https://github.com/clavia-labs/tardigrade/commit/4370a066611995ad4ac24faa9d31f691d907b708))
* **platform:** wake cancelled effects ([#744](https://github.com/clavia-labs/tardigrade/issues/744)) ([1cba856](https://github.com/clavia-labs/tardigrade/commit/1cba8566c35dbf11c89a08c729afa7b9358c649b))

## [0.47.0](https://github.com/clavia-labs/tardigrade/compare/v0.46.0...v0.47.0) (2026-10-13)


### Features

* **agent:** export durable atoms ([#710](https://github.com/clavia-labs/tardigrade/issues/710)) ([410f5be](https://github.com/clavia-labs/tardigrade/commit/410f5be047c5840c9babab086988c0eae4868db9))
* **agent:** record cache token usage ([#705](https://github.com/clavia-labs/tardigrade/issues/705)) ([75a3f65](https://github.com/clavia-labs/tardigrade/commit/75a3f658043a33c82fa68c9551f4ae33eaa0969a))
* **model:** add Codex provider ([#720](https://github.com/clavia-labs/tardigrade/issues/720)) ([c0780f1](https://github.com/clavia-labs/tardigrade/commit/c0780f1747848007e842df683aa169994ddd14ae))
* **platform:** add worker loader isolate ([#709](https://github.com/clavia-labs/tardigrade/issues/709)) ([f701bac](https://github.com/clavia-labs/tardigrade/commit/f701bac9330409e906dce0dcdf9b2b9f73ecb54e))


### Bug Fixes

* **agent:** close imported tool schemas ([#708](https://github.com/clavia-labs/tardigrade/issues/708)) ([7db37b1](https://github.com/clavia-labs/tardigrade/commit/7db37b1427f9eaa564324f846b8ea34e15180c2d))
* **core:** persist execution deaths ([#736](https://github.com/clavia-labs/tardigrade/issues/736)) ([d5eb68f](https://github.com/clavia-labs/tardigrade/commit/d5eb68f5d5737223ad8b9d35202e8db32c86bf70))

## [0.46.0](https://github.com/clavia-labs/tardigrade/compare/v0.45.2...v0.46.0) (2026-10-10)


### Features

* **core:** add versioned upcasts ([#732](https://github.com/clavia-labs/tardigrade/issues/732)) ([5e3413c](https://github.com/clavia-labs/tardigrade/commit/5e3413c5522f909a77c599a6cbc18d5b1ae48b9c))
* **notes:** add socratic dialogue ([#727](https://github.com/clavia-labs/tardigrade/issues/727)) ([76f5a9b](https://github.com/clavia-labs/tardigrade/commit/76f5a9b3b83be4d3a41fc3a9548cf2324d92b5f6))
* **storage:** add content translation ([#733](https://github.com/clavia-labs/tardigrade/issues/733)) ([d82b5ed](https://github.com/clavia-labs/tardigrade/commit/d82b5ed3bd7449d56f9861502a5b4d72664e50bb))
* **tools:** support multipart results ([#730](https://github.com/clavia-labs/tardigrade/issues/730)) ([5c6f35c](https://github.com/clavia-labs/tardigrade/commit/5c6f35cea10dd845a9578a8216b8600463b2fe14))


### Bug Fixes

* **gate:** normalize working directory ([#731](https://github.com/clavia-labs/tardigrade/issues/731)) ([544372a](https://github.com/clavia-labs/tardigrade/commit/544372a90653490b79bcd24e1b67e07e3ad185c7))

## [0.45.2](https://github.com/clavia-labs/tardigrade/compare/v0.45.1...v0.45.2) (2026-10-09)


### Bug Fixes

* **watchdog:** release recovery after startup ([#724](https://github.com/clavia-labs/tardigrade/issues/724)) ([1972e70](https://github.com/clavia-labs/tardigrade/commit/1972e70766f8864aea2e997fd6e184144f5ba84b))
* **watchdog:** retain ownership through commit ([#726](https://github.com/clavia-labs/tardigrade/issues/726)) ([19a134a](https://github.com/clavia-labs/tardigrade/commit/19a134abd3a241944959f92f30aeb3926d0092af))

## [0.45.1](https://github.com/clavia-labs/tardigrade/compare/v0.45.0...v0.45.1) (2026-10-09)


### Bug Fixes

* **core:** capture durable atoms once ([#711](https://github.com/clavia-labs/tardigrade/issues/711)) ([05120bc](https://github.com/clavia-labs/tardigrade/commit/05120bc7b24380dc013c7b04ab198f5497f9742a))
* **watchdog:** preserve live inline acts ([#722](https://github.com/clavia-labs/tardigrade/issues/722)) ([82861ff](https://github.com/clavia-labs/tardigrade/commit/82861ffd4fc6a7ca4176ad0587595cf419b54aa0))

## [0.45.0](https://github.com/clavia-labs/tardigrade/compare/v0.44.0...v0.45.0) (2026-10-08)


### Features

* **agent:** bound output correction ([#684](https://github.com/clavia-labs/tardigrade/issues/684)) ([5076f3c](https://github.com/clavia-labs/tardigrade/commit/5076f3cbf416403efe1ac3587abb2fab10ce0a29))
* **notes:** mark draft note ([#718](https://github.com/clavia-labs/tardigrade/issues/718)) ([b69ddfa](https://github.com/clavia-labs/tardigrade/commit/b69ddfa67f1a8e4933bf31471889e8e2555f964e))
* **web:** add notes ([#712](https://github.com/clavia-labs/tardigrade/issues/712)) ([e6239fa](https://github.com/clavia-labs/tardigrade/commit/e6239fa0a96ba01af6d8f2a6b1c80d7bc081769a))
* **web:** refine notes publishing ([#713](https://github.com/clavia-labs/tardigrade/issues/713)) ([3289804](https://github.com/clavia-labs/tardigrade/commit/3289804a949a476620dd8c3b55a74ea41415ce01))


### Bug Fixes

* **core:** relax settled effect replay ([#719](https://github.com/clavia-labs/tardigrade/issues/719)) ([5ce0342](https://github.com/clavia-labs/tardigrade/commit/5ce0342c055c255991f035326bf57b478f877a5f))

## [0.44.0](https://github.com/clavia-labs/tardigrade/compare/v0.43.0...v0.44.0) (2026-10-05)


### Features

* **agent:** add native output schema ([#683](https://github.com/clavia-labs/tardigrade/issues/683)) ([77f37af](https://github.com/clavia-labs/tardigrade/commit/77f37afc35c3cf4f8e2688abab86a8c1e6942dd3))


### Performance Improvements

* **gate:** consolidate provider bundle fixtures ([#681](https://github.com/clavia-labs/tardigrade/issues/681)) ([66e9acd](https://github.com/clavia-labs/tardigrade/commit/66e9acd5c7434499dea04fa3414c5808f4fe0acf))

## [0.43.0](https://github.com/clavia-labs/tardigrade/compare/v0.42.1...v0.43.0) (2026-10-05)


### Features

* **agent:** hydrate content parts ([#673](https://github.com/clavia-labs/tardigrade/issues/673)) ([b61681b](https://github.com/clavia-labs/tardigrade/commit/b61681b3e873648d2172081cd735418b9b73263f))
* **agent:** inline inference getter ([#667](https://github.com/clavia-labs/tardigrade/issues/667)) ([62090a8](https://github.com/clavia-labs/tardigrade/commit/62090a8af047c6350c7d6f3b5ea307c475449d20))
* **agent:** inline inference getter ([#668](https://github.com/clavia-labs/tardigrade/issues/668)) ([b88bf0d](https://github.com/clavia-labs/tardigrade/commit/b88bf0d42b2fc9120c63bf8681cd8d587220d003))
* **core:** schedule durable effect retries ([#678](https://github.com/clavia-labs/tardigrade/issues/678)) ([30f2dfd](https://github.com/clavia-labs/tardigrade/commit/30f2dfdcfd1c89c8b1a0dd3179db337736e5329a))


### Bug Fixes

* **agent:** one turn per invocation ([#666](https://github.com/clavia-labs/tardigrade/issues/666)) ([0d60f90](https://github.com/clavia-labs/tardigrade/commit/0d60f9074741a7e4f56dfe7caf2d6cc80574b773))
* **core:** share decoder caches ([#674](https://github.com/clavia-labs/tardigrade/issues/674)) ([391f026](https://github.com/clavia-labs/tardigrade/commit/391f0264e9a79dfacdf94d895f895fb5c68b9203))


### Performance Improvements

* **agent:** update one turn ([#669](https://github.com/clavia-labs/tardigrade/issues/669)) ([ccd09e3](https://github.com/clavia-labs/tardigrade/commit/ccd09e32d2b9414d97c7910fd99f6706836b7cf1))
* **core:** append without copying ([#675](https://github.com/clavia-labs/tardigrade/issues/675)) ([b8448c5](https://github.com/clavia-labs/tardigrade/commit/b8448c59a1fbf1296b045885d2a6ffed9cb91641))
* **core:** cache initial seed ([#671](https://github.com/clavia-labs/tardigrade/issues/671)) ([c8c69c7](https://github.com/clavia-labs/tardigrade/commit/c8c69c7950fb76c367fb2677a45ccf58acdc5a45))
* **core:** freeze decoded requests ([#672](https://github.com/clavia-labs/tardigrade/issues/672)) ([fe72d15](https://github.com/clavia-labs/tardigrade/commit/fe72d15e35b6d6772874c747501fd9be94747159))
* **core:** rebuild new arrays ([#670](https://github.com/clavia-labs/tardigrade/issues/670)) ([82dad94](https://github.com/clavia-labs/tardigrade/commit/82dad9496e291d460b5b2d27af894e2767da186f))
* **core:** resume input digests ([#665](https://github.com/clavia-labs/tardigrade/issues/665)) ([6c8136c](https://github.com/clavia-labs/tardigrade/commit/6c8136c9945072dc49363257c5b68368c89ff3f5))
* **core:** reuse replay digests ([#663](https://github.com/clavia-labs/tardigrade/issues/663)) ([78b71fc](https://github.com/clavia-labs/tardigrade/commit/78b71fc42fbb61b0317a7beb5ef594f88103cd25))
* **core:** stop copying bindings ([#677](https://github.com/clavia-labs/tardigrade/issues/677)) ([df6ffd1](https://github.com/clavia-labs/tardigrade/commit/df6ffd1dbe59cbaaf0cd1fa54e4af372d68a16ad))

## [0.42.1](https://github.com/clavia-labs/tardigrade/compare/v0.42.0...v0.42.1) (2026-10-04)


### Bug Fixes

* **core:** streamline state validation ([#650](https://github.com/clavia-labs/tardigrade/issues/650)) ([7107c88](https://github.com/clavia-labs/tardigrade/commit/7107c8818885b96e301dddae20e89b04429919a6))


### Performance Improvements

* **agent:** cache compaction sizes ([#651](https://github.com/clavia-labs/tardigrade/issues/651)) ([6e0ef3a](https://github.com/clavia-labs/tardigrade/commit/6e0ef3abac07baf3c69ff2da7368db7c73d0cec5))
* **core:** advance promise observation ([#645](https://github.com/clavia-labs/tardigrade/issues/645)) ([3d8972e](https://github.com/clavia-labs/tardigrade/commit/3d8972e0aed06a81bc9ff50e8d196dfc7a7ac814))
* **core:** append observed events ([#656](https://github.com/clavia-labs/tardigrade/issues/656)) ([b52eaee](https://github.com/clavia-labs/tardigrade/commit/b52eaee5757866894cbdbdcb6de19fba3cdee4cf))
* **core:** cache canonical input ([#654](https://github.com/clavia-labs/tardigrade/issues/654)) ([c0b82f4](https://github.com/clavia-labs/tardigrade/commit/c0b82f4ec09df0c73be0abfbfc172b95b02d569a))
* **core:** decode act inputs incrementally ([#652](https://github.com/clavia-labs/tardigrade/issues/652)) ([724b4ec](https://github.com/clavia-labs/tardigrade/commit/724b4ecf5a304a7297541065038fe2c0c7a89225))
* **core:** decode executed inputs incrementally ([#657](https://github.com/clavia-labs/tardigrade/issues/657)) ([f31be2a](https://github.com/clavia-labs/tardigrade/commit/f31be2af318c1af4c84257241a012b7030cee9a9))
* **core:** reduce checkpoint frequency ([#643](https://github.com/clavia-labs/tardigrade/issues/643)) ([f9f57c4](https://github.com/clavia-labs/tardigrade/commit/f9f57c469a73f7c853793c2a22e2889c733aa1ae))
* **core:** reuse live requests ([#647](https://github.com/clavia-labs/tardigrade/issues/647)) ([01c9d85](https://github.com/clavia-labs/tardigrade/commit/01c9d85b53ef8ffdfc05f747125411e9c274372f))
* **core:** scan recovery backwards ([#659](https://github.com/clavia-labs/tardigrade/issues/659)) ([12ba867](https://github.com/clavia-labs/tardigrade/commit/12ba86753507e257af8a58d3d75cec2db3613de9))
* **core:** trust act request inputs ([#658](https://github.com/clavia-labs/tardigrade/issues/658)) ([d659ca2](https://github.com/clavia-labs/tardigrade/commit/d659ca2a87891e7e2563591168eba69043bca13a))
* **core:** trust restored state ([#661](https://github.com/clavia-labs/tardigrade/issues/661)) ([f18c65e](https://github.com/clavia-labs/tardigrade/commit/f18c65e661d23022bea4b7a755116cf03d6e499b))
* **core:** validate state incrementally ([#648](https://github.com/clavia-labs/tardigrade/issues/648)) ([0e7b075](https://github.com/clavia-labs/tardigrade/commit/0e7b075c913fd797d97221c8208d846a082a6004))
* **platform:** index journal length ([#646](https://github.com/clavia-labs/tardigrade/issues/646)) ([ab59f1b](https://github.com/clavia-labs/tardigrade/commit/ab59f1b9d1a49ed7fa745b2249b532bb962f847a))

## [0.42.0](https://github.com/clavia-labs/tardigrade/compare/v0.41.2...v0.42.0) (2026-10-04)


### Features

* **core:** bound effect input storage ([#641](https://github.com/clavia-labs/tardigrade/issues/641)) ([2daddf6](https://github.com/clavia-labs/tardigrade/commit/2daddf65fbae85d673921ce13d7b384826682226))


### Bug Fixes

* isolate threads and models ([#637](https://github.com/clavia-labs/tardigrade/issues/637)) ([82ba498](https://github.com/clavia-labs/tardigrade/commit/82ba49892ae2b75e6882e35090aef4ad5778cb4c))


### Performance Improvements

* **core:** avoid snapshot replay ([#642](https://github.com/clavia-labs/tardigrade/issues/642)) ([834753e](https://github.com/clavia-labs/tardigrade/commit/834753e742c808a49754972d8cc34374ff39392b))

## [0.41.2](https://github.com/clavia-labs/tardigrade/compare/v0.41.1...v0.41.2) (2026-10-03)


### Bug Fixes

* **core:** namespace actor methods ([#617](https://github.com/clavia-labs/tardigrade/issues/617)) ([9fc2c36](https://github.com/clavia-labs/tardigrade/commit/9fc2c3698b6ea87ae84c2e17146151e67b4ce091))
* **model:** validate config eagerly ([#619](https://github.com/clavia-labs/tardigrade/issues/619)) ([6f47172](https://github.com/clavia-labs/tardigrade/commit/6f47172d3f3adbef2740a864e76c02a51ac214dd))

## [0.41.1](https://github.com/clavia-labs/tardigrade/compare/v0.41.0...v0.41.1) (2026-10-03)


### Bug Fixes

* **cloudflare:** retry host opens ([#615](https://github.com/clavia-labs/tardigrade/issues/615)) ([abffa64](https://github.com/clavia-labs/tardigrade/commit/abffa640155f339d5a57e2507d54c79d1dfce02a))

## [0.41.0](https://github.com/clavia-labs/tardigrade/compare/v0.40.0...v0.41.0) (2026-10-03)


### Features

* **platform:** improve actor hosting ([#612](https://github.com/clavia-labs/tardigrade/issues/612)) ([2b3b4f8](https://github.com/clavia-labs/tardigrade/commit/2b3b4f89f9fc93117bd75470569c230b720163a8))

## [0.40.0](https://github.com/clavia-labs/tardigrade/compare/v0.39.0...v0.40.0) (2026-10-02)


### Features

* add recovery watchdog ([#598](https://github.com/clavia-labs/tardigrade/issues/598)) ([c65522d](https://github.com/clavia-labs/tardigrade/commit/c65522d361bfd8f0d474e267581a4527486442d8))
* **libraries:** simplify fetch examples ([#599](https://github.com/clavia-labs/tardigrade/issues/599)) ([293292e](https://github.com/clavia-labs/tardigrade/commit/293292eb2d54233e142933f8bb5c6556266c89cb))
* **stream:** add execution stream ([#608](https://github.com/clavia-labs/tardigrade/issues/608)) ([fca33a0](https://github.com/clavia-labs/tardigrade/commit/fca33a0c0e528ea3d1f0eddbc44a7ccc713bc7d0))


### Bug Fixes

* **agent:** preserve provider reasoning ([#605](https://github.com/clavia-labs/tardigrade/issues/605)) ([33a893d](https://github.com/clavia-labs/tardigrade/commit/33a893d61e2d5c2a9c29061d21715192d7604e42))
* **publish:** skip duplicate gate ([#607](https://github.com/clavia-labs/tardigrade/issues/607)) ([7685763](https://github.com/clavia-labs/tardigrade/commit/76857638781fcf23fadca574a023b2d9803fb602))
* skip deprecated package tests ([#610](https://github.com/clavia-labs/tardigrade/issues/610)) ([9eb3af7](https://github.com/clavia-labs/tardigrade/commit/9eb3af74f25aa5a237e95781c48b132b261d26ea))

## [0.39.0](https://github.com/clavia-labs/tardigrade/compare/v0.38.0...v0.39.0) (2026-10-02)


### Features

* **agent:** attribute turn facts ([#583](https://github.com/clavia-labs/tardigrade/issues/583)) ([d7553b5](https://github.com/clavia-labs/tardigrade/commit/d7553b5115373ead287accd1e5a274d78840a4cf))
* **agent:** cancel active turns ([#582](https://github.com/clavia-labs/tardigrade/issues/582)) ([ed537ad](https://github.com/clavia-labs/tardigrade/commit/ed537ad8e52f77a34684a9ff5f84f1fe78b27faf))
* **agent:** separate durable state ([#580](https://github.com/clavia-labs/tardigrade/issues/580)) ([3522c86](https://github.com/clavia-labs/tardigrade/commit/3522c8658038621894bcd6d4e489d972b08a09e7))
* compose RPC agent libraries ([#592](https://github.com/clavia-labs/tardigrade/issues/592)) ([1a35ba1](https://github.com/clavia-labs/tardigrade/commit/1a35ba101fa89af5d4a60d0df7ab894d13725d8a))
* **core:** compose actor services ([#584](https://github.com/clavia-labs/tardigrade/issues/584)) ([796d1ab](https://github.com/clavia-labs/tardigrade/commit/796d1ab5a498585d25531bc256d7ee3001f5e481))
* **experimental:** add durable cancellation ([#581](https://github.com/clavia-labs/tardigrade/issues/581)) ([19c2e3b](https://github.com/clavia-labs/tardigrade/commit/19c2e3b23b9b6fd08b8dfe7ba89a0d34c0d2c601))
* **experimental:** add durable checkpoints ([#575](https://github.com/clavia-labs/tardigrade/issues/575)) ([fbe00d8](https://github.com/clavia-labs/tardigrade/commit/fbe00d86b486c94af36598263137b8e0da6a00f0))
* **experimental:** add durable codeMode ([#579](https://github.com/clavia-labs/tardigrade/issues/579)) ([0f13554](https://github.com/clavia-labs/tardigrade/commit/0f13554a47fd15f87bd7cd70f092f3040e932a74))
* **experimental:** initialise thread state ([#588](https://github.com/clavia-labs/tardigrade/issues/588)) ([233002b](https://github.com/clavia-labs/tardigrade/commit/233002b5e46df6d6d8ff28f8f976447afb8227f9))
* organise public exports ([#590](https://github.com/clavia-labs/tardigrade/issues/590)) ([dc76606](https://github.com/clavia-labs/tardigrade/commit/dc7660679db07fe1730ffef1c5ac793cbd757990))


### Bug Fixes

* **experimental:** resolve packaged imports ([#585](https://github.com/clavia-labs/tardigrade/issues/585)) ([a91cba0](https://github.com/clavia-labs/tardigrade/commit/a91cba06f1f3d6bd48857f86ff595b17c591382a))


### Performance Improvements

* **experimental:** retain append registries ([#570](https://github.com/clavia-labs/tardigrade/issues/570)) ([b99c63e](https://github.com/clavia-labs/tardigrade/commit/b99c63e1f6118047924bc4de5e8c89fd0db1b51c))
* **experimental:** track reducer cursors ([#568](https://github.com/clavia-labs/tardigrade/issues/568)) ([9abfcd8](https://github.com/clavia-labs/tardigrade/commit/9abfcd8917ba69e093a22e0e7dcfb52c32048abe))

## [0.38.0](https://github.com/clavia-labs/tardigrade/compare/v0.37.0...v0.38.0) (2026-09-28)


### Features

* **experimental:** expose hosting adapters ([#559](https://github.com/clavia-labs/tardigrade/issues/559)) ([1c852a1](https://github.com/clavia-labs/tardigrade/commit/1c852a1b627d842bddb4aa7c8df99d07809c7a70))

## [0.37.0](https://github.com/clavia-labs/tardigrade/compare/v0.36.0...v0.37.0) (2026-09-28)


### Features

* **experimental:** expose actor primitives ([#557](https://github.com/clavia-labs/tardigrade/issues/557)) ([334501d](https://github.com/clavia-labs/tardigrade/commit/334501d299d054ae5a722de1ab68050ec32b7db9))

## [0.36.0](https://github.com/clavia-labs/tardigrade/compare/v0.35.0...v0.36.0) (2026-09-28)


### Features

* **cloudflare:** classify adapter failures ([#554](https://github.com/clavia-labs/tardigrade/issues/554)) ([70267db](https://github.com/clavia-labs/tardigrade/commit/70267db03860491f21b890ee9fe92a0d04e17be4))


### Bug Fixes

* **cloudflare:** retry transient operations ([#556](https://github.com/clavia-labs/tardigrade/issues/556)) ([680d980](https://github.com/clavia-labs/tardigrade/commit/680d98023309721f6dcc5136373ad32d249f146e))

## [0.35.0](https://github.com/clavia-labs/tardigrade/compare/v0.34.0...v0.35.0) (2026-09-28)


### Features

* **cloudflare:** wire experimental host ([#548](https://github.com/clavia-labs/tardigrade/issues/548)) ([d0cbbd8](https://github.com/clavia-labs/tardigrade/commit/d0cbbd89a781e11805eec5e8f14e4496d483cfeb))
* **core:** expose actor definition graph ([#545](https://github.com/clavia-labs/tardigrade/issues/545)) ([a80917e](https://github.com/clavia-labs/tardigrade/commit/a80917eeb0ba16a16d578e0bb2319ece84763ec6))
* **core:** resolve async promises ([#549](https://github.com/clavia-labs/tardigrade/issues/549)) ([93fb012](https://github.com/clavia-labs/tardigrade/commit/93fb0124c515aaa9e4bd6db51c026a60fa85ad11))
* **core:** type atom contracts ([#551](https://github.com/clavia-labs/tardigrade/issues/551)) ([d431bc1](https://github.com/clavia-labs/tardigrade/commit/d431bc1afd57f73bcc6ee939e8eb6dd6034a8cc3))
* **experimental:** add stores and CLI ([#552](https://github.com/clavia-labs/tardigrade/issues/552)) ([b5eaeea](https://github.com/clavia-labs/tardigrade/commit/b5eaeeac52e6dc2b63ed91689be18b5715e44078))
* **experimental:** govern agent tool execution ([#553](https://github.com/clavia-labs/tardigrade/issues/553)) ([1197724](https://github.com/clavia-labs/tardigrade/commit/11977246bfba8e28b69d9bce03e12c8bbb11f7cf))
* **host:** add experimental backups ([#547](https://github.com/clavia-labs/tardigrade/issues/547)) ([36bcffc](https://github.com/clavia-labs/tardigrade/commit/36bcffc438fbc47a2325f7757605e80abf8c693b))
* **model:** accept Bifrost webhooks ([#550](https://github.com/clavia-labs/tardigrade/issues/550)) ([7f9bb6a](https://github.com/clavia-labs/tardigrade/commit/7f9bb6aec7b392814ec68fdff9f3007393614b55))

## [0.34.0](https://github.com/clavia-labs/tardigrade/compare/v0.33.2...v0.34.0) (2026-09-27)


### Features

* add experimental durable atoms ([#541](https://github.com/clavia-labs/tardigrade/issues/541)) ([4fedab3](https://github.com/clavia-labs/tardigrade/commit/4fedab32492672d5aafc36fb1930ecd8a003f29d))
* **agent:** bound projected context text ([#543](https://github.com/clavia-labs/tardigrade/issues/543)) ([c3a8034](https://github.com/clavia-labs/tardigrade/commit/c3a8034dce046cffdc98e865fc0b29479bc6e5f0))

## [0.33.2](https://github.com/clavia-labs/tardigrade/compare/v0.33.1...v0.33.2) (2026-09-26)


### Bug Fixes

* **model:** isolate optional Bedrock types ([#538](https://github.com/clavia-labs/tardigrade/issues/538)) ([60ed053](https://github.com/clavia-labs/tardigrade/commit/60ed05363b3e98c337e231eb22580aefccb0a2a4))
* **replay:** keep resumed turn calls after stale completion ([#534](https://github.com/clavia-labs/tardigrade/issues/534)) ([e8b1e7e](https://github.com/clavia-labs/tardigrade/commit/e8b1e7e0f7417f9145fd6853307f840ee507e28b))


### Performance Improvements

* **agent:** compute infer lifetime cost incrementally ([#536](https://github.com/clavia-labs/tardigrade/issues/536)) ([d10d427](https://github.com/clavia-labs/tardigrade/commit/d10d4275ef7c0915439e820456cd392410a7296c))
* **code:** find turn head in one pass ([#535](https://github.com/clavia-labs/tardigrade/issues/535)) ([b0b7e69](https://github.com/clavia-labs/tardigrade/commit/b0b7e696bd72de177993a324264e2f84c2a856cc))
* **core:** validate only added view objects ([#533](https://github.com/clavia-labs/tardigrade/issues/533)) ([d295e79](https://github.com/clavia-labs/tardigrade/commit/d295e794fc65415836f9f2d147c003bc8fa18077))

## [0.33.1](https://github.com/clavia-labs/tardigrade/compare/v0.33.0...v0.33.1) (2026-09-25)


### Bug Fixes

* **replay:** bound cold replay ([#531](https://github.com/clavia-labs/tardigrade/issues/531)) ([956b0ca](https://github.com/clavia-labs/tardigrade/commit/956b0cae483f5328c3c6f400d70fb0e4c39ff200))
* **testing:** package test APIs ([#526](https://github.com/clavia-labs/tardigrade/issues/526)) ([8119362](https://github.com/clavia-labs/tardigrade/commit/8119362a5fa8047082e162ad28a5448685a7c4c9))

## [0.33.0](https://github.com/clavia-labs/tardigrade/compare/v0.32.0...v0.33.0) (2026-09-24)


### Features

* **agent:** expose lazy log reads ([#519](https://github.com/clavia-labs/tardigrade/issues/519)) ([b82d848](https://github.com/clavia-labs/tardigrade/commit/b82d848e3fb84805d9773a725a3389fb9c24667d))

## [0.32.0](https://github.com/clavia-labs/tardigrade/compare/v0.31.0...v0.32.0) (2026-09-24)


### Features

* **testing:** verify actor behavior ([#508](https://github.com/clavia-labs/tardigrade/issues/508)) ([b1b894e](https://github.com/clavia-labs/tardigrade/commit/b1b894ea89fbabd4ab3a4918b0e15388d2ad3d8c))

## [0.31.0](https://github.com/clavia-labs/tardigrade/compare/v0.30.0...v0.31.0) (2026-09-23)


### Features

* **alarm:** add durable agent wakes ([#505](https://github.com/clavia-labs/tardigrade/issues/505)) ([2d2294b](https://github.com/clavia-labs/tardigrade/commit/2d2294b65d4ae1ac6f9305c892dcbde808a6dd5e))
* **bun:** add remote backups ([#500](https://github.com/clavia-labs/tardigrade/issues/500)) ([2bd17ac](https://github.com/clavia-labs/tardigrade/commit/2bd17ac45af9356c4f39ef6a0f89e3018754ac1f))
* **core:** expose component inputs ([#506](https://github.com/clavia-labs/tardigrade/issues/506)) ([eea1d36](https://github.com/clavia-labs/tardigrade/commit/eea1d361a4a9e4c1debe00b8b00d0d3cda6dbcae))
* **web:** introduce Tardie mascot ([#502](https://github.com/clavia-labs/tardigrade/issues/502)) ([1cba367](https://github.com/clavia-labs/tardigrade/commit/1cba367b8aa05cd99dbc5efbcce03eade4b585d0))


### Bug Fixes

* **web:** refine homepage visuals ([#504](https://github.com/clavia-labs/tardigrade/issues/504)) ([56c875f](https://github.com/clavia-labs/tardigrade/commit/56c875faba9f1e988223290f59aa7a2b9ab362a5))

## [0.30.0](https://github.com/clavia-labs/tardigrade/compare/v0.29.0...v0.30.0) (2026-09-22)


### Features

* compose component interactions ([#489](https://github.com/clavia-labs/tardigrade/issues/489)) ([169d803](https://github.com/clavia-labs/tardigrade/commit/169d8034bd6ddfbba2894e4bd2cfc4c125cbf6a0))


### Bug Fixes

* **agent:** exclude failed attempt costs ([#495](https://github.com/clavia-labs/tardigrade/issues/495)) ([c4b7c47](https://github.com/clavia-labs/tardigrade/commit/c4b7c4728379d755995340385c0770ef717b45ff))
* **agent:** preserve response evidence ([#488](https://github.com/clavia-labs/tardigrade/issues/488)) ([2801494](https://github.com/clavia-labs/tardigrade/commit/28014946cca6f241b2f0df06524e6a4ae7e9dc00))
* **ci:** stabilize publish gate ([#491](https://github.com/clavia-labs/tardigrade/issues/491)) ([5f5a93b](https://github.com/clavia-labs/tardigrade/commit/5f5a93b85bd379d0a9dce837852d31eedb6cfc1b))
* **model:** share locked definitions ([#494](https://github.com/clavia-labs/tardigrade/issues/494)) ([d8dd035](https://github.com/clavia-labs/tardigrade/commit/d8dd0352802661bd3ad5a5e376834929213c4862))

## [0.29.0](https://github.com/clavia-labs/tardigrade/compare/v0.28.0...v0.29.0) (2026-09-16)


### Features

* **agent:** add durable file inputs ([#464](https://github.com/clavia-labs/tardigrade/issues/464)) ([66b480d](https://github.com/clavia-labs/tardigrade/commit/66b480d646fc4be97658dd94248464d6cab4f7ef))
* **chat:** add Cloudflare attachments ([#474](https://github.com/clavia-labs/tardigrade/issues/474)) ([61edb7c](https://github.com/clavia-labs/tardigrade/commit/61edb7cf6ce64134d89d84aaeec315676516a2d2))
* **core:** supervise thread creation ([#472](https://github.com/clavia-labs/tardigrade/issues/472)) ([de4934b](https://github.com/clavia-labs/tardigrade/commit/de4934bfb682ef9d2f7e7ca6ee7809e712816ace))


### Bug Fixes

* **cloudflare:** resume through alarms ([#475](https://github.com/clavia-labs/tardigrade/issues/475)) ([9630eaa](https://github.com/clavia-labs/tardigrade/commit/9630eaa3951b079f3e97232e6850403d68011e3f))
* **model:** adopt adapter fixes ([#478](https://github.com/clavia-labs/tardigrade/issues/478)) ([64d10ed](https://github.com/clavia-labs/tardigrade/commit/64d10edbf49fbcc94d5aef3772d5e8dd862e04c5))

## [0.28.0](https://github.com/clavia-labs/tardigrade/compare/v0.27.0...v0.28.0) (2026-09-14)


### Features

* **host:** fork thread log from checkpoint ([#435](https://github.com/clavia-labs/tardigrade/issues/435)) ([1c53872](https://github.com/clavia-labs/tardigrade/commit/1c5387249bc23f21ea00adbc480d4119fa5d5621))
* **inference:** add model fallback ([#466](https://github.com/clavia-labs/tardigrade/issues/466)) ([4529404](https://github.com/clavia-labs/tardigrade/commit/452940429fe062204bcf070dd3dc3bf83c2497ae))


### Bug Fixes

* **agent:** retain text-epoch pairing ([#430](https://github.com/clavia-labs/tardigrade/issues/430)) ([2e20039](https://github.com/clavia-labs/tardigrade/commit/2e200391cab175c3da0f0f5c2c9eee9a985e34d6))
* **model:** update Bedrock adapter ([#465](https://github.com/clavia-labs/tardigrade/issues/465)) ([f3fa681](https://github.com/clavia-labs/tardigrade/commit/f3fa681a542dc6f6154bb61dbf26505adf3409cc))
* **model:** update provider packages ([#461](https://github.com/clavia-labs/tardigrade/issues/461)) ([641f242](https://github.com/clavia-labs/tardigrade/commit/641f242b8ce5585c3f2423d9ffcda7d8a491bc1a))
* **sandbox:** stream replay input ([#426](https://github.com/clavia-labs/tardigrade/issues/426)) ([1c25de4](https://github.com/clavia-labs/tardigrade/commit/1c25de45ad474f627ff955f4707d7d31e7b38b1e))

## [0.27.0](https://github.com/clavia-labs/tardigrade/compare/v0.26.0...v0.27.0) (2026-09-13)


### Features

* **http:** share API docs ([#449](https://github.com/clavia-labs/tardigrade/issues/449)) ([db19130](https://github.com/clavia-labs/tardigrade/commit/db19130a0e4b0f7c8b871b3c6e6b4c0d6b2cbfa1))


### Bug Fixes

* **cli:** accept custom model definitions ([#456](https://github.com/clavia-labs/tardigrade/issues/456)) ([4e59436](https://github.com/clavia-labs/tardigrade/commit/4e59436ea63a3780bc5b12bcc21011e21422b5c8))
* **compaction:** use model capacity ([#446](https://github.com/clavia-labs/tardigrade/issues/446)) ([ab5aa8b](https://github.com/clavia-labs/tardigrade/commit/ab5aa8b74703b3d1e0271fbbe4eab35da336ec71))
* **model:** recover unknown tools ([#455](https://github.com/clavia-labs/tardigrade/issues/455)) ([456adac](https://github.com/clavia-labs/tardigrade/commit/456adac693a701b1d6e127bfa17fe606ae6212c4))
* **worker-loader:** avoid callback reentry ([#453](https://github.com/clavia-labs/tardigrade/issues/453)) ([391e3af](https://github.com/clavia-labs/tardigrade/commit/391e3afc2917a994fa9aab3c655a2882fe46648b))

## [0.26.0](https://github.com/clavia-labs/tardigrade/compare/v0.25.0...v0.26.0) (2026-09-13)


### Features

* **model:** adopt Effect AI ([#438](https://github.com/clavia-labs/tardigrade/issues/438)) ([b2be4a4](https://github.com/clavia-labs/tardigrade/commit/b2be4a4e3d02b3f754485deb3569370e3afd3a7e))


### Bug Fixes

* **release:** restore published baseline ([#445](https://github.com/clavia-labs/tardigrade/issues/445)) ([5a9353c](https://github.com/clavia-labs/tardigrade/commit/5a9353c1ed5bd764610649e698ceb0c38752b877))
* **web:** repair quickstart tree ([#440](https://github.com/clavia-labs/tardigrade/issues/440)) ([2f99bf2](https://github.com/clavia-labs/tardigrade/commit/2f99bf2ca3eb798106861385753000f01e59753e))


### Reverts

* undo external reply changes ([#436](https://github.com/clavia-labs/tardigrade/issues/436)) ([4fca5f7](https://github.com/clavia-labs/tardigrade/commit/4fca5f74e7b5e4bad08b0cd9961617a9ef047fc2))

## [0.24.0](https://github.com/clavia-labs/tardigrade/compare/v0.23.0...v0.24.0) (2026-09-08)


### Features

* **agent:** bound and name delegation ([#408](https://github.com/clavia-labs/tardigrade/issues/408)) ([05565ef](https://github.com/clavia-labs/tardigrade/commit/05565efc8a58495f9ab9de5342f10592ae9094b4))


### Bug Fixes

* support parallel tool calls ([#411](https://github.com/clavia-labs/tardigrade/issues/411)) ([bb039f7](https://github.com/clavia-labs/tardigrade/commit/bb039f73767a0a0d6902b0be668beabf19fc02e5))

## [0.23.0](https://github.com/clavia-labs/tardigrade/compare/v0.22.3...v0.23.0) (2026-09-08)


### Features

* **api:** bound tree and roster reads ([#379](https://github.com/clavia-labs/tardigrade/issues/379)) ([fb9ebbf](https://github.com/clavia-labs/tardigrade/commit/fb9ebbf279615329624e64d498eba8794f113009))
* **core:** derive transition identities ([9b6ce9d](https://github.com/clavia-labs/tardigrade/commit/9b6ce9d4ce58881e3903e2281975e2cf51a3ded2))


### Bug Fixes

* **agent:** journal partial output on cancellation ([#386](https://github.com/clavia-labs/tardigrade/issues/386)) ([6e5b601](https://github.com/clavia-labs/tardigrade/commit/6e5b601eecd5bf2ca22b2346284e656b950e3864))
* **agent:** remove placement input ([#406](https://github.com/clavia-labs/tardigrade/issues/406)) ([842c052](https://github.com/clavia-labs/tardigrade/commit/842c052527755c377360a6521c30f4efea39f4d7))
* **agent:** require invocation handles ([#404](https://github.com/clavia-labs/tardigrade/issues/404)) ([eb01f58](https://github.com/clavia-labs/tardigrade/commit/eb01f58b8466382ce1d3ca351e8932797860dc8f))
* **core:** bound cancellation delivery ([#405](https://github.com/clavia-labs/tardigrade/issues/405)) ([c2350cd](https://github.com/clavia-labs/tardigrade/commit/c2350cdb409c733201f7189567fcff0637119112))
* **core:** retain operation ownership ([#403](https://github.com/clavia-labs/tardigrade/issues/403)) ([9b8bd88](https://github.com/clavia-labs/tardigrade/commit/9b8bd885b09f188f2b0bb783559903bcd1db661e))

## [0.22.3](https://github.com/clavia-labs/tardigrade/compare/v0.22.2...v0.22.3) (2026-09-07)


### Bug Fixes

* **host:** simplify thread creation ([#395](https://github.com/clavia-labs/tardigrade/issues/395)) ([018aca9](https://github.com/clavia-labs/tardigrade/commit/018aca9beac49ee855f9567a5c67f857dbe11113))

## [0.22.2](https://github.com/clavia-labs/tardigrade/compare/v0.22.1...v0.22.2) (2026-09-06)


### Bug Fixes

* **cli:** align onboarding flow ([#391](https://github.com/clavia-labs/tardigrade/issues/391)) ([675172d](https://github.com/clavia-labs/tardigrade/commit/675172d1c254bc963360c46848bd2f653ca62eda))
* **cloudflare:** commit deadline cancellation atomically ([#362](https://github.com/clavia-labs/tardigrade/issues/362)) ([5ca3a5c](https://github.com/clavia-labs/tardigrade/commit/5ca3a5c7c10ac60a00d8cfa6f26f756adc5a9689))
* **host:** retain the active drive ([#387](https://github.com/clavia-labs/tardigrade/issues/387)) ([c16a07c](https://github.com/clavia-labs/tardigrade/commit/c16a07c6c79a69ad608d0dd55e2ccafe958bc0ea))
* **model:** trust normalized usage ([#390](https://github.com/clavia-labs/tardigrade/issues/390)) ([4954c95](https://github.com/clavia-labs/tardigrade/commit/4954c9514660f790cb9b7966ceef62f5fc7b222d))

## [0.22.1](https://github.com/clavia-labs/tardigrade/compare/v0.22.0...v0.22.1) (2026-09-06)


### Bug Fixes

* **agent:** scope child thread identities ([#381](https://github.com/clavia-labs/tardigrade/issues/381)) ([1091338](https://github.com/clavia-labs/tardigrade/commit/1091338c14d6d5cd8a33ab2a2092cd4ebabf9be1))
* **core:** unify actor interactions ([#388](https://github.com/clavia-labs/tardigrade/issues/388)) ([061c10e](https://github.com/clavia-labs/tardigrade/commit/061c10e3a89dbcd8928c351ec06586925cdd6201))
* **server:** preserve supplied root identifiers ([#384](https://github.com/clavia-labs/tardigrade/issues/384)) ([924a5c0](https://github.com/clavia-labs/tardigrade/commit/924a5c034c954c2dbcc85db238e7259ac614c22c))

## [0.22.0](https://github.com/clavia-labs/tardigrade/compare/v0.21.0...v0.22.0) (2026-09-04)


### Features

* **cli:** generate Bun server ([#373](https://github.com/clavia-labs/tardigrade/issues/373)) ([0b41ee4](https://github.com/clavia-labs/tardigrade/commit/0b41ee44f0034785c83e6519e4619f2122559d1d))


### Bug Fixes

* **dev:** supply application layers ([#371](https://github.com/clavia-labs/tardigrade/issues/371)) ([d53a3f6](https://github.com/clavia-labs/tardigrade/commit/d53a3f6ce2099ee800ec458cb89af14c67ab37f0))

## [0.21.0](https://github.com/clavia-labs/tardigrade/compare/v0.20.0...v0.21.0) (2026-09-04)


### Features

* **example:** add React RLM chat ([#370](https://github.com/clavia-labs/tardigrade/issues/370)) ([0762f8d](https://github.com/clavia-labs/tardigrade/commit/0762f8de9cc2e0e0a2cff55823ecad1a3adda312))
* **model:** pass identity to adapter start ([#363](https://github.com/clavia-labs/tardigrade/issues/363)) ([1af898f](https://github.com/clavia-labs/tardigrade/commit/1af898fab405aa6af67d35fd94216661a265b6c5))
* **web:** add illustrations ([#352](https://github.com/clavia-labs/tardigrade/issues/352)) ([e6f988b](https://github.com/clavia-labs/tardigrade/commit/e6f988b49dc04ea0ed39cc29a8f755bf36a4ad78))
* **web:** improve docs interactions ([#349](https://github.com/clavia-labs/tardigrade/issues/349)) ([86f7f6b](https://github.com/clavia-labs/tardigrade/commit/86f7f6b08a0672d17a8bc607fce7ddf6b27a0d46))


### Bug Fixes

* **agent:** name children by parent run ([#364](https://github.com/clavia-labs/tardigrade/issues/364)) ([71f14f2](https://github.com/clavia-labs/tardigrade/commit/71f14f27ea3d1e522ca25c3e882029a4e519374c))
* **agent:** settle child delivery and cancellation ([af27e43](https://github.com/clavia-labs/tardigrade/commit/af27e4375ceafe03b6815c75938b341ef58e08d3))
* **model:** disable Bun fetch timeout ([#348](https://github.com/clavia-labs/tardigrade/issues/348)) ([8a88f73](https://github.com/clavia-labs/tardigrade/commit/8a88f73c59a5eced13e2480bc319a4fe18bd6c5f))
* **web:** clean preview metadata ([#347](https://github.com/clavia-labs/tardigrade/issues/347)) ([7819422](https://github.com/clavia-labs/tardigrade/commit/78194228749f90c3adea0baa99abe18a33740d9d))
* **web:** prefer html for crawlers ([#345](https://github.com/clavia-labs/tardigrade/issues/345)) ([3de0ed4](https://github.com/clavia-labs/tardigrade/commit/3de0ed42a1dbf6164333ea805131c43740e3afcb))
* **web:** refine mobile docs ([#340](https://github.com/clavia-labs/tardigrade/issues/340)) ([2f9b968](https://github.com/clavia-labs/tardigrade/commit/2f9b9688df6eba69579c5b8dba39a908962b9d23))

## [0.20.0](https://github.com/clavia-labs/tardigrade/compare/v0.19.0...v0.20.0) (2026-09-03)


### Features

* **core:** add incremental projections ([#333](https://github.com/clavia-labs/tardigrade/issues/333)) ([6261af2](https://github.com/clavia-labs/tardigrade/commit/6261af211dd12feb450683e01ea382a2f9db4d9a))
* **web:** render MDX docs ([#322](https://github.com/clavia-labs/tardigrade/issues/322)) ([a402047](https://github.com/clavia-labs/tardigrade/commit/a4020470430bffe5d14ecbc62dfa9450e1198ee2))


### Bug Fixes

* **ci:** link Vercel project ([#327](https://github.com/clavia-labs/tardigrade/issues/327)) ([722aa7f](https://github.com/clavia-labs/tardigrade/commit/722aa7f3c72353a7e9ffd697ef0f4435c61d9cd8))
* **ci:** target Vercel preset ([#329](https://github.com/clavia-labs/tardigrade/issues/329)) ([72779cb](https://github.com/clavia-labs/tardigrade/commit/72779cb4b1f8e876f4429856e9dc1cb3666200c2))
* **docs:** render machine equations ([#335](https://github.com/clavia-labs/tardigrade/issues/335)) ([2aa37e5](https://github.com/clavia-labs/tardigrade/commit/2aa37e5c73b59fae255dd90061cc2499e7a0cd05))
* **docs:** simplify machine equations ([#337](https://github.com/clavia-labs/tardigrade/issues/337)) ([352d8d4](https://github.com/clavia-labs/tardigrade/commit/352d8d4b241b9a4bbcfb0ae2c0be9b10cbb0c4d5))
* smooth quickstart flow ([#330](https://github.com/clavia-labs/tardigrade/issues/330)) ([8e82c18](https://github.com/clavia-labs/tardigrade/commit/8e82c185e97f68b2d66a064474a1175ac01ea7b1))

## [0.19.0](https://github.com/clavia-labs/tardigrade/compare/v0.18.0...v0.19.0) (2026-09-01)


### Features

* **cli:** add actor templates ([#319](https://github.com/clavia-labs/tardigrade/issues/319)) ([e5d6171](https://github.com/clavia-labs/tardigrade/commit/e5d6171e7cdf49ec9b00bd0b6070c50ada3073ad))


### Bug Fixes

* **cli:** explain missing project ([#321](https://github.com/clavia-labs/tardigrade/issues/321)) ([1ce1151](https://github.com/clavia-labs/tardigrade/commit/1ce11515808a20c61246da2f81cb52254f54c29e))

## [0.18.0](https://github.com/clavia-labs/tardigrade/compare/v0.17.0...v0.18.0) (2026-09-01)


### Features

* **agent:** select compaction model ([#312](https://github.com/clavia-labs/tardigrade/issues/312)) ([68f2e0e](https://github.com/clavia-labs/tardigrade/commit/68f2e0efe2dccc8be11ba7c39c2a2f1a20f26b1a))
* **server:** stream actor threads ([#317](https://github.com/clavia-labs/tardigrade/issues/317)) ([6eee447](https://github.com/clavia-labs/tardigrade/commit/6eee4479655d540a1a91c23644efe92c063ce501))


### Bug Fixes

* **cli:** default actor name ([#318](https://github.com/clavia-labs/tardigrade/issues/318)) ([4a007f9](https://github.com/clavia-labs/tardigrade/commit/4a007f943c244b9700eb54c58977ceffcd677ec9))

## [0.17.0](https://github.com/clavia-labs/tardigrade/compare/v0.16.0...v0.17.0) (2026-08-30)


### Features

* **core:** cancel method invocations ([#309](https://github.com/clavia-labs/tardigrade/issues/309)) ([6525116](https://github.com/clavia-labs/tardigrade/commit/65251161906cddbb4cb284ba21e9f0281e022dd1))


### Bug Fixes

* **ci:** ignore web releases ([#308](https://github.com/clavia-labs/tardigrade/issues/308)) ([f3f5d97](https://github.com/clavia-labs/tardigrade/commit/f3f5d97803a0db0a6119495c4287c16b0b3cadfc))
* **model:** retry connection errors ([#310](https://github.com/clavia-labs/tardigrade/issues/310)) ([4f068a7](https://github.com/clavia-labs/tardigrade/commit/4f068a78d7a3d2cc370ca6e997ead95cbbdf3fd7))

## [0.16.0](https://github.com/clavia-labs/tardigrade/compare/v0.15.0...v0.16.0) (2026-08-29)


### Features

* push committed event tails ([#301](https://github.com/clavia-labs/tardigrade/issues/301)) ([0786eaf](https://github.com/clavia-labs/tardigrade/commit/0786eaf2cad1fa867c716d473e35bbacf1239607))


### Bug Fixes

* **models:** isolate catalog storage ([#303](https://github.com/clavia-labs/tardigrade/issues/303)) ([3f349f0](https://github.com/clavia-labs/tardigrade/commit/3f349f0eda6524950ce9e187ae9bbf53c68ea6e7))
* **web:** clarify example prompt ([#294](https://github.com/clavia-labs/tardigrade/issues/294)) ([31da8b0](https://github.com/clavia-labs/tardigrade/commit/31da8b0c174463e262fdd778a1da3bb2897dc9d0))

## [0.15.0](https://github.com/clavia-labs/tardigrade/compare/v0.14.0...v0.15.0) (2026-08-29)


### Features

* isolate actor threads ([#298](https://github.com/clavia-labs/tardigrade/issues/298)) ([59ce425](https://github.com/clavia-labs/tardigrade/commit/59ce4258f2d440870b2822633534e33ade215838))

## [0.14.0](https://github.com/clavia-labs/tardigrade/compare/v0.13.0...v0.14.0) (2026-08-28)


### Features

* **cloudflare:** isolate actor threads ([#292](https://github.com/clavia-labs/tardigrade/issues/292)) ([f5f3156](https://github.com/clavia-labs/tardigrade/commit/f5f3156029a87e1007f516862cdb4d93eed7c029))

## [0.13.0](https://github.com/clavia-labs/tardigrade/compare/v0.12.0...v0.13.0) (2026-08-28)


### Features

* **models:** observe inference deltas ([#290](https://github.com/clavia-labs/tardigrade/issues/290)) ([353f5ef](https://github.com/clavia-labs/tardigrade/commit/353f5ef2299c8179192dc704f31e921ded9c7797))

## [0.12.0](https://github.com/clavia-labs/tardigrade/compare/v0.11.0...v0.12.0) (2026-08-27)


### Features

* **cloudflare:** expose application layers ([#285](https://github.com/clavia-labs/tardigrade/issues/285)) ([040564f](https://github.com/clavia-labs/tardigrade/commit/040564f7f9be0e2333a2c01f2680189068cdf906))

## [0.11.0](https://github.com/clavia-labs/tardigrade/compare/v0.10.1...v0.11.0) (2026-08-27)


### Features

* add durable method alarms ([#274](https://github.com/clavia-labs/tardigrade/issues/274)) ([de49c5f](https://github.com/clavia-labs/tardigrade/commit/de49c5f4cd9b332ddbf902fac8570d49305087a2))
* **models:** add catalog policy ([#283](https://github.com/clavia-labs/tardigrade/issues/283)) ([e0a47bb](https://github.com/clavia-labs/tardigrade/commit/e0a47bbf49736d1c7a33836266cfb633ef85ab80))
* **web:** add landing page ([#275](https://github.com/clavia-labs/tardigrade/issues/275)) ([6c8445d](https://github.com/clavia-labs/tardigrade/commit/6c8445dd5d11479dcc61353871f97690b5e25c39))
* **web:** add mobile navigation ([#281](https://github.com/clavia-labs/tardigrade/issues/281)) ([dc2468c](https://github.com/clavia-labs/tardigrade/commit/dc2468c325219f7fa2bea19eb8c0b926848d73ae))
* **web:** add site favicon ([#284](https://github.com/clavia-labs/tardigrade/issues/284)) ([fbee8fd](https://github.com/clavia-labs/tardigrade/commit/fbee8fd048eaa14eb4d4d1cc16eda9089c2791ca))


### Bug Fixes

* **bun:** isolate model code ([#271](https://github.com/clavia-labs/tardigrade/issues/271)) ([805aa17](https://github.com/clavia-labs/tardigrade/commit/805aa179639d218646d70d9021196b2656f33809))
* **code:** bound package calls ([#273](https://github.com/clavia-labs/tardigrade/issues/273)) ([91f875e](https://github.com/clavia-labs/tardigrade/commit/91f875ea05a775c04dd990f9d8ca60602e519dcc))
* **web:** stop mobile autoplay ([#282](https://github.com/clavia-labs/tardigrade/issues/282)) ([8244533](https://github.com/clavia-labs/tardigrade/commit/8244533725eaef8fa3738be2ba2c97fd60e3aab8))

## [0.10.1](https://github.com/clavia-labs/tardigrade/compare/v0.10.0...v0.10.1) (2026-08-26)


### Bug Fixes

* **publish:** export actor methods ([dbd15db](https://github.com/clavia-labs/tardigrade/commit/dbd15dba708fb4b9398df14577f046fd5e97f18d))

## [0.10.0](https://github.com/clavia-labs/tardigrade/compare/v0.9.0...v0.10.0) (2026-08-26)


### Features

* release callable actors ([bcb4fae](https://github.com/clavia-labs/tardigrade/commit/bcb4fae767233e18a52dd7d81141585d834dab1f))

## [0.9.0](https://github.com/clavia-labs/tardigrade/compare/v0.8.0...v0.9.0) (2026-08-25)


### Features

* **agent:** summarize code execution ([#259](https://github.com/clavia-labs/tardigrade/issues/259)) ([6764d29](https://github.com/clavia-labs/tardigrade/commit/6764d2969cdf544854e21e26d94f90bd721d7b3d))


### Bug Fixes

* **cloudflare:** dispose loaded workers ([#261](https://github.com/clavia-labs/tardigrade/issues/261)) ([3ff0e68](https://github.com/clavia-labs/tardigrade/commit/3ff0e68bac05a071e10ab5fb29212a0fe8113c3e))
* **code:** compare replay arguments structurally ([#260](https://github.com/clavia-labs/tardigrade/issues/260)) ([8b85922](https://github.com/clavia-labs/tardigrade/commit/8b85922b6dfab3bf15bdcc4a8d30531a4fb7b066))
* **core:** reconcile component transitions ([#257](https://github.com/clavia-labs/tardigrade/issues/257)) ([524ffeb](https://github.com/clavia-labs/tardigrade/commit/524ffebf282e236773af1434b008f03a209a9146))

## [0.8.0](https://github.com/clavia-labs/tardigrade/compare/v0.7.1...v0.8.0) (2026-08-25)


### Features

* **cli:** streamline actor onboarding ([#254](https://github.com/clavia-labs/tardigrade/issues/254)) ([cdb77fd](https://github.com/clavia-labs/tardigrade/commit/cdb77fd2e66df9864ce93a58faba74e0cafb9853))

## [0.7.1](https://github.com/clavia-labs/tardigrade/compare/v0.7.0...v0.7.1) (2026-08-24)


### Bug Fixes

* **ci:** refresh release candidates ([#246](https://github.com/clavia-labs/tardigrade/issues/246)) ([caf35c6](https://github.com/clavia-labs/tardigrade/commit/caf35c6f8b5d60e8a77e5863228410ef5c581016))
* **cli:** complete published deploys ([#248](https://github.com/clavia-labs/tardigrade/issues/248)) ([39ef10a](https://github.com/clavia-labs/tardigrade/commit/39ef10a7acf3fde4371f7c28a584150fb016eed3))

## [0.7.0](https://github.com/clavia-labs/tardigrade/compare/v0.6.0...v0.7.0) (2026-08-24)


### Features

* **agent:** select model references ([#236](https://github.com/clavia-labs/tardigrade/issues/236)) ([d3baba5](https://github.com/clavia-labs/tardigrade/commit/d3baba557a953717e50c4856e09499bd70c2be5d))
* **celld:** replay package calls ([#243](https://github.com/clavia-labs/tardigrade/issues/243)) ([7563067](https://github.com/clavia-labs/tardigrade/commit/7563067ce908c223f825e265c33c837226fb64b7))
* **cli:** configure model providers ([#238](https://github.com/clavia-labs/tardigrade/issues/238)) ([2b0de55](https://github.com/clavia-labs/tardigrade/commit/2b0de557d6dc973ba31835fa25ac7b318980f79d))
* **cli:** scaffold actor project ([#241](https://github.com/clavia-labs/tardigrade/issues/241)) ([e410551](https://github.com/clavia-labs/tardigrade/commit/e41055131eeb0312e9c26da2b45c5a1c7b11ec58))
* **cli:** scaffold Celld deployment ([#242](https://github.com/clavia-labs/tardigrade/issues/242)) ([8085de7](https://github.com/clavia-labs/tardigrade/commit/8085de74b68aaaf3df31fa45c5833a6356f6747d))
* **cloudflare:** mount actor methods ([#239](https://github.com/clavia-labs/tardigrade/issues/239)) ([527e8e6](https://github.com/clavia-labs/tardigrade/commit/527e8e602e15dfa3fd0b1a1d852a6f0682cd73ef))
* **models:** serve provider directory ([#237](https://github.com/clavia-labs/tardigrade/issues/237)) ([b318beb](https://github.com/clavia-labs/tardigrade/commit/b318beb3ee1bf367c7ef522ca8dcfeb1f8695691))


### Bug Fixes

* **ci:** find stable baseline ([#232](https://github.com/clavia-labs/tardigrade/issues/232)) ([0bbc6e9](https://github.com/clavia-labs/tardigrade/commit/0bbc6e9bd4c8ad97e36abe71646115604de1db91))

## [0.6.0](https://github.com/clavia-labs/tardigrade/compare/v0.5.0...v0.6.0) (2026-08-24)


### Features

* **agent:** declare actor methods ([#228](https://github.com/clavia-labs/tardigrade/issues/228)) ([6937d77](https://github.com/clavia-labs/tardigrade/commit/6937d777b04368ca2da5ab124f465c753bd7deec))
* **agent:** preserve usage evidence ([#221](https://github.com/clavia-labs/tardigrade/issues/221)) ([6f55b1f](https://github.com/clavia-labs/tardigrade/commit/6f55b1fd5e68c236a4d6d87a85064d07f60385b1))
* **api:** serve actor methods ([#231](https://github.com/clavia-labs/tardigrade/issues/231)) ([467518e](https://github.com/clavia-labs/tardigrade/commit/467518e5220c769606328e9898d291d5d2bdc8ff))
* **brand:** add community logos ([#230](https://github.com/clavia-labs/tardigrade/issues/230)) ([783c0b5](https://github.com/clavia-labs/tardigrade/commit/783c0b52424fde9fc2904f0816bd1e0ab02d3934))
* **cloudflare:** add durable actor host ([#224](https://github.com/clavia-labs/tardigrade/issues/224)) ([6a2f89f](https://github.com/clavia-labs/tardigrade/commit/6a2f89fb0b0bc3d9e786d7a439d65d8d91fb8921))
* **cloudflare:** run durable agents ([#226](https://github.com/clavia-labs/tardigrade/issues/226)) ([328d9c3](https://github.com/clavia-labs/tardigrade/commit/328d9c312e8f9cd973f83db7b7b2880950333d38))
* expose agent call contracts ([#219](https://github.com/clavia-labs/tardigrade/issues/219)) ([33f877e](https://github.com/clavia-labs/tardigrade/commit/33f877e96ef26b74b33b75b8260436b9dddf4a62))
* **host:** settle threads concurrently ([#220](https://github.com/clavia-labs/tardigrade/issues/220)) ([74f183c](https://github.com/clavia-labs/tardigrade/commit/74f183c0e891814f20b1f710969ba4fb598c339d))
* **registry:** add platform bindings ([#225](https://github.com/clavia-labs/tardigrade/issues/225)) ([2988fe4](https://github.com/clavia-labs/tardigrade/commit/2988fe45b62682251ed5923b88503673ef6a8db2))
* unify actor communication ([#217](https://github.com/clavia-labs/tardigrade/issues/217)) ([f8a597b](https://github.com/clavia-labs/tardigrade/commit/f8a597bd9b0c0e2af26e73f8629b02eb7fbaf0fa))


### Bug Fixes

* **ci:** close release race ([#210](https://github.com/clavia-labs/tardigrade/issues/210)) ([768377c](https://github.com/clavia-labs/tardigrade/commit/768377cc98f6532a6ff26b21c96f42af11fd8d78))
* **ci:** report release checks ([#212](https://github.com/clavia-labs/tardigrade/issues/212)) ([c91f7fa](https://github.com/clavia-labs/tardigrade/commit/c91f7fa22331951931818267d6196063b94c0f61))
* **ci:** scope release discovery ([#211](https://github.com/clavia-labs/tardigrade/issues/211)) ([53c3a8a](https://github.com/clavia-labs/tardigrade/commit/53c3a8a736e279e34f6a22f4300635cb1bbc3213))
* **ci:** verify candidate tree ([#207](https://github.com/clavia-labs/tardigrade/issues/207)) ([f500555](https://github.com/clavia-labs/tardigrade/commit/f5005556ce9da93476badd549ddf6ff17de314d8))
* **code:** stabilize agent execution ([#222](https://github.com/clavia-labs/tardigrade/issues/222)) ([df426ea](https://github.com/clavia-labs/tardigrade/commit/df426ead167dcfd061b3d565396502c24aefbbdd))
* validate runtime policy inputs ([#218](https://github.com/clavia-labs/tardigrade/issues/218)) ([00f6f7f](https://github.com/clavia-labs/tardigrade/commit/00f6f7fcab1fe0b49c951a53bad9914013434dc3))

## [0.5.0](https://github.com/clavia-labs/tardigrade/compare/v0.5.0-rc...v0.5.0) (2026-08-22)


### Features

* promote release trunk ([c41ee98](https://github.com/clavia-labs/tardigrade/commit/c41ee98b77a7b20b5986adae5aa42733f77873c2))


### Bug Fixes

* **agent:** expose report settlement ([#204](https://github.com/clavia-labs/tardigrade/issues/204)) ([fb9b43c](https://github.com/clavia-labs/tardigrade/commit/fb9b43c1d95f29f68c0c192f8da44f07fce0652a))
* **agent:** stop reply chains ([#199](https://github.com/clavia-labs/tardigrade/issues/199)) ([c89cb71](https://github.com/clavia-labs/tardigrade/commit/c89cb71f5a0e446cdecbaf161ebbaf9a93eaa03e))
* **ci:** build candidate tree ([#203](https://github.com/clavia-labs/tardigrade/issues/203)) ([b0ab214](https://github.com/clavia-labs/tardigrade/commit/b0ab214f96b2508ce204f7a34f6cee939c7d9880))
* **ci:** pin release candidate ([#202](https://github.com/clavia-labs/tardigrade/issues/202)) ([96cc008](https://github.com/clavia-labs/tardigrade/commit/96cc00840d962c02b4af16dab126a69c4db31c12))

## [0.5.0-rc](https://github.com/clavia-labs/tardigrade/compare/v0.4.0...v0.5.0-rc) (2026-08-21)


### Features

* add linked channels ([#191](https://github.com/clavia-labs/tardigrade/issues/191)) ([304ee54](https://github.com/clavia-labs/tardigrade/commit/304ee54dd8cf35fe880bfb4e338845541e6c8eae))
* name component output view ([#189](https://github.com/clavia-labs/tardigrade/issues/189)) ([a74da0b](https://github.com/clavia-labs/tardigrade/commit/a74da0b708b984dbafa3d19051e0ae87ed79b40a))
* prefer native output ([#192](https://github.com/clavia-labs/tardigrade/issues/192)) ([784caf9](https://github.com/clavia-labs/tardigrade/commit/784caf94cbb5cfb5950d20efa87d67ac3f3a2fd0))

## [0.4.0](https://github.com/clavia-labs/tardigrade/compare/v0.4.0-rc...v0.4.0) (2026-08-21)


### ⚠ BREAKING CHANGES

* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139))
* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13))

### Features

* **actors:** build and push ([#149](https://github.com/clavia-labs/tardigrade/issues/149)) ([a48321b](https://github.com/clavia-labs/tardigrade/commit/a48321bff18dce045dbfd47c5e4674d0198852f7))
* add code-first agent harness framework ([#1](https://github.com/clavia-labs/tardigrade/issues/1)) ([024cfba](https://github.com/clavia-labs/tardigrade/commit/024cfbabccec5c802666de2665e1e5425fd064d1))
* adopt Effect v4 primitives for schemas, retries, and secrets ([#11](https://github.com/clavia-labs/tardigrade/issues/11)) ([daefba0](https://github.com/clavia-labs/tardigrade/commit/daefba024b9fc02edc9b8c2eb6a5919f957a4c23))
* **agent:** capability assembly ([#72](https://github.com/clavia-labs/tardigrade/issues/72)) ([1c708d2](https://github.com/clavia-labs/tardigrade/commit/1c708d2ad634dc479673f8140a6f8b10c54ddd50))
* **agent:** export the actor ([#34](https://github.com/clavia-labs/tardigrade/issues/34)) ([7a585fa](https://github.com/clavia-labs/tardigrade/commit/7a585fa8507fc739f21d7125ac5582f8c6b77bbb))
* **agent:** harden inference recovery ([#108](https://github.com/clavia-labs/tardigrade/issues/108)) ([8378aea](https://github.com/clavia-labs/tardigrade/commit/8378aead901c49055dfb77eca4be3b81c55cc028))
* **agent:** name it createRlmAgent ([#30](https://github.com/clavia-labs/tardigrade/issues/30)) ([b114023](https://github.com/clavia-labs/tardigrade/commit/b114023a1da2e88f87e016054e5efbac6a407f4b))
* **agent:** pluggable tool surface ([#50](https://github.com/clavia-labs/tardigrade/issues/50)) ([b3127c4](https://github.com/clavia-labs/tardigrade/commit/b3127c4ef39be4efe7313d550be85d38cd8910fb))
* **agent:** record cost provenance ([#61](https://github.com/clavia-labs/tardigrade/issues/61)) ([f18483b](https://github.com/clavia-labs/tardigrade/commit/f18483b0fb1f6e70cbd5702d9a57de70e9a3b63b))
* **agent:** root export for rlm ([#33](https://github.com/clavia-labs/tardigrade/issues/33)) ([115edb6](https://github.com/clavia-labs/tardigrade/commit/115edb6b8c4c3794e2b5df512c7ca8de4948d88e))
* **agent:** system as projection ([#85](https://github.com/clavia-labs/tardigrade/issues/85)) ([7917b0d](https://github.com/clavia-labs/tardigrade/commit/7917b0dd2f4239cdafbfbc03c9dc117a6eba5cba))
* **agent:** workspace package ([#94](https://github.com/clavia-labs/tardigrade/issues/94)) ([2003834](https://github.com/clavia-labs/tardigrade/commit/2003834146ea62c3e5e11c8b235bef53d0616775))
* **bun:** durable workspace binding ([#93](https://github.com/clavia-labs/tardigrade/issues/93)) ([f635446](https://github.com/clavia-labs/tardigrade/commit/f635446cf2a4f89a46f452761f3aa9a1fa895b6b))
* **bun:** file telemetry layer ([#63](https://github.com/clavia-labs/tardigrade/issues/63)) ([2b73016](https://github.com/clavia-labs/tardigrade/commit/2b730163ce7e237543a0ec7367e6bd37ac9fd22d))
* **bun:** otlp convenience layer ([#58](https://github.com/clavia-labs/tardigrade/issues/58)) ([5ce827d](https://github.com/clavia-labs/tardigrade/commit/5ce827dc5f31f54b996f97df069ebd772f27cf94))
* **bun:** workspace sql binding ([#97](https://github.com/clavia-labs/tardigrade/issues/97)) ([ef1cf7b](https://github.com/clavia-labs/tardigrade/commit/ef1cf7b8f870650e51ffc837128127cded5ed6cf))
* **cli:** dev asks for a model ([#143](https://github.com/clavia-labs/tardigrade/issues/143)) ([3102f61](https://github.com/clavia-labs/tardigrade/commit/3102f61add932a1b746f7eecfa590aae0adfb0f9))
* **client:** derive the sdk from the api ([#135](https://github.com/clavia-labs/tardigrade/issues/135)) ([193c839](https://github.com/clavia-labs/tardigrade/commit/193c839398861af04d3036ee569027b1c29c95b7))
* **cli:** finish local quickstart ([#148](https://github.com/clavia-labs/tardigrade/issues/148)) ([f8d3c4b](https://github.com/clavia-labs/tardigrade/commit/f8d3c4b34521979e04acaa80bbff533968074382))
* **cli:** list available actors ([#150](https://github.com/clavia-labs/tardigrade/issues/150)) ([93dc099](https://github.com/clavia-labs/tardigrade/commit/93dc0991a8ab8c9d12cd9017fdc53f2204516253))
* **cli:** setup and a reaching actor ([#142](https://github.com/clavia-labs/tardigrade/issues/142)) ([5a660f2](https://github.com/clavia-labs/tardigrade/commit/5a660f21d7a775abf6466083b40bc7bb903dda88))
* **cli:** tdg command ([#136](https://github.com/clavia-labs/tardigrade/issues/136)) ([1e3e8c1](https://github.com/clavia-labs/tardigrade/commit/1e3e8c1ee4f3717ca090a2150d6d6cc20650a2ff))
* close the type holes the audit found and reject any ([#10](https://github.com/clavia-labs/tardigrade/issues/10)) ([a3d887e](https://github.com/clavia-labs/tardigrade/commit/a3d887ec0c94d3c4b170477c34f16a73e2a3d875))
* **code:** default seam services ([#64](https://github.com/clavia-labs/tardigrade/issues/64)) ([0d48c70](https://github.com/clavia-labs/tardigrade/commit/0d48c70c8498013d5478ec6dd4001ac6f565a28a))
* **codemode:** optional code mode package and a prose gate ([#6](https://github.com/clavia-labs/tardigrade/issues/6)) ([190be2c](https://github.com/clavia-labs/tardigrade/commit/190be2cb1bf2b849e441971e802416b18e0d40ab))
* **code:** packages flow as values ([#119](https://github.com/clavia-labs/tardigrade/issues/119)) ([eaf07be](https://github.com/clavia-labs/tardigrade/commit/eaf07becb6002cbd531521c7fab98a257ea1ed27))
* **code:** sql runner doc ([#98](https://github.com/clavia-labs/tardigrade/issues/98)) ([17044e5](https://github.com/clavia-labs/tardigrade/commit/17044e57944a36fa7284ed899cc101cbbf721ec3))
* **code:** type package requirements ([#117](https://github.com/clavia-labs/tardigrade/issues/117)) ([1386b55](https://github.com/clavia-labs/tardigrade/commit/1386b553ef9216d45197e8ecb7f12997b7e27f9e))
* **core:** check machine state names at both tiers ([#8](https://github.com/clavia-labs/tardigrade/issues/8)) ([d397467](https://github.com/clavia-labs/tardigrade/commit/d397467445c8f3d5747c114edcb5babfa88d30cc))
* **core:** driver give-up guard spec ([#122](https://github.com/clavia-labs/tardigrade/issues/122)) ([7a354f0](https://github.com/clavia-labs/tardigrade/commit/7a354f0656ea40400d4074a8f7aef8cb3bd3a7e5))
* **core:** facets observe service ([#121](https://github.com/clavia-labs/tardigrade/issues/121)) ([ab1ac93](https://github.com/clavia-labs/tardigrade/commit/ab1ac9317437d133e3894dbe1e55d8f21d9718d6))
* **evolve:** add GEPA harness orchestrator ([#2](https://github.com/clavia-labs/tardigrade/issues/2)) ([609f0fa](https://github.com/clavia-labs/tardigrade/commit/609f0fac361b5ffa5aee2adb2f3d299ed07b2b17))
* **evolve:** make GEPA mutate by model reflection ([#12](https://github.com/clavia-labs/tardigrade/issues/12)) ([0c2b6f0](https://github.com/clavia-labs/tardigrade/commit/0c2b6f0d87157205b37bcedb3f79a72c432b9107))
* **evolve:** track optimization cost ([#4](https://github.com/clavia-labs/tardigrade/issues/4)) ([8f9a11a](https://github.com/clavia-labs/tardigrade/commit/8f9a11ac19532666bafecb4b18296b3e689816de))
* **harness:** let a caller state the model's output ceiling ([#15](https://github.com/clavia-labs/tardigrade/issues/15)) ([55b0404](https://github.com/clavia-labs/tardigrade/commit/55b0404a57ba63fa7fb1c1bce915e2126ea0c5aa))
* **harness:** subagent delegation with session host and derived cost trees ([#5](https://github.com/clavia-labs/tardigrade/issues/5)) ([db97218](https://github.com/clavia-labs/tardigrade/commit/db97218f1b1c1c0573f606a0c70b2a8e05e29e08))
* journal model backoff so a restart can wait out a queue ([#19](https://github.com/clavia-labs/tardigrade/issues/19)) ([868f107](https://github.com/clavia-labs/tardigrade/commit/868f1072c593dd8bb77c6f5697704b759a812143))
* **model:** declared output limits ([#41](https://github.com/clavia-labs/tardigrade/issues/41)) ([4a22ab3](https://github.com/clavia-labs/tardigrade/commit/4a22ab3a7448d093a0e22ef0bde17b8cbe1d0f72))
* **model:** honor retry-after ([#38](https://github.com/clavia-labs/tardigrade/issues/38)) ([0c3ef9f](https://github.com/clavia-labs/tardigrade/commit/0c3ef9f5599b5075a150522d58057b500607c365))
* **model:** tunable stream bounds ([#54](https://github.com/clavia-labs/tardigrade/issues/54)) ([b3ef1e0](https://github.com/clavia-labs/tardigrade/commit/b3ef1e0d62c93f465063f4489f432ef03e7ee133))
* **model:** wire-reported cost provenance ([#67](https://github.com/clavia-labs/tardigrade/issues/67)) ([8d86873](https://github.com/clavia-labs/tardigrade/commit/8d86873f73141549e6ad3877de7b997f5e357a51))
* publish as tardie ([#147](https://github.com/clavia-labs/tardigrade/issues/147)) ([b020b2c](https://github.com/clavia-labs/tardigrade/commit/b020b2c8a3e1100606836a4eac89731211ed08f3))
* publish to npm ([#80](https://github.com/clavia-labs/tardigrade/issues/80)) ([73386a8](https://github.com/clavia-labs/tardigrade/commit/73386a862ef7f69135b977f08c7e8fc1ed0689e7))
* reserve model spend and project per-request options ([#21](https://github.com/clavia-labs/tardigrade/issues/21)) ([60dd9e6](https://github.com/clavia-labs/tardigrade/commit/60dd9e6d111c04797077c92627650b8d5abe1b92))
* **server:** self host api ([#129](https://github.com/clavia-labs/tardigrade/issues/129)) ([c8189ca](https://github.com/clavia-labs/tardigrade/commit/c8189ca48b4c695bb470fa071cc97ee12ada5edd))
* span pass and tracer seam ([#52](https://github.com/clavia-labs/tardigrade/issues/52)) ([b99334d](https://github.com/clavia-labs/tardigrade/commit/b99334db4cfb071dd6206003f394483867cc7121))
* unify npm package ([#100](https://github.com/clavia-labs/tardigrade/issues/100)) ([e0bfa37](https://github.com/clavia-labs/tardigrade/commit/e0bfa37d4415a2fe6e83e0d46291995e4d5becc3))
* **voyager:** refine actor navigation ([#151](https://github.com/clavia-labs/tardigrade/issues/151)) ([81302f3](https://github.com/clavia-labs/tardigrade/commit/81302f387e886c7147901ca9481895a7dc230f13))
* **voyager:** render native API ([#153](https://github.com/clavia-labs/tardigrade/issues/153)) ([a92cd3b](https://github.com/clavia-labs/tardigrade/commit/a92cd3b4c7b1d112c9095ad8a718845da47a600b))
* **voyager:** trajectory explorer ui ([#133](https://github.com/clavia-labs/tardigrade/issues/133)) ([226514a](https://github.com/clavia-labs/tardigrade/commit/226514aa5f9760f49953929e4868fbbaecbaf38b))
* **voyager:** window brush and chrome ([#134](https://github.com/clavia-labs/tardigrade/issues/134)) ([657c112](https://github.com/clavia-labs/tardigrade/commit/657c112497eccc402e1f7a63ff50583c795a664a))


### Bug Fixes

* **agent:** compact inside a turn ([#49](https://github.com/clavia-labs/tardigrade/issues/49)) ([34e5fb6](https://github.com/clavia-labs/tardigrade/commit/34e5fb6babf34f5fc9395d2b1c997d7269649487))
* carry provider reasoning state across turns ([#17](https://github.com/clavia-labs/tardigrade/issues/17)) ([cf9c7b6](https://github.com/clavia-labs/tardigrade/commit/cf9c7b6e28df0304c76f93a4cb871e639517b5f3))
* **cli:** prepare npm release ([#155](https://github.com/clavia-labs/tardigrade/issues/155)) ([4f54bbd](https://github.com/clavia-labs/tardigrade/commit/4f54bbd8cda722ecb0c3d447ac06a33039e5d119))
* continue truncated answers and compact before a request that will not fit ([#23](https://github.com/clavia-labs/tardigrade/issues/23)) ([e72f947](https://github.com/clavia-labs/tardigrade/commit/e72f9476841389747abc62b87cb13fe9aa55f0fe))
* **examples:** codeModeFor options form ([#130](https://github.com/clavia-labs/tardigrade/issues/130)) ([277ec40](https://github.com/clavia-labs/tardigrade/commit/277ec40ab0be0c5c5cbf901fdba65d88944d8c87))
* handle published dry runs ([#104](https://github.com/clavia-labs/tardigrade/issues/104)) ([2da1dae](https://github.com/clavia-labs/tardigrade/commit/2da1dae40afd4ba16dd25c4d237367cf85de4a99))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14)) ([73197ba](https://github.com/clavia-labs/tardigrade/commit/73197ba9c17a5368c72a779fdea9ed4a2f2702e2))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13)) ([b5d3c11](https://github.com/clavia-labs/tardigrade/commit/b5d3c11e6b5f4747a05b356791d81ac2916196f4))
* honour routes on the OpenAI-compatible gateway path ([#20](https://github.com/clavia-labs/tardigrade/issues/20)) ([678bba4](https://github.com/clavia-labs/tardigrade/commit/678bba4f01cee14ba67a2b913a6ca32075784cb0))
* **host:** type thread layers ([#57](https://github.com/clavia-labs/tardigrade/issues/57)) ([f615244](https://github.com/clavia-labs/tardigrade/commit/f61524401218f878786744a65ba7666c026fbbab))
* install stable package ([#157](https://github.com/clavia-labs/tardigrade/issues/157)) ([ad13106](https://github.com/clavia-labs/tardigrade/commit/ad1310604dafca7de6e9bd3cd4503fca2eb85029))
* **model:** key per ceiling rung ([#42](https://github.com/clavia-labs/tardigrade/issues/42)) ([5567ef7](https://github.com/clavia-labs/tardigrade/commit/5567ef7e5fa4dbd0d3df39d3b3e9bc48940e0b87))
* **model:** truncation fails loudly ([#39](https://github.com/clavia-labs/tardigrade/issues/39)) ([6d664c5](https://github.com/clavia-labs/tardigrade/commit/6d664c5bb78d7ea54a7bd9d3a25029c21dfc9cbf))
* read limits from the model, and fail where a guess would have been quiet ([#18](https://github.com/clavia-labs/tardigrade/issues/18)) ([8bb0941](https://github.com/clavia-labs/tardigrade/commit/8bb09416dafb1b72830749630d9ef7ba863ab9fd))
* track unified release scope ([#105](https://github.com/clavia-labs/tardigrade/issues/105)) ([b6fbdc3](https://github.com/clavia-labs/tardigrade/commit/b6fbdc343ad2aeb9cc17419915540e92bec6a04d))
* **voyager:** refine actor navigation ([#152](https://github.com/clavia-labs/tardigrade/issues/152)) ([ebb1e4d](https://github.com/clavia-labs/tardigrade/commit/ebb1e4d6975baebbf2ea4a1001cdcf8e5d993d27))
* **voyager:** refine API presentation ([#154](https://github.com/clavia-labs/tardigrade/issues/154)) ([0dcd42e](https://github.com/clavia-labs/tardigrade/commit/0dcd42ea7165b82b66167985c2d4bc93bb0e38cd))


### Code Refactoring

* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127)) ([210c170](https://github.com/clavia-labs/tardigrade/commit/210c17019d9543d3037a3f7b92d10122e56ef3e0))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125)) ([7d1dd73](https://github.com/clavia-labs/tardigrade/commit/7d1dd7319c9f2dc057252245b6fe14ca85072fb6))
* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141)) ([caccf62](https://github.com/clavia-labs/tardigrade/commit/caccf6278349731efa9ecc42d3f6c02676b11ab2))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139)) ([1964226](https://github.com/clavia-labs/tardigrade/commit/196422653959b51fdc6a9ade264beb90959175ed))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22)) ([c83e552](https://github.com/clavia-labs/tardigrade/commit/c83e5522ae0cd11f3edc9ece8d95e54cfef4d9a6))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24)) ([0c0f9d6](https://github.com/clavia-labs/tardigrade/commit/0c0f9d6b7992f5b53dffed7940539f40fb8aa8c2))

## [0.4.0-rc](https://github.com/clavia-labs/tardigrade/compare/v0.3.0...v0.4.0-rc) (2026-08-21)


### Features

* compose actors from components ([#185](https://github.com/clavia-labs/tardigrade/issues/185)) ([221ad35](https://github.com/clavia-labs/tardigrade/commit/221ad353038a5e476ec501a9391e6f2a00fb3832))

## [0.3.0](https://github.com/clavia-labs/tardigrade/compare/v0.3.0-rc...v0.3.0) (2026-08-21)


### ⚠ BREAKING CHANGES

* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139))
* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13))

### Features

* **actors:** build and push ([#149](https://github.com/clavia-labs/tardigrade/issues/149)) ([a48321b](https://github.com/clavia-labs/tardigrade/commit/a48321bff18dce045dbfd47c5e4674d0198852f7))
* add code-first agent harness framework ([#1](https://github.com/clavia-labs/tardigrade/issues/1)) ([024cfba](https://github.com/clavia-labs/tardigrade/commit/024cfbabccec5c802666de2665e1e5425fd064d1))
* adopt Effect v4 primitives for schemas, retries, and secrets ([#11](https://github.com/clavia-labs/tardigrade/issues/11)) ([daefba0](https://github.com/clavia-labs/tardigrade/commit/daefba024b9fc02edc9b8c2eb6a5919f957a4c23))
* **agent:** capability assembly ([#72](https://github.com/clavia-labs/tardigrade/issues/72)) ([1c708d2](https://github.com/clavia-labs/tardigrade/commit/1c708d2ad634dc479673f8140a6f8b10c54ddd50))
* **agent:** export the actor ([#34](https://github.com/clavia-labs/tardigrade/issues/34)) ([7a585fa](https://github.com/clavia-labs/tardigrade/commit/7a585fa8507fc739f21d7125ac5582f8c6b77bbb))
* **agent:** harden inference recovery ([#108](https://github.com/clavia-labs/tardigrade/issues/108)) ([8378aea](https://github.com/clavia-labs/tardigrade/commit/8378aead901c49055dfb77eca4be3b81c55cc028))
* **agent:** name it createRlmAgent ([#30](https://github.com/clavia-labs/tardigrade/issues/30)) ([b114023](https://github.com/clavia-labs/tardigrade/commit/b114023a1da2e88f87e016054e5efbac6a407f4b))
* **agent:** pluggable tool surface ([#50](https://github.com/clavia-labs/tardigrade/issues/50)) ([b3127c4](https://github.com/clavia-labs/tardigrade/commit/b3127c4ef39be4efe7313d550be85d38cd8910fb))
* **agent:** record cost provenance ([#61](https://github.com/clavia-labs/tardigrade/issues/61)) ([f18483b](https://github.com/clavia-labs/tardigrade/commit/f18483b0fb1f6e70cbd5702d9a57de70e9a3b63b))
* **agent:** root export for rlm ([#33](https://github.com/clavia-labs/tardigrade/issues/33)) ([115edb6](https://github.com/clavia-labs/tardigrade/commit/115edb6b8c4c3794e2b5df512c7ca8de4948d88e))
* **agent:** system as projection ([#85](https://github.com/clavia-labs/tardigrade/issues/85)) ([7917b0d](https://github.com/clavia-labs/tardigrade/commit/7917b0dd2f4239cdafbfbc03c9dc117a6eba5cba))
* **agent:** workspace package ([#94](https://github.com/clavia-labs/tardigrade/issues/94)) ([2003834](https://github.com/clavia-labs/tardigrade/commit/2003834146ea62c3e5e11c8b235bef53d0616775))
* **bun:** durable workspace binding ([#93](https://github.com/clavia-labs/tardigrade/issues/93)) ([f635446](https://github.com/clavia-labs/tardigrade/commit/f635446cf2a4f89a46f452761f3aa9a1fa895b6b))
* **bun:** file telemetry layer ([#63](https://github.com/clavia-labs/tardigrade/issues/63)) ([2b73016](https://github.com/clavia-labs/tardigrade/commit/2b730163ce7e237543a0ec7367e6bd37ac9fd22d))
* **bun:** otlp convenience layer ([#58](https://github.com/clavia-labs/tardigrade/issues/58)) ([5ce827d](https://github.com/clavia-labs/tardigrade/commit/5ce827dc5f31f54b996f97df069ebd772f27cf94))
* **bun:** workspace sql binding ([#97](https://github.com/clavia-labs/tardigrade/issues/97)) ([ef1cf7b](https://github.com/clavia-labs/tardigrade/commit/ef1cf7b8f870650e51ffc837128127cded5ed6cf))
* **cli:** dev asks for a model ([#143](https://github.com/clavia-labs/tardigrade/issues/143)) ([3102f61](https://github.com/clavia-labs/tardigrade/commit/3102f61add932a1b746f7eecfa590aae0adfb0f9))
* **client:** derive the sdk from the api ([#135](https://github.com/clavia-labs/tardigrade/issues/135)) ([193c839](https://github.com/clavia-labs/tardigrade/commit/193c839398861af04d3036ee569027b1c29c95b7))
* **cli:** finish local quickstart ([#148](https://github.com/clavia-labs/tardigrade/issues/148)) ([f8d3c4b](https://github.com/clavia-labs/tardigrade/commit/f8d3c4b34521979e04acaa80bbff533968074382))
* **cli:** list available actors ([#150](https://github.com/clavia-labs/tardigrade/issues/150)) ([93dc099](https://github.com/clavia-labs/tardigrade/commit/93dc0991a8ab8c9d12cd9017fdc53f2204516253))
* **cli:** setup and a reaching actor ([#142](https://github.com/clavia-labs/tardigrade/issues/142)) ([5a660f2](https://github.com/clavia-labs/tardigrade/commit/5a660f21d7a775abf6466083b40bc7bb903dda88))
* **cli:** tdg command ([#136](https://github.com/clavia-labs/tardigrade/issues/136)) ([1e3e8c1](https://github.com/clavia-labs/tardigrade/commit/1e3e8c1ee4f3717ca090a2150d6d6cc20650a2ff))
* close the type holes the audit found and reject any ([#10](https://github.com/clavia-labs/tardigrade/issues/10)) ([a3d887e](https://github.com/clavia-labs/tardigrade/commit/a3d887ec0c94d3c4b170477c34f16a73e2a3d875))
* **code:** default seam services ([#64](https://github.com/clavia-labs/tardigrade/issues/64)) ([0d48c70](https://github.com/clavia-labs/tardigrade/commit/0d48c70c8498013d5478ec6dd4001ac6f565a28a))
* **codemode:** optional code mode package and a prose gate ([#6](https://github.com/clavia-labs/tardigrade/issues/6)) ([190be2c](https://github.com/clavia-labs/tardigrade/commit/190be2cb1bf2b849e441971e802416b18e0d40ab))
* **code:** packages flow as values ([#119](https://github.com/clavia-labs/tardigrade/issues/119)) ([eaf07be](https://github.com/clavia-labs/tardigrade/commit/eaf07becb6002cbd531521c7fab98a257ea1ed27))
* **code:** sql runner doc ([#98](https://github.com/clavia-labs/tardigrade/issues/98)) ([17044e5](https://github.com/clavia-labs/tardigrade/commit/17044e57944a36fa7284ed899cc101cbbf721ec3))
* **code:** type package requirements ([#117](https://github.com/clavia-labs/tardigrade/issues/117)) ([1386b55](https://github.com/clavia-labs/tardigrade/commit/1386b553ef9216d45197e8ecb7f12997b7e27f9e))
* **core:** check machine state names at both tiers ([#8](https://github.com/clavia-labs/tardigrade/issues/8)) ([d397467](https://github.com/clavia-labs/tardigrade/commit/d397467445c8f3d5747c114edcb5babfa88d30cc))
* **core:** driver give-up guard spec ([#122](https://github.com/clavia-labs/tardigrade/issues/122)) ([7a354f0](https://github.com/clavia-labs/tardigrade/commit/7a354f0656ea40400d4074a8f7aef8cb3bd3a7e5))
* **core:** facets observe service ([#121](https://github.com/clavia-labs/tardigrade/issues/121)) ([ab1ac93](https://github.com/clavia-labs/tardigrade/commit/ab1ac9317437d133e3894dbe1e55d8f21d9718d6))
* **evolve:** add GEPA harness orchestrator ([#2](https://github.com/clavia-labs/tardigrade/issues/2)) ([609f0fa](https://github.com/clavia-labs/tardigrade/commit/609f0fac361b5ffa5aee2adb2f3d299ed07b2b17))
* **evolve:** make GEPA mutate by model reflection ([#12](https://github.com/clavia-labs/tardigrade/issues/12)) ([0c2b6f0](https://github.com/clavia-labs/tardigrade/commit/0c2b6f0d87157205b37bcedb3f79a72c432b9107))
* **evolve:** track optimization cost ([#4](https://github.com/clavia-labs/tardigrade/issues/4)) ([8f9a11a](https://github.com/clavia-labs/tardigrade/commit/8f9a11ac19532666bafecb4b18296b3e689816de))
* **harness:** let a caller state the model's output ceiling ([#15](https://github.com/clavia-labs/tardigrade/issues/15)) ([55b0404](https://github.com/clavia-labs/tardigrade/commit/55b0404a57ba63fa7fb1c1bce915e2126ea0c5aa))
* **harness:** subagent delegation with session host and derived cost trees ([#5](https://github.com/clavia-labs/tardigrade/issues/5)) ([db97218](https://github.com/clavia-labs/tardigrade/commit/db97218f1b1c1c0573f606a0c70b2a8e05e29e08))
* journal model backoff so a restart can wait out a queue ([#19](https://github.com/clavia-labs/tardigrade/issues/19)) ([868f107](https://github.com/clavia-labs/tardigrade/commit/868f1072c593dd8bb77c6f5697704b759a812143))
* **model:** declared output limits ([#41](https://github.com/clavia-labs/tardigrade/issues/41)) ([4a22ab3](https://github.com/clavia-labs/tardigrade/commit/4a22ab3a7448d093a0e22ef0bde17b8cbe1d0f72))
* **model:** honor retry-after ([#38](https://github.com/clavia-labs/tardigrade/issues/38)) ([0c3ef9f](https://github.com/clavia-labs/tardigrade/commit/0c3ef9f5599b5075a150522d58057b500607c365))
* **model:** tunable stream bounds ([#54](https://github.com/clavia-labs/tardigrade/issues/54)) ([b3ef1e0](https://github.com/clavia-labs/tardigrade/commit/b3ef1e0d62c93f465063f4489f432ef03e7ee133))
* **model:** wire-reported cost provenance ([#67](https://github.com/clavia-labs/tardigrade/issues/67)) ([8d86873](https://github.com/clavia-labs/tardigrade/commit/8d86873f73141549e6ad3877de7b997f5e357a51))
* publish as tardie ([#147](https://github.com/clavia-labs/tardigrade/issues/147)) ([b020b2c](https://github.com/clavia-labs/tardigrade/commit/b020b2c8a3e1100606836a4eac89731211ed08f3))
* publish to npm ([#80](https://github.com/clavia-labs/tardigrade/issues/80)) ([73386a8](https://github.com/clavia-labs/tardigrade/commit/73386a862ef7f69135b977f08c7e8fc1ed0689e7))
* reserve model spend and project per-request options ([#21](https://github.com/clavia-labs/tardigrade/issues/21)) ([60dd9e6](https://github.com/clavia-labs/tardigrade/commit/60dd9e6d111c04797077c92627650b8d5abe1b92))
* **server:** self host api ([#129](https://github.com/clavia-labs/tardigrade/issues/129)) ([c8189ca](https://github.com/clavia-labs/tardigrade/commit/c8189ca48b4c695bb470fa071cc97ee12ada5edd))
* span pass and tracer seam ([#52](https://github.com/clavia-labs/tardigrade/issues/52)) ([b99334d](https://github.com/clavia-labs/tardigrade/commit/b99334db4cfb071dd6206003f394483867cc7121))
* unify npm package ([#100](https://github.com/clavia-labs/tardigrade/issues/100)) ([e0bfa37](https://github.com/clavia-labs/tardigrade/commit/e0bfa37d4415a2fe6e83e0d46291995e4d5becc3))
* **voyager:** refine actor navigation ([#151](https://github.com/clavia-labs/tardigrade/issues/151)) ([81302f3](https://github.com/clavia-labs/tardigrade/commit/81302f387e886c7147901ca9481895a7dc230f13))
* **voyager:** render native API ([#153](https://github.com/clavia-labs/tardigrade/issues/153)) ([a92cd3b](https://github.com/clavia-labs/tardigrade/commit/a92cd3b4c7b1d112c9095ad8a718845da47a600b))
* **voyager:** trajectory explorer ui ([#133](https://github.com/clavia-labs/tardigrade/issues/133)) ([226514a](https://github.com/clavia-labs/tardigrade/commit/226514aa5f9760f49953929e4868fbbaecbaf38b))
* **voyager:** window brush and chrome ([#134](https://github.com/clavia-labs/tardigrade/issues/134)) ([657c112](https://github.com/clavia-labs/tardigrade/commit/657c112497eccc402e1f7a63ff50583c795a664a))


### Bug Fixes

* **agent:** compact inside a turn ([#49](https://github.com/clavia-labs/tardigrade/issues/49)) ([34e5fb6](https://github.com/clavia-labs/tardigrade/commit/34e5fb6babf34f5fc9395d2b1c997d7269649487))
* carry provider reasoning state across turns ([#17](https://github.com/clavia-labs/tardigrade/issues/17)) ([cf9c7b6](https://github.com/clavia-labs/tardigrade/commit/cf9c7b6e28df0304c76f93a4cb871e639517b5f3))
* **cli:** prepare npm release ([#155](https://github.com/clavia-labs/tardigrade/issues/155)) ([4f54bbd](https://github.com/clavia-labs/tardigrade/commit/4f54bbd8cda722ecb0c3d447ac06a33039e5d119))
* continue truncated answers and compact before a request that will not fit ([#23](https://github.com/clavia-labs/tardigrade/issues/23)) ([e72f947](https://github.com/clavia-labs/tardigrade/commit/e72f9476841389747abc62b87cb13fe9aa55f0fe))
* **examples:** codeModeFor options form ([#130](https://github.com/clavia-labs/tardigrade/issues/130)) ([277ec40](https://github.com/clavia-labs/tardigrade/commit/277ec40ab0be0c5c5cbf901fdba65d88944d8c87))
* handle published dry runs ([#104](https://github.com/clavia-labs/tardigrade/issues/104)) ([2da1dae](https://github.com/clavia-labs/tardigrade/commit/2da1dae40afd4ba16dd25c4d237367cf85de4a99))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14)) ([73197ba](https://github.com/clavia-labs/tardigrade/commit/73197ba9c17a5368c72a779fdea9ed4a2f2702e2))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13)) ([b5d3c11](https://github.com/clavia-labs/tardigrade/commit/b5d3c11e6b5f4747a05b356791d81ac2916196f4))
* honour routes on the OpenAI-compatible gateway path ([#20](https://github.com/clavia-labs/tardigrade/issues/20)) ([678bba4](https://github.com/clavia-labs/tardigrade/commit/678bba4f01cee14ba67a2b913a6ca32075784cb0))
* **host:** type thread layers ([#57](https://github.com/clavia-labs/tardigrade/issues/57)) ([f615244](https://github.com/clavia-labs/tardigrade/commit/f61524401218f878786744a65ba7666c026fbbab))
* install stable package ([#157](https://github.com/clavia-labs/tardigrade/issues/157)) ([ad13106](https://github.com/clavia-labs/tardigrade/commit/ad1310604dafca7de6e9bd3cd4503fca2eb85029))
* **model:** key per ceiling rung ([#42](https://github.com/clavia-labs/tardigrade/issues/42)) ([5567ef7](https://github.com/clavia-labs/tardigrade/commit/5567ef7e5fa4dbd0d3df39d3b3e9bc48940e0b87))
* **model:** truncation fails loudly ([#39](https://github.com/clavia-labs/tardigrade/issues/39)) ([6d664c5](https://github.com/clavia-labs/tardigrade/commit/6d664c5bb78d7ea54a7bd9d3a25029c21dfc9cbf))
* read limits from the model, and fail where a guess would have been quiet ([#18](https://github.com/clavia-labs/tardigrade/issues/18)) ([8bb0941](https://github.com/clavia-labs/tardigrade/commit/8bb09416dafb1b72830749630d9ef7ba863ab9fd))
* track unified release scope ([#105](https://github.com/clavia-labs/tardigrade/issues/105)) ([b6fbdc3](https://github.com/clavia-labs/tardigrade/commit/b6fbdc343ad2aeb9cc17419915540e92bec6a04d))
* **voyager:** refine actor navigation ([#152](https://github.com/clavia-labs/tardigrade/issues/152)) ([ebb1e4d](https://github.com/clavia-labs/tardigrade/commit/ebb1e4d6975baebbf2ea4a1001cdcf8e5d993d27))
* **voyager:** refine API presentation ([#154](https://github.com/clavia-labs/tardigrade/issues/154)) ([0dcd42e](https://github.com/clavia-labs/tardigrade/commit/0dcd42ea7165b82b66167985c2d4bc93bb0e38cd))


### Code Refactoring

* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127)) ([210c170](https://github.com/clavia-labs/tardigrade/commit/210c17019d9543d3037a3f7b92d10122e56ef3e0))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125)) ([7d1dd73](https://github.com/clavia-labs/tardigrade/commit/7d1dd7319c9f2dc057252245b6fe14ca85072fb6))
* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141)) ([caccf62](https://github.com/clavia-labs/tardigrade/commit/caccf6278349731efa9ecc42d3f6c02676b11ab2))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139)) ([1964226](https://github.com/clavia-labs/tardigrade/commit/196422653959b51fdc6a9ade264beb90959175ed))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22)) ([c83e552](https://github.com/clavia-labs/tardigrade/commit/c83e5522ae0cd11f3edc9ece8d95e54cfef4d9a6))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24)) ([0c0f9d6](https://github.com/clavia-labs/tardigrade/commit/0c0f9d6b7992f5b53dffed7940539f40fb8aa8c2))

## [0.3.0-rc](https://github.com/clavia-labs/tardigrade/compare/v0.2.1...v0.3.0-rc) (2026-08-21)


### Features

* **voyager:** show agent prompt ([#181](https://github.com/clavia-labs/tardigrade/issues/181)) ([5ab813b](https://github.com/clavia-labs/tardigrade/commit/5ab813bcdfa268e9ddbc70544c50e64b239bf1b7))

## [0.2.1](https://github.com/clavia-labs/tardigrade/compare/v0.2.0...v0.2.1) (2026-08-21)


### ⚠ BREAKING CHANGES

* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139))
* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13))

### Features

* **actors:** build and push ([#149](https://github.com/clavia-labs/tardigrade/issues/149)) ([a48321b](https://github.com/clavia-labs/tardigrade/commit/a48321bff18dce045dbfd47c5e4674d0198852f7))
* add code-first agent harness framework ([#1](https://github.com/clavia-labs/tardigrade/issues/1)) ([024cfba](https://github.com/clavia-labs/tardigrade/commit/024cfbabccec5c802666de2665e1e5425fd064d1))
* adopt Effect v4 primitives for schemas, retries, and secrets ([#11](https://github.com/clavia-labs/tardigrade/issues/11)) ([daefba0](https://github.com/clavia-labs/tardigrade/commit/daefba024b9fc02edc9b8c2eb6a5919f957a4c23))
* **agent:** capability assembly ([#72](https://github.com/clavia-labs/tardigrade/issues/72)) ([1c708d2](https://github.com/clavia-labs/tardigrade/commit/1c708d2ad634dc479673f8140a6f8b10c54ddd50))
* **agent:** export the actor ([#34](https://github.com/clavia-labs/tardigrade/issues/34)) ([7a585fa](https://github.com/clavia-labs/tardigrade/commit/7a585fa8507fc739f21d7125ac5582f8c6b77bbb))
* **agent:** harden inference recovery ([#108](https://github.com/clavia-labs/tardigrade/issues/108)) ([8378aea](https://github.com/clavia-labs/tardigrade/commit/8378aead901c49055dfb77eca4be3b81c55cc028))
* **agent:** name it createRlmAgent ([#30](https://github.com/clavia-labs/tardigrade/issues/30)) ([b114023](https://github.com/clavia-labs/tardigrade/commit/b114023a1da2e88f87e016054e5efbac6a407f4b))
* **agent:** pluggable tool surface ([#50](https://github.com/clavia-labs/tardigrade/issues/50)) ([b3127c4](https://github.com/clavia-labs/tardigrade/commit/b3127c4ef39be4efe7313d550be85d38cd8910fb))
* **agent:** record cost provenance ([#61](https://github.com/clavia-labs/tardigrade/issues/61)) ([f18483b](https://github.com/clavia-labs/tardigrade/commit/f18483b0fb1f6e70cbd5702d9a57de70e9a3b63b))
* **agent:** root export for rlm ([#33](https://github.com/clavia-labs/tardigrade/issues/33)) ([115edb6](https://github.com/clavia-labs/tardigrade/commit/115edb6b8c4c3794e2b5df512c7ca8de4948d88e))
* **agent:** system as projection ([#85](https://github.com/clavia-labs/tardigrade/issues/85)) ([7917b0d](https://github.com/clavia-labs/tardigrade/commit/7917b0dd2f4239cdafbfbc03c9dc117a6eba5cba))
* **agent:** workspace package ([#94](https://github.com/clavia-labs/tardigrade/issues/94)) ([2003834](https://github.com/clavia-labs/tardigrade/commit/2003834146ea62c3e5e11c8b235bef53d0616775))
* **bun:** durable workspace binding ([#93](https://github.com/clavia-labs/tardigrade/issues/93)) ([f635446](https://github.com/clavia-labs/tardigrade/commit/f635446cf2a4f89a46f452761f3aa9a1fa895b6b))
* **bun:** file telemetry layer ([#63](https://github.com/clavia-labs/tardigrade/issues/63)) ([2b73016](https://github.com/clavia-labs/tardigrade/commit/2b730163ce7e237543a0ec7367e6bd37ac9fd22d))
* **bun:** otlp convenience layer ([#58](https://github.com/clavia-labs/tardigrade/issues/58)) ([5ce827d](https://github.com/clavia-labs/tardigrade/commit/5ce827dc5f31f54b996f97df069ebd772f27cf94))
* **bun:** workspace sql binding ([#97](https://github.com/clavia-labs/tardigrade/issues/97)) ([ef1cf7b](https://github.com/clavia-labs/tardigrade/commit/ef1cf7b8f870650e51ffc837128127cded5ed6cf))
* **cli:** dev asks for a model ([#143](https://github.com/clavia-labs/tardigrade/issues/143)) ([3102f61](https://github.com/clavia-labs/tardigrade/commit/3102f61add932a1b746f7eecfa590aae0adfb0f9))
* **client:** derive the sdk from the api ([#135](https://github.com/clavia-labs/tardigrade/issues/135)) ([193c839](https://github.com/clavia-labs/tardigrade/commit/193c839398861af04d3036ee569027b1c29c95b7))
* **cli:** finish local quickstart ([#148](https://github.com/clavia-labs/tardigrade/issues/148)) ([f8d3c4b](https://github.com/clavia-labs/tardigrade/commit/f8d3c4b34521979e04acaa80bbff533968074382))
* **cli:** list available actors ([#150](https://github.com/clavia-labs/tardigrade/issues/150)) ([93dc099](https://github.com/clavia-labs/tardigrade/commit/93dc0991a8ab8c9d12cd9017fdc53f2204516253))
* **cli:** setup and a reaching actor ([#142](https://github.com/clavia-labs/tardigrade/issues/142)) ([5a660f2](https://github.com/clavia-labs/tardigrade/commit/5a660f21d7a775abf6466083b40bc7bb903dda88))
* **cli:** tdg command ([#136](https://github.com/clavia-labs/tardigrade/issues/136)) ([1e3e8c1](https://github.com/clavia-labs/tardigrade/commit/1e3e8c1ee4f3717ca090a2150d6d6cc20650a2ff))
* close the type holes the audit found and reject any ([#10](https://github.com/clavia-labs/tardigrade/issues/10)) ([a3d887e](https://github.com/clavia-labs/tardigrade/commit/a3d887ec0c94d3c4b170477c34f16a73e2a3d875))
* **code:** default seam services ([#64](https://github.com/clavia-labs/tardigrade/issues/64)) ([0d48c70](https://github.com/clavia-labs/tardigrade/commit/0d48c70c8498013d5478ec6dd4001ac6f565a28a))
* **codemode:** optional code mode package and a prose gate ([#6](https://github.com/clavia-labs/tardigrade/issues/6)) ([190be2c](https://github.com/clavia-labs/tardigrade/commit/190be2cb1bf2b849e441971e802416b18e0d40ab))
* **code:** packages flow as values ([#119](https://github.com/clavia-labs/tardigrade/issues/119)) ([eaf07be](https://github.com/clavia-labs/tardigrade/commit/eaf07becb6002cbd531521c7fab98a257ea1ed27))
* **code:** sql runner doc ([#98](https://github.com/clavia-labs/tardigrade/issues/98)) ([17044e5](https://github.com/clavia-labs/tardigrade/commit/17044e57944a36fa7284ed899cc101cbbf721ec3))
* **code:** type package requirements ([#117](https://github.com/clavia-labs/tardigrade/issues/117)) ([1386b55](https://github.com/clavia-labs/tardigrade/commit/1386b553ef9216d45197e8ecb7f12997b7e27f9e))
* **core:** check machine state names at both tiers ([#8](https://github.com/clavia-labs/tardigrade/issues/8)) ([d397467](https://github.com/clavia-labs/tardigrade/commit/d397467445c8f3d5747c114edcb5babfa88d30cc))
* **core:** driver give-up guard spec ([#122](https://github.com/clavia-labs/tardigrade/issues/122)) ([7a354f0](https://github.com/clavia-labs/tardigrade/commit/7a354f0656ea40400d4074a8f7aef8cb3bd3a7e5))
* **core:** facets observe service ([#121](https://github.com/clavia-labs/tardigrade/issues/121)) ([ab1ac93](https://github.com/clavia-labs/tardigrade/commit/ab1ac9317437d133e3894dbe1e55d8f21d9718d6))
* **evolve:** add GEPA harness orchestrator ([#2](https://github.com/clavia-labs/tardigrade/issues/2)) ([609f0fa](https://github.com/clavia-labs/tardigrade/commit/609f0fac361b5ffa5aee2adb2f3d299ed07b2b17))
* **evolve:** make GEPA mutate by model reflection ([#12](https://github.com/clavia-labs/tardigrade/issues/12)) ([0c2b6f0](https://github.com/clavia-labs/tardigrade/commit/0c2b6f0d87157205b37bcedb3f79a72c432b9107))
* **evolve:** track optimization cost ([#4](https://github.com/clavia-labs/tardigrade/issues/4)) ([8f9a11a](https://github.com/clavia-labs/tardigrade/commit/8f9a11ac19532666bafecb4b18296b3e689816de))
* **harness:** let a caller state the model's output ceiling ([#15](https://github.com/clavia-labs/tardigrade/issues/15)) ([55b0404](https://github.com/clavia-labs/tardigrade/commit/55b0404a57ba63fa7fb1c1bce915e2126ea0c5aa))
* **harness:** subagent delegation with session host and derived cost trees ([#5](https://github.com/clavia-labs/tardigrade/issues/5)) ([db97218](https://github.com/clavia-labs/tardigrade/commit/db97218f1b1c1c0573f606a0c70b2a8e05e29e08))
* journal model backoff so a restart can wait out a queue ([#19](https://github.com/clavia-labs/tardigrade/issues/19)) ([868f107](https://github.com/clavia-labs/tardigrade/commit/868f1072c593dd8bb77c6f5697704b759a812143))
* **model:** declared output limits ([#41](https://github.com/clavia-labs/tardigrade/issues/41)) ([4a22ab3](https://github.com/clavia-labs/tardigrade/commit/4a22ab3a7448d093a0e22ef0bde17b8cbe1d0f72))
* **model:** honor retry-after ([#38](https://github.com/clavia-labs/tardigrade/issues/38)) ([0c3ef9f](https://github.com/clavia-labs/tardigrade/commit/0c3ef9f5599b5075a150522d58057b500607c365))
* **model:** tunable stream bounds ([#54](https://github.com/clavia-labs/tardigrade/issues/54)) ([b3ef1e0](https://github.com/clavia-labs/tardigrade/commit/b3ef1e0d62c93f465063f4489f432ef03e7ee133))
* **model:** wire-reported cost provenance ([#67](https://github.com/clavia-labs/tardigrade/issues/67)) ([8d86873](https://github.com/clavia-labs/tardigrade/commit/8d86873f73141549e6ad3877de7b997f5e357a51))
* publish as tardie ([#147](https://github.com/clavia-labs/tardigrade/issues/147)) ([b020b2c](https://github.com/clavia-labs/tardigrade/commit/b020b2c8a3e1100606836a4eac89731211ed08f3))
* publish to npm ([#80](https://github.com/clavia-labs/tardigrade/issues/80)) ([73386a8](https://github.com/clavia-labs/tardigrade/commit/73386a862ef7f69135b977f08c7e8fc1ed0689e7))
* reserve model spend and project per-request options ([#21](https://github.com/clavia-labs/tardigrade/issues/21)) ([60dd9e6](https://github.com/clavia-labs/tardigrade/commit/60dd9e6d111c04797077c92627650b8d5abe1b92))
* **server:** self host api ([#129](https://github.com/clavia-labs/tardigrade/issues/129)) ([c8189ca](https://github.com/clavia-labs/tardigrade/commit/c8189ca48b4c695bb470fa071cc97ee12ada5edd))
* span pass and tracer seam ([#52](https://github.com/clavia-labs/tardigrade/issues/52)) ([b99334d](https://github.com/clavia-labs/tardigrade/commit/b99334db4cfb071dd6206003f394483867cc7121))
* unify npm package ([#100](https://github.com/clavia-labs/tardigrade/issues/100)) ([e0bfa37](https://github.com/clavia-labs/tardigrade/commit/e0bfa37d4415a2fe6e83e0d46291995e4d5becc3))
* **voyager:** refine actor navigation ([#151](https://github.com/clavia-labs/tardigrade/issues/151)) ([81302f3](https://github.com/clavia-labs/tardigrade/commit/81302f387e886c7147901ca9481895a7dc230f13))
* **voyager:** render native API ([#153](https://github.com/clavia-labs/tardigrade/issues/153)) ([a92cd3b](https://github.com/clavia-labs/tardigrade/commit/a92cd3b4c7b1d112c9095ad8a718845da47a600b))
* **voyager:** trajectory explorer ui ([#133](https://github.com/clavia-labs/tardigrade/issues/133)) ([226514a](https://github.com/clavia-labs/tardigrade/commit/226514aa5f9760f49953929e4868fbbaecbaf38b))
* **voyager:** window brush and chrome ([#134](https://github.com/clavia-labs/tardigrade/issues/134)) ([657c112](https://github.com/clavia-labs/tardigrade/commit/657c112497eccc402e1f7a63ff50583c795a664a))


### Bug Fixes

* **agent:** compact inside a turn ([#49](https://github.com/clavia-labs/tardigrade/issues/49)) ([34e5fb6](https://github.com/clavia-labs/tardigrade/commit/34e5fb6babf34f5fc9395d2b1c997d7269649487))
* carry provider reasoning state across turns ([#17](https://github.com/clavia-labs/tardigrade/issues/17)) ([cf9c7b6](https://github.com/clavia-labs/tardigrade/commit/cf9c7b6e28df0304c76f93a4cb871e639517b5f3))
* **cli:** prepare npm release ([#155](https://github.com/clavia-labs/tardigrade/issues/155)) ([4f54bbd](https://github.com/clavia-labs/tardigrade/commit/4f54bbd8cda722ecb0c3d447ac06a33039e5d119))
* continue truncated answers and compact before a request that will not fit ([#23](https://github.com/clavia-labs/tardigrade/issues/23)) ([e72f947](https://github.com/clavia-labs/tardigrade/commit/e72f9476841389747abc62b87cb13fe9aa55f0fe))
* **examples:** codeModeFor options form ([#130](https://github.com/clavia-labs/tardigrade/issues/130)) ([277ec40](https://github.com/clavia-labs/tardigrade/commit/277ec40ab0be0c5c5cbf901fdba65d88944d8c87))
* handle published dry runs ([#104](https://github.com/clavia-labs/tardigrade/issues/104)) ([2da1dae](https://github.com/clavia-labs/tardigrade/commit/2da1dae40afd4ba16dd25c4d237367cf85de4a99))
* **harness:** cancel a timed-out request and separate a broken proposer from a declined one ([#14](https://github.com/clavia-labs/tardigrade/issues/14)) ([73197ba](https://github.com/clavia-labs/tardigrade/commit/73197ba9c17a5368c72a779fdea9ed4a2f2702e2))
* **harness:** stop truncating what nobody asked to truncate ([#13](https://github.com/clavia-labs/tardigrade/issues/13)) ([b5d3c11](https://github.com/clavia-labs/tardigrade/commit/b5d3c11e6b5f4747a05b356791d81ac2916196f4))
* honour routes on the OpenAI-compatible gateway path ([#20](https://github.com/clavia-labs/tardigrade/issues/20)) ([678bba4](https://github.com/clavia-labs/tardigrade/commit/678bba4f01cee14ba67a2b913a6ca32075784cb0))
* **host:** type thread layers ([#57](https://github.com/clavia-labs/tardigrade/issues/57)) ([f615244](https://github.com/clavia-labs/tardigrade/commit/f61524401218f878786744a65ba7666c026fbbab))
* install stable package ([#157](https://github.com/clavia-labs/tardigrade/issues/157)) ([ad13106](https://github.com/clavia-labs/tardigrade/commit/ad1310604dafca7de6e9bd3cd4503fca2eb85029))
* **model:** key per ceiling rung ([#42](https://github.com/clavia-labs/tardigrade/issues/42)) ([5567ef7](https://github.com/clavia-labs/tardigrade/commit/5567ef7e5fa4dbd0d3df39d3b3e9bc48940e0b87))
* **model:** truncation fails loudly ([#39](https://github.com/clavia-labs/tardigrade/issues/39)) ([6d664c5](https://github.com/clavia-labs/tardigrade/commit/6d664c5bb78d7ea54a7bd9d3a25029c21dfc9cbf))
* read limits from the model, and fail where a guess would have been quiet ([#18](https://github.com/clavia-labs/tardigrade/issues/18)) ([8bb0941](https://github.com/clavia-labs/tardigrade/commit/8bb09416dafb1b72830749630d9ef7ba863ab9fd))
* track unified release scope ([#105](https://github.com/clavia-labs/tardigrade/issues/105)) ([b6fbdc3](https://github.com/clavia-labs/tardigrade/commit/b6fbdc343ad2aeb9cc17419915540e92bec6a04d))
* **voyager:** refine actor navigation ([#152](https://github.com/clavia-labs/tardigrade/issues/152)) ([ebb1e4d](https://github.com/clavia-labs/tardigrade/commit/ebb1e4d6975baebbf2ea4a1001cdcf8e5d993d27))
* **voyager:** refine API presentation ([#154](https://github.com/clavia-labs/tardigrade/issues/154)) ([0dcd42e](https://github.com/clavia-labs/tardigrade/commit/0dcd42ea7165b82b66167985c2d4bc93bb0e38cd))


### Code Refactoring

* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127)) ([210c170](https://github.com/clavia-labs/tardigrade/commit/210c17019d9543d3037a3f7b92d10122e56ef3e0))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125)) ([7d1dd73](https://github.com/clavia-labs/tardigrade/commit/7d1dd7319c9f2dc057252245b6fe14ca85072fb6))
* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141)) ([caccf62](https://github.com/clavia-labs/tardigrade/commit/caccf6278349731efa9ecc42d3f6c02676b11ab2))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139)) ([1964226](https://github.com/clavia-labs/tardigrade/commit/196422653959b51fdc6a9ade264beb90959175ed))
* drive every model through the AI SDK, and settle each attempt once ([#22](https://github.com/clavia-labs/tardigrade/issues/22)) ([c83e552](https://github.com/clavia-labs/tardigrade/commit/c83e5522ae0cd11f3edc9ece8d95e54cfef4d9a6))
* v6 core with platform bindings ([#24](https://github.com/clavia-labs/tardigrade/issues/24)) ([0c0f9d6](https://github.com/clavia-labs/tardigrade/commit/0c0f9d6b7992f5b53dffed7940539f40fb8aa8c2))

## [0.2.0-rc.1](https://github.com/clavia-labs/tardigrade/compare/v0.2.0-rc...v0.2.0-rc.1) (2026-08-21)


### Bug Fixes

* **dev:** refresh pushed actors ([#176](https://github.com/clavia-labs/tardigrade/issues/176)) ([7dde017](https://github.com/clavia-labs/tardigrade/commit/7dde017cb155b94f914903d559f93c43de23b274))

## [0.2.0-rc](https://github.com/clavia-labs/tardigrade/compare/v0.1.0...v0.2.0-rc) (2026-08-21)


### Features

* **cli:** add actor template ([#160](https://github.com/clavia-labs/tardigrade/issues/160)) ([22740f4](https://github.com/clavia-labs/tardigrade/commit/22740f41eabcac396cca9e885d77d6830ade2d2f))
* **cli:** add init command ([#162](https://github.com/clavia-labs/tardigrade/issues/162)) ([b191d22](https://github.com/clavia-labs/tardigrade/commit/b191d22a00794c1f2d6797bc5f4642633c645a5e))
* **cli:** guide actor onboarding ([#166](https://github.com/clavia-labs/tardigrade/issues/166)) ([5be3082](https://github.com/clavia-labs/tardigrade/commit/5be3082b9860e3380d2ce816a37ba1d06ba2b0c9))
* **voyager:** add event inspector ([#165](https://github.com/clavia-labs/tardigrade/issues/165)) ([fc24fda](https://github.com/clavia-labs/tardigrade/commit/fc24fda848a49844975700bbf14a13b90ebc2cd4))
* **voyager:** show actor digest ([#164](https://github.com/clavia-labs/tardigrade/issues/164)) ([80f5f70](https://github.com/clavia-labs/tardigrade/commit/80f5f70deb81708198e7b8bd08a8d8cd2af65fbb))

## [0.1.0](https://github.com/clavia-labs/tardigrade/compare/v0.1.0-rc.1...v0.1.0) (2026-08-21)


### Bug Fixes

* install stable package ([#157](https://github.com/clavia-labs/tardigrade/issues/157)) ([ad13106](https://github.com/clavia-labs/tardigrade/commit/ad1310604dafca7de6e9bd3cd4503fca2eb85029))

## [0.1.0-rc.1](https://github.com/clavia-labs/tardigrade/compare/v0.1.0-rc...v0.1.0-rc.1) (2026-08-20)


### ⚠ BREAKING CHANGES

* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139))
* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125))

### Features

* **actors:** build and push ([#149](https://github.com/clavia-labs/tardigrade/issues/149)) ([a48321b](https://github.com/clavia-labs/tardigrade/commit/a48321bff18dce045dbfd47c5e4674d0198852f7))
* **cli:** dev asks for a model ([#143](https://github.com/clavia-labs/tardigrade/issues/143)) ([3102f61](https://github.com/clavia-labs/tardigrade/commit/3102f61add932a1b746f7eecfa590aae0adfb0f9))
* **client:** derive the sdk from the api ([#135](https://github.com/clavia-labs/tardigrade/issues/135)) ([193c839](https://github.com/clavia-labs/tardigrade/commit/193c839398861af04d3036ee569027b1c29c95b7))
* **cli:** finish local quickstart ([#148](https://github.com/clavia-labs/tardigrade/issues/148)) ([f8d3c4b](https://github.com/clavia-labs/tardigrade/commit/f8d3c4b34521979e04acaa80bbff533968074382))
* **cli:** list available actors ([#150](https://github.com/clavia-labs/tardigrade/issues/150)) ([93dc099](https://github.com/clavia-labs/tardigrade/commit/93dc0991a8ab8c9d12cd9017fdc53f2204516253))
* **cli:** setup and a reaching actor ([#142](https://github.com/clavia-labs/tardigrade/issues/142)) ([5a660f2](https://github.com/clavia-labs/tardigrade/commit/5a660f21d7a775abf6466083b40bc7bb903dda88))
* **cli:** tdg command ([#136](https://github.com/clavia-labs/tardigrade/issues/136)) ([1e3e8c1](https://github.com/clavia-labs/tardigrade/commit/1e3e8c1ee4f3717ca090a2150d6d6cc20650a2ff))
* **code:** packages flow as values ([#119](https://github.com/clavia-labs/tardigrade/issues/119)) ([eaf07be](https://github.com/clavia-labs/tardigrade/commit/eaf07becb6002cbd531521c7fab98a257ea1ed27))
* **code:** type package requirements ([#117](https://github.com/clavia-labs/tardigrade/issues/117)) ([1386b55](https://github.com/clavia-labs/tardigrade/commit/1386b553ef9216d45197e8ecb7f12997b7e27f9e))
* **core:** driver give-up guard spec ([#122](https://github.com/clavia-labs/tardigrade/issues/122)) ([7a354f0](https://github.com/clavia-labs/tardigrade/commit/7a354f0656ea40400d4074a8f7aef8cb3bd3a7e5))
* **core:** facets observe service ([#121](https://github.com/clavia-labs/tardigrade/issues/121)) ([ab1ac93](https://github.com/clavia-labs/tardigrade/commit/ab1ac9317437d133e3894dbe1e55d8f21d9718d6))
* publish as tardie ([#147](https://github.com/clavia-labs/tardigrade/issues/147)) ([b020b2c](https://github.com/clavia-labs/tardigrade/commit/b020b2c8a3e1100606836a4eac89731211ed08f3))
* **server:** self host api ([#129](https://github.com/clavia-labs/tardigrade/issues/129)) ([c8189ca](https://github.com/clavia-labs/tardigrade/commit/c8189ca48b4c695bb470fa071cc97ee12ada5edd))
* **voyager:** refine actor navigation ([#151](https://github.com/clavia-labs/tardigrade/issues/151)) ([81302f3](https://github.com/clavia-labs/tardigrade/commit/81302f387e886c7147901ca9481895a7dc230f13))
* **voyager:** render native API ([#153](https://github.com/clavia-labs/tardigrade/issues/153)) ([a92cd3b](https://github.com/clavia-labs/tardigrade/commit/a92cd3b4c7b1d112c9095ad8a718845da47a600b))
* **voyager:** trajectory explorer ui ([#133](https://github.com/clavia-labs/tardigrade/issues/133)) ([226514a](https://github.com/clavia-labs/tardigrade/commit/226514aa5f9760f49953929e4868fbbaecbaf38b))
* **voyager:** window brush and chrome ([#134](https://github.com/clavia-labs/tardigrade/issues/134)) ([657c112](https://github.com/clavia-labs/tardigrade/commit/657c112497eccc402e1f7a63ff50583c795a664a))


### Bug Fixes

* **cli:** prepare npm release ([#155](https://github.com/clavia-labs/tardigrade/issues/155)) ([4f54bbd](https://github.com/clavia-labs/tardigrade/commit/4f54bbd8cda722ecb0c3d447ac06a33039e5d119))
* **examples:** codeModeFor options form ([#130](https://github.com/clavia-labs/tardigrade/issues/130)) ([277ec40](https://github.com/clavia-labs/tardigrade/commit/277ec40ab0be0c5c5cbf901fdba65d88944d8c87))
* **voyager:** refine actor navigation ([#152](https://github.com/clavia-labs/tardigrade/issues/152)) ([ebb1e4d](https://github.com/clavia-labs/tardigrade/commit/ebb1e4d6975baebbf2ea4a1001cdcf8e5d993d27))
* **voyager:** refine API presentation ([#154](https://github.com/clavia-labs/tardigrade/issues/154)) ([0dcd42e](https://github.com/clavia-labs/tardigrade/commit/0dcd42ea7165b82b66167985c2d4bc93bb0e38cd))


### Code Refactoring

* **agent:** codeModeFor options object ([#127](https://github.com/clavia-labs/tardigrade/issues/127)) ([210c170](https://github.com/clavia-labs/tardigrade/commit/210c17019d9543d3037a3f7b92d10122e56ef3e0))
* **agent:** drop rlm assembly ([#125](https://github.com/clavia-labs/tardigrade/issues/125)) ([7d1dd73](https://github.com/clavia-labs/tardigrade/commit/7d1dd7319c9f2dc057252245b6fe14ca85072fb6))
* **api:** drop the turn routes ([#141](https://github.com/clavia-labs/tardigrade/issues/141)) ([caccf62](https://github.com/clavia-labs/tardigrade/commit/caccf6278349731efa9ecc42d3f6c02676b11ab2))
* **api:** name actors and threads ([#139](https://github.com/clavia-labs/tardigrade/issues/139)) ([1964226](https://github.com/clavia-labs/tardigrade/commit/196422653959b51fdc6a9ade264beb90959175ed))

## [0.1.0-rc](https://github.com/clavia-labs/tardigrade/compare/v0.0.2-rc...v0.1.0-rc) (2026-08-20)


### Features

* **agent:** harden inference recovery ([#108](https://github.com/clavia-labs/tardigrade/issues/108)) ([c9367fd](https://github.com/clavia-labs/tardigrade/commit/c9367fdbc1b0884d2fcc9693ad64012b7fe380a5))
